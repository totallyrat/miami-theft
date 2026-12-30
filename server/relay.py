#!/usr/bin/env python3
"""Your own relay for online play. No packages needed, any Python from 3.8 on:

    python3 server/relay.py [port]        (or the PORT variable; 8090 when neither is given)

The game normally sends its online messages through free public MQTT relays that promise nothing. Run this somewhere with a
https address, put that address in js/relay.js (OWN = 'wss://...'), and the game goes there first; the public ones stay as a
spare. It speaks just enough MQTT 3.1.1 over WebSockets for the game, and is stricter than a public relay:

  * only topics that start with miamitheft/, and no wildcards: nobody can listen in on every server at once
  * nothing is kept: no messages on disk, no log of who said what, no addresses in the log
  * limits on how many can connect, how big a message is and how fast they come

Settings (environment): PORT, HOST (0.0.0.0), MAX_CLIENTS (600), ORIGINS (empty: any page may connect; otherwise a list
like "totallyrat.github.io,*.crazygames.com")."""
import asyncio, base64, fnmatch, hashlib, os, struct, sys, time
from urllib.parse import urlsplit

PORT = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get('PORT') or 8090)
HOST = os.environ.get('HOST', '0.0.0.0')
MAX_CLIENTS = int(os.environ.get('MAX_CLIENTS') or 600)
ORIGINS = [o.strip().lower() for o in os.environ.get('ORIGINS', '').split(',') if o.strip()]
ROOT = 'miamitheft/'
BIG = 128 * 1024          # the longest message (a whole server's state for a newcomer is far below it)
RATE, BURST = 120, 400    # messages a second, and how many may come at once. What's over it is dropped
TOPICS = 24               # how many topics one connection may follow
SLOW, STUCK = 256 * 1024, 2 * 1024 * 1024  # bytes waiting for somebody: skip messages from here on, hang up from there on

subs = {}                 # topic -> set of Client
clients = set()
count = {'in': 0, 'out': 0, 'dropped': 0}


class Bad(Exception):
    pass


def varint(n):
    out = bytearray()
    while True:
        n, d = divmod(n, 128)
        out.append(d | (128 if n else 0))
        if not n:
            return bytes(out)


def packet(head, body):
    return bytes([head]) + varint(len(body)) + body


def frame(op, data):
    n = len(data)
    head = bytes([0x80 | op, n]) if n < 126 else struct.pack('!BBH', 0x80 | op, 126, n) if n < 65536 else struct.pack('!BBQ', 0x80 | op, 127, n)
    return head + data


def text(b, i):
    """a string with its length in front -> (the bytes, where it ends)"""
    if i + 2 > len(b):
        raise Bad('short')
    n = b[i] << 8 | b[i + 1]
    if i + 2 + n > len(b):
        raise Bad('short')
    return b[i + 2:i + 2 + n], i + 2 + n


def topic_of(raw):
    try:
        t = raw.decode('utf-8')
    except UnicodeDecodeError:
        raise Bad('topic')
    return t if t.startswith(ROOT) and len(t) <= 80 and not any(c in t for c in '#+\0') else None


def publish(topic, payload):
    to = subs.get(topic)
    if not to:
        return
    name = topic.encode()
    data = frame(2, packet(0x30, struct.pack('!H', len(name)) + name + payload))
    for c in list(to):
        c.send(data, True)


