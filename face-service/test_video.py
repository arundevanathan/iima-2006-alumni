import base64, io, os, shutil, tempfile, threading, unittest, urllib.error, urllib.request
from http.server import ThreadingHTTPServer
from unittest.mock import patch

import cv2
import numpy as np
from PIL import Image

import app


def sample(path, seconds=3, fps=10):
    """A video whose brightness steps up every second."""
    out = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (320, 240))
    for i in range(seconds * fps):
        out.write(np.full((240, 320, 3), 40 + 60 * (i // fps), dtype=np.uint8))
    out.release()
    with open(path, "rb") as f:
        return f.read()


class VideoTests(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir)
        self.data = sample(os.path.join(self.dir, "in.mp4"))
        seen = self.seen = []

        def fake_analyse(jpeg, mode):
            image = np.asarray(Image.open(io.BytesIO(jpeg)))
            seen.append(round(float(image.mean())))
            return {"model": app.MODEL, "width": image.shape[1], "height": image.shape[0], "faces": []}

        for p in (patch.object(app, "VIDEOS", os.path.join(self.dir, "videos")), patch.object(app, "analyse", fake_analyse)):
            p.start()
            self.addCleanup(p.stop)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def post(self, path, data=b""):
        import json
        url = "http://127.0.0.1:%d%s" % (self.server.server_port, path)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, method="POST")) as r:
                return r.status, json.load(r)
        except urllib.error.HTTPError as error:
            return error.code, None

    def send(self, piece=1000):
        for at in range(0, len(self.data), piece):
            self.assertEqual(self.post("/video?id=v1&offset=%d" % at, self.data[at:at + piece])[0], 200)

    def test_pieces_info_and_frames_at_the_right_time(self):
        self.send()
        self.assertEqual(self.post("/video/info?id=v1"), (200, {"duration": 3.0}))
        for at, level in ((0.5, 40), (1.5, 100), (2.5, 160)):
            status, result = self.post("/video/frame?id=v1&time=%s" % at)
            self.assertEqual((status, result["width"], result["height"]), (200, 320, 240))
            self.assertAlmostEqual(self.seen[-1], level, delta=4)
            self.assertEqual(Image.open(io.BytesIO(base64.b64decode(result["image"]))).format, "JPEG")
        self.assertIsNone(self.post("/video/frame?id=v1&time=99")[1]["image"])
        self.assertEqual(self.post("/video/done?id=v1")[0], 200)
        self.assertEqual(self.post("/video/info?id=v1")[0], 409)

    def test_a_repeated_piece_is_harmless_and_a_gap_is_refused(self):
        self.send()
        self.send()
        self.assertEqual(self.post("/video/info?id=v1")[0], 200)
        self.assertEqual(self.post("/video?id=other&offset=500", b"x")[0], 409)

    def test_unreadable_video_and_bad_id(self):
        self.post("/video?id=bad&offset=0", b"not a video")
        self.assertEqual(self.post("/video/info?id=bad")[0], 400)
        self.assertEqual(self.post("/video?id=..%2Fx&offset=0", b"x")[0], 400)


if __name__ == "__main__":
    unittest.main()
