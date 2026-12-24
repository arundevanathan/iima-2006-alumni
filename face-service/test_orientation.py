import io
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest.mock import patch
import numpy as np
from PIL import Image
import app

class OrientationTests(unittest.TestCase):
    def test_detector_only_and_all_four_rotations(self):
        # Asymmetric bright mark identifies the correct upright orientation.
        upright = Image.new("RGB", (80, 60))
        upright.putpixel((10, 10), (255, 255, 255))
        points = np.array([[10,10],[30,10],[20,20],[12,30],[28,30]],dtype=np.float32)
        def fake_detect(arr, detector):
            if arr.shape[:2] == (60,80) and arr[10,10].max() == 255:
                return [([0,0,50,50],.95,points)]
            return []
        for angle in (0,90,180,270):
            img = upright.rotate(angle,expand=True)
            data = io.BytesIO(); img.save(data,format="PNG")
            with patch.object(app,"models",(object(),None)),patch.object(app,"detect",fake_detect):
                result=app.orientation(data.getvalue())
            self.assertEqual(result["angle"],angle)
            self.assertEqual(result["faces"],1)
            self.assertEqual(result["status"],"upright" if angle==0 else "candidate")
    def test_quick_high_confidence_uses_single_pass(self):
        data=io.BytesIO(); Image.new("RGB",(500,700)).save(data,format="PNG")
        face=([70,70,250,250],.96,np.array([[100,100],[160,100],[130,140],[105,160],[155,160]],dtype=np.float32))
        with patch.object(app,"models",(object(),None)),patch.object(app,"_run",return_value=[face]) as run,patch.object(app,"detect") as full:
            result=app.orientation(data.getvalue(),quick=True)
            self.assertEqual(result["status"],"upright")
            self.assertEqual(run.call_count,1)
            self.assertLessEqual(max(run.call_args.args[0].shape[:2]),512)
            full.assert_not_called()

    def test_quick_rejects_tilted_or_weak_face_and_falls_back(self):
        data=io.BytesIO(); Image.new("RGB",(500,700)).save(data,format="PNG")
        face=([70,70,250,250],.96,np.array([[100,100],[100,160],[140,130],[160,105],[160,155]],dtype=np.float32))
        with patch.object(app,"models",(object(),None)),patch.object(app,"_run",return_value=[face]),patch.object(app,"detect",return_value=[]) as full:
            self.assertEqual(app.orientation(data.getvalue(),quick=True)["status"],"review")
            self.assertEqual(full.call_count,4)

    def test_no_face_is_uncertain(self):
        data=io.BytesIO();Image.new("RGB",(60,80)).save(data,format="PNG")
        with patch.object(app,"models",(object(),None)),patch.object(app,"detect",return_value=[]):
            self.assertEqual(app.orientation(data.getvalue())["status"],"review")

class BusyTests(unittest.TestCase):
    def test_upload_checks_wait_their_turn_while_admin_scans_yield(self):
        server=ThreadingHTTPServer(("127.0.0.1",0),app.Handler)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def ask(query):
            url=f"http://127.0.0.1:{server.server_port}/orientation?scan=quick{query}"
            try:
                with urllib.request.urlopen(urllib.request.Request(url,data=b"x"),timeout=10) as reply:
                    return reply.status
            except urllib.error.HTTPError as error:
                return error.code
        try:
            with patch.object(app,"orientation",return_value={"status":"upright"}):
                app.INFERENCE.acquire()
                try:
                    self.assertEqual(ask(""),429)
                    threading.Timer(.3,app.INFERENCE.release).start()
                    self.assertEqual(ask("&wait=1"),200)
                finally:
                    if app.INFERENCE.locked(): app.INFERENCE.release()
        finally:
            server.shutdown();server.server_close()

if __name__=="__main__":
    unittest.main()
