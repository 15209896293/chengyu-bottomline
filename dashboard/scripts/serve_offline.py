"""Serve the existing build at its configured base path, without external APIs."""
import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

BASE_PATH = "/chengyu-bottomline/"


class OfflineHandler(SimpleHTTPRequestHandler):
    def send_json(self, status, body):
        content = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "service": "chengyu-offline", "capabilities": {"amap": False, "ai": False}, "scope": "离线情景推演；在线资源核查不可用"})
        if path in ("/", BASE_PATH[:-1]):
            self.send_response(302)
            self.send_header("Location", BASE_PATH)
            self.end_headers()
            return
        if not path.startswith(BASE_PATH):
            self.send_error(404)
            return
        self.path = self.path[len(BASE_PATH) - 1:]
        super().do_GET()

    def do_POST(self):
        self.send_json(503, {"error": {"code": "OFFLINE_MODE", "message": "当前为离线演示，在线资源核查与AI解释不可用。需要在线能力时请运行完整启动器。"}})


def main():
    parser = argparse.ArgumentParser(description="城域底线离线演示服务")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    dist = Path(__file__).resolve().parents[1] / "dist"
    if not (dist / "index.html").is_file():
        parser.error("尚未生成 dashboard/dist，请先执行 npm run build。")
    handler = partial(OfflineHandler, directory=str(dist))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"城域底线离线演示：http://127.0.0.1:{args.port}{BASE_PATH}", flush=True)
        print("只提供随包情景与假设试算；高德和AI在线能力在离线模式不可用。", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
