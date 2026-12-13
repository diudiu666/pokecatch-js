"""接收游戏页面推来的存档，落盘为 live_save.json。
用法: python save_sync.py [port]
"""
import json
import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

OUT = os.path.join(_HERE, "live_save.json")
LOG = os.path.join(_HERE, "live_save.log")
DEBUG = os.path.join(_HERE, "live_debug.json")


class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else b""

        if self.path.rstrip("/") == "/debug":
            try:
                open(DEBUG, "w", encoding="utf-8").write(body.decode("utf-8", "replace"))
            except Exception:
                pass
            self.send_response(200); self._cors(); self.end_headers()
            self.wfile.write(b"ok"); return

        if self.path.rstrip("/") not in ("/save", ""):
            self.send_response(200)
            self._cors()
            self.end_headers()
            self.wfile.write(b"pong")
            return

        try:
            text = body.decode("utf-8")
        except UnicodeDecodeError:
            text = body.decode("utf-8", "replace")

        try:
            obj = json.loads(text)
            with open(OUT, "w", encoding="utf-8") as f:
                json.dump(obj, f, ensure_ascii=False)
            msg = "ok mons=%d ch=%s" % (
                len(obj.get("mons", [])),
                (obj.get("adv") or {}).get("chapter"),
            )
            with open(LOG, "a", encoding="utf-8") as f:
                f.write("%s %s\n" % (datetime.now().strftime("%H:%M:%S"), msg))
        except Exception as e:  # noqa: BLE001
            msg = "bad: %s" % e

        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(msg.encode("utf-8"))

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
    print("listening on 127.0.0.1:%d -> %s" % (port, OUT), flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
