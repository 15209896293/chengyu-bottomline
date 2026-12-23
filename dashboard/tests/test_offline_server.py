import importlib.util
import json
import tempfile
import threading
import unittest
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

spec = importlib.util.spec_from_file_location("offline", Path(__file__).parents[1] / "scripts" / "serve_offline.py")
offline = importlib.util.module_from_spec(spec)
spec.loader.exec_module(offline)


class OfflineServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        root = Path(cls.temp.name)
        (root / "assets").mkdir()
        (root / "index.html").write_text('<script src="/chengyu-bottomline/assets/app.js"></script>', encoding="utf-8")
        (root / "assets/app.js").write_text("window.offlineOK=true", encoding="utf-8")
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), partial(offline.OfflineHandler, directory=str(root)))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.temp.cleanup()

    def test_root_redirect_and_prefixed_build_asset(self):
        with urlopen(self.url) as response:
            self.assertTrue(response.url.endswith("/chengyu-bottomline/"))
            self.assertIn(b"/chengyu-bottomline/assets/app.js", response.read())
        with urlopen(self.url + "/chengyu-bottomline/assets/app.js") as response:
            self.assertEqual(response.read(), b"window.offlineOK=true")

    def test_explicit_offline_capabilities_and_no_fake_api(self):
        with urlopen(self.url + "/api/health") as response:
            self.assertEqual(json.load(response)["capabilities"], {"amap": False, "ai": False})
        with self.assertRaises(HTTPError) as caught:
            urlopen(Request(self.url + "/api/amap/pois", data=b"{}", method="POST"))
        self.assertEqual(caught.exception.code, 503)
        self.assertEqual(json.load(caught.exception)["error"]["code"], "OFFLINE_MODE")

    def test_other_roots_are_not_exposed(self):
        with self.assertRaises(HTTPError) as caught:
            urlopen(self.url + "/README.md")
        self.assertEqual(caught.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
