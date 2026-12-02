// Miami Theft dedicated server: zero dependencies, ~1-2% CPU on a Raspberry Pi.
//   node server/server.js [port]
// Serves the game files AND relays multiplayer on the same port, so friends on your
// Wi-Fi can just open http://<your-ip>:8080 and join "ws://<your-ip>:8080" from the menu.
// (Want to host from an iPad instead? Use "Host a game" in the menu: no server needed.)
import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { RoomCore, MAX_PLAYERS } from '../js/roomcore.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.argv[2] || process.env.PORT || 8080);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };

// ---------------------------------------------------------------- static files
// only the game itself is served: never dotfiles/dot-folders (.git!), the server, the tools or the source models
const PRIVATE = new Set(['server', 'tools', 'Models', 'node_modules']);
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent((req.url || '/').split('?')[0]); } catch (e) { res.writeHead(400); res.end('bad request'); return; } // "/%" used to crash the server
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  const parts = path.relative(ROOT, file).split(path.sep);
  if (!file.startsWith(ROOT + path.sep) || parts.some((s) => s.startsWith('.')) || PRIVATE.has(parts[0])) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------------------------------------------------------------- minimal WebSocket (RFC 6455)
const clients = new Map(); // id -> socket
const room = new RoomCore((id, msg) => wsSend(clients.get(id), JSON.stringify(msg)), (m) => console.log('[room]', m));

function wsSend(sock, text) {
  if (!sock || sock.destroyed) return;
  const payload = Buffer.from(text);
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  sock.write(Buffer.concat([head, payload]));
}
function wsControl(sock, op, payload = Buffer.alloc(0)) { if (!sock.destroyed) sock.write(Buffer.concat([Buffer.from([0x80 | op, payload.length]), payload])); }

server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { sock.destroy(); return; }
  if (clients.size >= MAX_PLAYERS + 2) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);
  const id = crypto.randomBytes(5).toString('hex');
  clients.set(id, sock);
  room.addClient(id);
  let buf = Buffer.alloc(0), frag = [];
  const close = () => { if (clients.has(id)) { clients.delete(id); room.removeClient(id); } sock.destroy(); };
  sock.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (buf.length > 1 << 20) return close(); // nobody needs 1 MB messages
    while (buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const mlen = masked ? 4 : 0;
      if (buf.length < off + mlen + len) return;
      const mask = masked ? buf.subarray(off, off + 4) : null;
      const data = Buffer.from(buf.subarray(off + mlen, off + mlen + len));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(off + mlen + len);
      if (op === 8) return close();
      if (op === 9) { wsControl(sock, 0xA, data); continue; }
      if (op === 0xA) continue;
      if (op === 1 || op === 0) {
        frag.push(data);
        if (!fin) continue;
        const text = Buffer.concat(frag).toString('utf8'); frag = [];
        let msg; try { msg = JSON.parse(text); } catch (e) { continue; }
        room.handle(id, msg);
      }
    }
  });
  sock.on('close', close); sock.on('error', close); sock.on('end', close);
});

server.listen(PORT, () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`\n  🌴 Miami Theft server running (max ${MAX_PLAYERS} players)\n`);
  console.log(`  Play here:        http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  Friends on Wi-Fi: http://${ip}:${PORT}   → menu → server: ws://${ip}:${PORT}`);
  console.log('');
});