class Client:
    def __init__(self, reader, writer):
        self.r, self.w = reader, writer
        self.ready = False
        self.topics = set()
        self.will = None
        self.keep = 60
        self.tokens, self.t = float(BURST), time.monotonic()

    def send(self, data, may_skip=False):
        waiting = self.w.transport.get_write_buffer_size()
        if waiting > STUCK:
            self.w.transport.abort()
        elif not (may_skip and waiting > SLOW):
            self.w.write(data)
            count['out'] += 1

    def allowed(self):
        now = time.monotonic()
        self.tokens = min(BURST, self.tokens + (now - self.t) * RATE)
        self.t = now
        if self.tokens < 1:
            count['dropped'] += 1
            return False
        self.tokens -= 1
        return True

    # ---- WebSocket: whole messages, whatever they came in
    async def message(self):
        whole = b''
        while True:
            a, b = await self.r.readexactly(2)
            op, n = a & 15, b & 127
            if a & 0x70 or not b & 128:   # (nothing agreed on that needs those bits, and a browser always masks)
                raise Bad('frame')
            if n == 126:
                n, = struct.unpack('!H', await self.r.readexactly(2))
            elif n == 127:
                n, = struct.unpack('!Q', await self.r.readexactly(8))
            if n + len(whole) > BIG:
                raise Bad('too big')
            mask = await self.r.readexactly(4)
            data = await self.r.readexactly(n)
            if n:
                data = (int.from_bytes(data, 'big') ^ int.from_bytes((mask * (n // 4 + 1))[:n], 'big')).to_bytes(n, 'big')
            if op == 8:
                return None
            if op == 9:
                self.send(frame(10, data[:125]))
            elif op in (0, 1, 2):
                whole += data
                if a & 128:
                    return whole

    async def run(self):
        """until it's over. True: they said goodbye"""
        buf = b''
        while True:
            m = await asyncio.wait_for(self.message(), self.keep * 1.5 + 5 if self.ready else 10)
            if m is None:
                return False
            buf += m
            while len(buf) >= 2:
                n = i = 0
                while True:
                    if i + 1 >= len(buf):
                        n = -1
                        break
                    d = buf[i + 1]
                    n |= (d & 127) << 7 * i
                    i += 1
                    if not d & 128:
                        break
                    if i == 4:
                        raise Bad('length')
                if n > BIG:
                    raise Bad('too big')
                if n < 0 or len(buf) < 1 + i + n:
                    break
                head, body, buf = buf[0], buf[1 + i:1 + i + n], buf[1 + i + n:]
                if self.packet(head, body):
                    return True

    # ---- MQTT
    def packet(self, head, body):
        kind = head >> 4
        if not self.ready:
            if kind != 1:
                raise Bad('connect first')
            return self.connect(body)
        if kind == 3:                                         # publish
            raw, i = text(body, 0)
            qos = head >> 1 & 3
            if qos:                                           # (the game never asks for a receipt)
                raise Bad('qos')
            t = topic_of(raw)
            if t and self.allowed():
                count['in'] += 1
                publish(t, body[i:])
        elif kind == 8:                                       # subscribe
            if len(body) < 5:
                raise Bad('short')
            i, codes = 2, bytearray()
            while i < len(body):
                raw, i = text(body, i)
                i += 1
                t = topic_of(raw)
                if t and (t in self.topics or len(self.topics) < TOPICS):
                    self.topics.add(t)
                    subs.setdefault(t, set()).add(self)
                    codes.append(0)
                else:
                    codes.append(0x80)
            self.send(frame(2, packet(0x90, body[:2] + bytes(codes))))
        elif kind == 10:                                      # unsubscribe
            i = 2
            while i < len(body):
                raw, i = text(body, i)
                self.unfollow(topic_of(raw))
            self.send(frame(2, packet(0xb0, body[:2])))
        elif kind == 12:                                      # ping
            self.send(frame(2, b'\xd0\x00'))
        elif kind == 14:                                      # goodbye
            return True
        else:
            raise Bad('packet')
        return False

    def connect(self, b):
        name, i = text(b, 0)
        if name != b'MQTT' or len(b) < i + 4 or b[i] != 4:
            self.send(frame(2, b'\x20\x02\x00\x01'))
            raise Bad('version')
        flags, self.keep = b[i + 1], max(10, min(300, b[i + 2] << 8 | b[i + 3]))
        _, i = text(b, i + 4)
        if flags & 4:                                         # what to say for them when the connection breaks off
            t, i = text(b, i)
            m, i = text(b, i)
            t = topic_of(t)
            self.will = (t, m) if t else None
        self.ready = True
        self.send(frame(2, b'\x20\x02\x00\x00'))
        return False

    def unfollow(self, t):
        self.topics.discard(t)
        s = subs.get(t)
        if s:
            s.discard(self)
            if not s:
                del subs[t]


def answer(w, status, body=''):
    w.write(f'HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {len(body.encode())}\r\nConnection: close\r\n\r\n{body}'.encode())


def origin_ok(o):
    if not ORIGINS:
        return True
    host = (urlsplit(o).hostname or '').lower()
    return any(fnmatch.fnmatchcase(host, p) for p in ORIGINS)


async def visitor(r, w):
    c = None
    bye = False
    try:
        head = (await asyncio.wait_for(r.readuntil(b'\r\n\r\n'), 10)).decode('latin-1').split('\r\n')
        h = {k.strip().lower(): v.strip() for k, _, v in (l.partition(':') for l in head[1:] if l)}
        key = h.get('sec-websocket-key')
        if h.get('upgrade', '').lower() != 'websocket' or not key:
            answer(w, '200 OK', f'Miami Theft relay: running, {len(clients)} connected\n')
            return
        if not origin_ok(h.get('origin', '')):
            answer(w, '403 Forbidden')
            return
        if len(clients) >= MAX_CLIENTS:
            answer(w, '503 Service Unavailable')
            return
        mqtt = 'mqtt' in [p.strip().lower() for p in h.get('sec-websocket-protocol', '').split(',')]
        ok = base64.b64encode(hashlib.sha1((key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        w.write(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' + f'Sec-WebSocket-Accept: {ok}\r\n' + ('Sec-WebSocket-Protocol: mqtt\r\n' if mqtt else '') + '\r\n').encode())
        c = Client(r, w)
        clients.add(c)
        bye = await c.run()
    except (Bad, asyncio.TimeoutError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, ConnectionError, OSError):
        pass
    finally:
        if c:
            clients.discard(c)
            for t in list(c.topics):
                c.unfollow(t)
            if c.will and not bye:
                publish(*c.will)
        try:
            w.close()
        except Exception:
            pass


async def main():
    s = await asyncio.start_server(visitor, HOST, PORT, limit=BIG * 2)
    print(f'Miami Theft relay on port {PORT}, for up to {MAX_CLIENTS} connections', flush=True)
    async with s:
        while True:
            await asyncio.sleep(600)
            print(f"{len(clients)} connected, {len(subs)} topics; last 10 minutes: {count['in']} in, {count['out']} out, {count['dropped']} over the limit", flush=True)
            count.update(dict.fromkeys(count, 0))


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
