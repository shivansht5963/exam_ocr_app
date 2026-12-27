"""Android UI smoke test against an isolated HTTPS fixture. No production accounts."""
import json
import os
import re
import ssl
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from xml.etree import ElementTree

screens = Path("emulator-screens")
screens.mkdir(exist_ok=True)
phase, launches = "ready", 0
script = dict(id="paper", exam_id="science", roll_number="101", exam_title="Science",
              attempt_number=1, answers=[], pages=[], state="PROCESSING")


class Fixture(BaseHTTPRequestHandler):
    def do_GET(self):
        global phase, launches
        path = self.path.split("?")[0]
        if path == "/v1/ai/start" and self.command == "POST":
            launches += 1
            phase = "queued"
        data = {
            "/v1/health": dict(schema_ready=True, flags=dict(kaggle_launch_configured=True)),
            "/v1/auth/login": dict(access_token="fixture", refresh_token="fixture"),
            "/v1/auth/refresh": dict(access_token="fixture", refresh_token="fixture"),
            "/v1/me": dict(teacher=dict(full_name="Local Teacher", role="TEACHER"), classes=[]),
            "/v1/classes": dict(items=[]),
            "/v1/inbox": dict(items=[script]),
            "/v1/ai/start": dict(message="Accepted"),
            "/v1/ai/status": dict(launch_state=phase, workers_online=int(phase == "processing"),
                                  queue_depth=2, cloud_ai_enabled=False),
            "/v1/exams/science": dict(title="Science", questions=[], choice_groups=[]),
            "/v1/submissions/paper": script,
        }
        body = json.dumps(data.get(path, {})).encode()
        self.send_response(200 if path in data else 404)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_POST = do_GET


def shell(*args):
    return subprocess.check_output(["adb", "shell", *map(str, args)], timeout=25).decode()


def capture(name):
    (screens / (name + ".png")).write_bytes(subprocess.check_output(["adb", "exec-out", "screencap", "-p"]))


def midpoint(node):
    x, y, right, bottom = map(int, re.findall(r"\d+", node["bounds"]))
    return (x + right)//2, (y + bottom)//2


def find(label, cls="", wait=75):
    end = time.monotonic() + wait
    nodes = []
    while time.monotonic() < end:
        try:
            shell("uiautomator", "dump", "/sdcard/folio.xml")
            nodes = [n.attrib for n in ElementTree.fromstring(shell("cat", "/sdcard/folio.xml")).iter("node")]
        except (ElementTree.ParseError, subprocess.SubprocessError):
            time.sleep(1)
            continue
        # A slow fresh boot may leave the launcher warning on top of a healthy app.
        # Only recover system-owned dialogs. Fail on any Folio crash or ANR.
        if any("isn't responding" in n["text"] for n in nodes):
            if any("Folio" in n["text"] for n in nodes):
                raise AssertionError("Folio became unresponsive")
            if any(n["text"].startswith(("Pixel Launcher", "System UI", "Gboard")) for n in nodes):
                retry = next((n for n in nodes if n["text"] == "Wait"), None)
                if retry:
                    shell("input", "tap", *midpoint(retry))
                    time.sleep(1)
                    continue
        inputs = [n for n in nodes if "EditText" in n["class"]]
        for n in reversed(nodes):
            label_matches = any(label in n[k] for k in ("text", "content-desc"))
            if cls == "EditText" and len(inputs) == 2:
                label_matches = n == inputs[int(label == "Password")]
            if label_matches and (cls in n["class"] or (cls == "Button" and n["clickable"] == "true")):
                print("Found", label)
                return midpoint(n)
        time.sleep(.6)
    print([(n["class"], n["text"], n["content-desc"]) for n in nodes][-40:])
    raise AssertionError("Missing " + label)


def tap(label, cls=""):
    shell("input", "tap", *find(label, cls))
    time.sleep(1)


def open_app():
    shell("am", "start", "-W", "-n", "com.examocr.folio/.MainActivity")


if __name__ == "__main__":
    http = ThreadingHTTPServer(("127.0.0.1", 9443), Fixture)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain("android/app/src/main/res/raw/loopback.pem", os.environ["RUNNER_TEMP"] + "/loopback.key")
    http.socket = context.wrap_socket(http.socket, server_side=True)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    try:
        open_app()
        find("School server online")
        capture("login")
        for field, value in [("Email address", "fixture@example.org"), ("Password", "fixture")]:
            tap(field, "EditText")
            shell("input", "text", value)
            time.sleep(.5)
            if re.search(r"(mInputShown|isInputViewShown)=true", shell("dumpsys", "input_method")):
                shell("input", "keyevent", "BACK")
        capture("form")
        tap("Sign in", "Button")
        find("Classes")
        tap("Inbox")
        find("Start Processing")
        capture("inbox")
        tap("Roll 101")
        find("Review script")
        capture("review")
        tap("Start Processing")
        find("Waiting for a Kaggle GPU")
        capture("queued")
        shell("input", "keyevent", "HOME")
        time.sleep(2)
        phase = "processing"
        open_app()
        find("Processing scripts")
        capture("processing")
        assert launches == 1, launches
        print("PASS Android sign-in, Inbox, Review, one start, queue, resume and processing")
    except Exception:
        capture("failure")
        print(shell("logcat", "-d", "-s", "AndroidRuntime:E", "ReactNativeJS:E")[-2400:])
        raise
    finally:
        http.shutdown()
