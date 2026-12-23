#!/usr/bin/env python3
"""Play Miami Theft on this computer:  python3 serve.py  then open http://localhost:8090/

Python's own "http.server" only lets 5 connections wait in line. The game asks for more than a hundred files at once, so
some get dropped and it hangs on "Loading...". This is the same server with a longer line, and it tells the browser to
check for newer files on every load, so you always play the latest version. Other port: python3 serve.py 9000
"""
import functools, os, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # keep connections open between files

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 512
    daemon_threads = True


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
    here = os.path.dirname(os.path.abspath(__file__))
    with Server(("127.0.0.1", port), functools.partial(Handler, directory=here)) as s:
        print(f"Miami Theft is on http://localhost:{port}/   (Ctrl+C stops it)")
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            print()
