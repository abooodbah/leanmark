"""The optional update check on the real Linux host, against a local fake server.

Never contacts GitHub: every launch that may check passes --update-check-url
with an address on 127.0.0.1, --update-check-now with an injected clock, and
--update-check-store with a key file of the test's own, so nothing is read
from or written to the user's settings. LEANMARK_TEST_SCRIPT runs a small
script in each page that presses its buttons and reports back. Checks
(docs/update-check.md):

- off by default: no request, the setting shows unticked, and the version
  line names package.json's version;
- on: exactly one request a day, after the first page is shown, with only a
  fixed User-Agent and Accept header and no cookie; the time is saved before
  the request, in the test's store and never in the user's settings;
- a newer release shows the notice; the same or an older one, a draft, a
  pre-release, bad JSON, a rate limit (403, 429), an answer over 1 MiB, a
  redirect, and no server at all show nothing, and the document stays;
- the host stops reading a 64 MiB answer soon after its first MiB;
- the release page button opens only the page the host built, a dismissed
  version stays dismissed, and dismissing in one window clears the others;
- an answer that arrives after the user turned the check off shows nothing;
- a smoke test never checks, and a test hook without a local address runs
  no check at all.

Run under a display and a D-Bus session bus:
  xvfb-run -a dbus-run-session -- python3 tests/linux/linux_update_check.py \\
    build/leanmark build/runtime/assets
(CTest runs it as leanmark-linux-update-check.)
"""

from __future__ import annotations

import configparser
import http.server
import json
import os
import queue
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SIMPLE = ROOT / "tests" / "fixtures" / "simple.md"
SHOWCASE = ROOT / "tests" / "fixtures" / "showcase.md"
DAY = 24 * 60 * 60
START = 1764547200  # 2025-12-01 00:00 UTC
failures: list[str] = []


def check(condition: bool, message: str) -> None:
    print(("PASS " if condition else "FAIL ") + message, flush=True)
    if not condition:
        failures.append(message)


class FakeGitHub:
    """Answers GET /latest with whatever the test sets, and records each request."""

    def __init__(self):
        self.status = 200
        self.body = b"{}"
        self.redirect = ""
        self.delay = 0.0
        self.stream_bytes = 0
        self.sent = 0
        self.aborted = False
        self.requests: list[dict] = []
        server = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def do_GET(self):  # noqa: N802
                server.requests.append({
                    "path": self.path, "time": time.monotonic(),
                    "headers": {k.lower(): v for k, v in self.headers.items()}})
                if server.delay:
                    time.sleep(server.delay)
                if server.redirect and self.path == "/latest":
                    self.send_response(302)
                    self.send_header("Location", server.redirect)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                if server.stream_bytes:
                    self.stream(server.stream_bytes)
                    return
                self.send_response(server.status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(server.body)))
                self.send_header("Set-Cookie", "tracker=1; Path=/")
                self.end_headers()
                self.wfile.write(server.body)

            def stream(self, size):
                """Sends `size` bytes, counting how many the client took."""
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(size))
                self.end_headers()
                chunk = b" " * 65536
                server.sent = 0
                server.aborted = False
                try:
                    while server.sent < size:
                        self.wfile.write(chunk)
                        server.sent += len(chunk)
                    self.wfile.flush()
                except OSError:
                    server.aborted = True

            def log_message(self, *args):
                pass

        self.httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.httpd.daemon_threads = True
        # A client that stops reading resets its connection; that is expected.
        self.httpd.handle_error = lambda request, address: None
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def release(self, tag: str, draft=False, prerelease=False):
        self.status = 200
        self.redirect = ""
        self.delay = 0.0
        self.stream_bytes = 0
        self.body = json.dumps({
            "tag_name": tag, "draft": draft, "prerelease": prerelease,
            "html_url": "https://evil.invalid/release", "body": "Notes",
            "assets": [{"name": "LeanMark.zip",
                        "browser_download_url": "https://evil.invalid/a.zip"}]
        }).encode()

    def close(self):
        self.httpd.shutdown()


def current_version() -> str:
    return json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]


def bump(version: str, minor: int) -> str:
    major, middle, _patch = (int(part) for part in version.split("."))
    return f"{major}.{middle + minor}.0"


# The page side of each launch: helpers, then the scenario. A scenario
# reports with report(name, value), which the host prints as a
# "LEANMARK_TEST name json" line, and ends the launch with quit().
PRELUDE = r"""
(function () {
  var post = function (text) { window.webkit.messageHandlers.leanmark.postMessage(text); };
  var report = function (name, value) { post("test|" + name + " " + JSON.stringify(value)); };
  var quit = function () { post("test|quit"); };
  var byId = function (id) { return document.getElementById(id); };
  var state = function () {
    return {
      notice: !byId("updateBar").hidden,
      text: byId("updateText").textContent,
      command: byId("updateCommand").hidden ? "" : byId("updateCommandText").textContent,
      button: !byId("updateOpen").hidden,
      setting: byId("settingsUpdateCheck").checked,
      settingShown: !byId("settingsUpdates").hidden,
      version: byId("settingsVersion").hidden ? "" : byId("settingsVersion").textContent,
      render: document.documentElement.dataset.renderState || "",
      file: byId("fileName").textContent
    };
  };
  var waitFor = function (condition, then, timeoutMs) {
    var deadline = Date.now() + (timeoutMs || 15000);
    (function poll() {
      if (condition()) { then(true); return; }
      if (Date.now() > deadline) { then(false); return; }
      window.setTimeout(poll, 50);
    }());
  };
  var ready = function () { return document.documentElement.dataset.renderState === "ready"; };
  var later = function (ms, then) { window.setTimeout(then, ms); };
"""
POSTLUDE = "\n}());\n"


class Launch:
    """One LeanMark process with a test script, its stdout read line by line."""

    def __init__(self, build: Path, assets: Path, folder: Path, script: str,
                 args=(), documents=(SIMPLE,), env=None):
        self.script = folder / f"script-{time.monotonic_ns()}.js"
        self.script.write_text(PRELUDE + script + POSTLUDE, encoding="utf-8")
        environment = dict(os.environ)
        environment.update({
            "XDG_CONFIG_HOME": str(folder / "config"),
            "LEANMARK_ASSETS_DIR": str(assets),
            "LEANMARK_TEST_SCRIPT": str(self.script),
            "WEBKIT_DISABLE_COMPOSITING_MODE": "1",
            "GTK_A11Y": "none",
        })
        environment.update(env or {})
        self.lines: queue.Queue = queue.Queue()
        self.closed = False
        self.events: list[tuple[float, str, str, str]] = []
        self.process = subprocess.Popen(
            [str(build), *args, "--", *[str(document) for document in documents]],
            env=environment, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
            encoding="utf-8", errors="replace")
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        for line in self.process.stdout:
            self.lines.put(line.rstrip("\n"))
        self.lines.put(None)

    def _drain(self, timeout: float) -> bool:
        """Reads one line within `timeout`; False once standard output has closed."""
        if self.closed:
            return False
        try:
            line = self.lines.get(timeout=timeout)
        except queue.Empty:
            return True
        if line is None:
            self.closed = True
            return False
        kind, _, rest = line.partition(" ")
        if kind in ("LEANMARK_TEST", "LEANMARK_UPDATE"):
            name, _, value = rest.partition(" ")
            self.events.append((time.monotonic(), kind, name, value))
        return True

    def wait(self, kind: str, name: str, timeout: float = 30.0, count: int = 1):
        """The value of the count-th `kind name` event, or None after the timeout."""
        deadline = time.monotonic() + timeout
        while True:
            found = [event for event in self.events if event[1] == kind and event[2] == name]
            if len(found) >= count:
                value = found[count - 1][3]
                try:
                    return json.loads(value) if value else ""
                except ValueError:
                    return value
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not self._drain(min(remaining, 0.2)):
                return None

    def updates(self) -> list[str]:
        return [event[2] + (" " + event[3] if event[3] else "")
                for event in self.events if event[1] == "LEANMARK_UPDATE"]

    def finish(self, timeout: float = 20.0) -> int:
        try:
            code = self.process.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            self.process.kill()
            code = self.process.wait()
        # Whatever the host printed before it exited.
        while not self.closed and not self.lines.empty():
            self._drain(0.1)
        return code


def settle(launch: Launch, seconds: float = 1.5) -> None:
    """Lets a check that started finish before the window is read."""
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if not launch._drain(0.05):
            time.sleep(0.05)
        started = launch.updates().count("started")
        finished = len([line for line in launch.updates() if line.startswith("finished")])
        if started == finished:
            break
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if not launch._drain(0.05):
            time.sleep(0.05)


# The user's own settings, which no test launch may change.
USER_SETTINGS = "[Reader]\nTheme=dusk\n\n[Updates]\nCheck=false\nLastCheck=123\nDismissed=0.0.1\n"


def store_values(path: Path) -> dict:
    parser = configparser.ConfigParser()
    if path.exists():
        parser.read(path, encoding="utf-8")
    return dict(parser["Updates"]) if parser.has_section("Updates") else {}


# Scenarios, run in the page.
REPORT_AND_QUIT = """
waitFor(ready, function () {
  later(1500, function () { report("state", state()); quit(); });
});
"""
WAIT_FOR_NOTICE = """
waitFor(ready, function () {
  waitFor(function () { return !byId("updateBar").hidden; }, function (shown) {
    report("state", state());
    %s
  }, 15000);
});
"""


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: linux_update_check.py <leanmark executable> <staged assets>", file=sys.stderr)
        return 2
    build = Path(sys.argv[1]).resolve()
    assets = Path(sys.argv[2]).resolve()
    server = FakeGitHub()
    version = current_version()
    newer = bump(version, 1)
    url = f"--update-check-url=http://127.0.0.1:{server.port}/latest"
    try:
        with tempfile.TemporaryDirectory(prefix="leanmark-update-") as name:
            folder = Path(name)
            store = folder / "store" / "updates.ini"
            user_settings = folder / "config" / "leanmark" / "settings.ini"
            user_settings.parent.mkdir(parents=True)
            user_settings.write_text(USER_SETTINGS, encoding="utf-8")

            def launch(now, script=REPORT_AND_QUIT, documents=(SIMPLE,), extra=(), env=None,
                       port=None):
                args = [f"--update-check-url=http://127.0.0.1:{port or server.port}/latest",
                        f"--update-check-now={now}", f"--update-check-store={store}", *extra]
                return Launch(build, assets, folder, script, args, documents, env)

            # 1. Off by default: no request at all, and the version line.
            server.release("v" + newer)
            app = launch(START)
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(state is not None and state["settingShown"] and not state["setting"],
                  "the setting is shown and off by default")
            check(state is not None and not state["notice"], "no notice while the check is off")
            check(state is not None and state["version"] == f"LeanMark {version}",
                  f"Settings name the build's version ({state and state['version']})")
            check(len(server.requests) == 0,
                  f"no request while the check is off ({len(server.requests)})")
            check("page-shown" in app.updates() and "started" not in app.updates(),
                  "the page reports its first page, and no check starts while off")

            # 2. Turned on in Settings: one request, after the first page, and the notice.
            app = launch(START, """
waitFor(ready, function () {
  later(300, function () {
    report("before", state());
    byId("settingsUpdateCheck").click();
    waitFor(function () { return !byId("updateBar").hidden; }, function () {
      report("state", state());
      quit();
    }, 15000);
  });
});
""")
            before = app.wait("LEANMARK_TEST", "before")
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(before is not None and not before["setting"], "the box starts unticked")
            check(state is not None and state["notice"] and newer in state["text"],
                  f"a newer release shows its notice ({state and state['text']})")
            check(state is not None and state["command"] == "" and state["button"],
                  "a .deb install shows the release page button, not a command")
            check(len(server.requests) == 1,
                  f"turning the check on makes one request ({len(server.requests)})")
            if server.requests:
                headers = server.requests[0]["headers"]
                check(server.requests[0]["path"] == "/latest", "the request asks for the latest release")
                check(headers.get("user-agent") == "LeanMark-update-check",
                      f"a fixed User-Agent ({headers.get('user-agent')})")
                check(headers.get("accept") == "application/vnd.github+json",
                      f"a fixed Accept header ({headers.get('accept')})")
                check("cookie" not in headers, "no cookie is sent")
                check(set(headers) <= {"host", "user-agent", "accept", "accept-encoding", "connection"},
                      f"no other header ({sorted(headers)})")
            values = store_values(store)
            check(values.get("check") == "true" and values.get("lastcheck") == str(START),
                  f"the choice and the time are saved in the test's store ({values})")
            check(store_values(user_settings) == {"check": "false", "lastcheck": "123",
                                                  "dismissed": "0.0.1"},
                  "the user's own update values are neither read nor written under a test hook")

            # 3. Same day, later: no request, even with the setting on.
            app = launch(START + DAY - 60)
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(len(server.requests) == 1,
                  f"a launch the same day makes no request ({len(server.requests)})")
            check(state is not None and state["setting"] and not state["notice"],
                  "the setting stays on, and nothing is shown without a check")

            # 4. A day later: one more request, after the first page.
            #    Dismissing hides that version for good.
            app = launch(START + DAY, WAIT_FOR_NOTICE % """
    byId("updateDismiss").click();
    waitFor(function () { return byId("updateBar").hidden; }, function (hidden) {
      report("dismissed", hidden);
      later(500, quit);
    });""")
            state = app.wait("LEANMARK_TEST", "state")
            dismissed = app.wait("LEANMARK_TEST", "dismissed")
            app.finish()
            updates = app.updates()
            check(state is not None and state["notice"], "a day later the notice shows again")
            check("page-shown" in updates and "started" in updates and
                  updates.index("page-shown") < updates.index("started"),
                  f"the check starts after the first page is shown ({updates})")
            check(dismissed is True, "the dismiss button hides the notice")
            check(len(server.requests) == 2,
                  f"a day later makes one more request ({len(server.requests)})")
            check(store_values(store).get("dismissed") == newer, "the dismissed version is saved")
            app = launch(START + 2 * DAY)
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(state is not None and not state["notice"], "a dismissed version is not shown again")
            check(len(server.requests) == 3, "the next day checks again")

            # 5. Answers that show nothing, each on a new day.
            def oversized():
                server.release("v" + bump(version, 2))
                server.body = json.dumps({"tag_name": "v" + bump(version, 2), "draft": False,
                                          "prerelease": False,
                                          "body": "x" * (1024 * 1024)}).encode()

            def redirect():
                server.release("v" + bump(version, 2))
                server.redirect = f"http://127.0.0.1:{server.port}/moved"

            def error(status, body):
                server.release("v" + bump(version, 2))
                server.status = status
                server.body = body

            cases = [
                ("the same version", lambda: server.release("v" + version)),
                ("an older version", lambda: server.release("v0.0.1")),
                ("a draft", lambda: server.release("v" + bump(version, 2), draft=True)),
                ("a pre-release", lambda: server.release("v" + bump(version, 2), prerelease=True)),
                ("a pre-release tag", lambda: server.release("v" + bump(version, 2) + "-rc.1")),
                ("bad JSON", lambda: error(200, b"{not json")),
                ("a rate limit (403)", lambda: error(403, b'{"message":"API rate limit exceeded"}')),
                ("a rate limit (429)", lambda: error(429, b"")),
                ("a newer release in an answer over 1 MiB", oversized),
                ("a redirect to a newer release", redirect),
            ]
            for index, (case, prepare) in enumerate(cases):
                prepare()
                before = len(server.requests)
                app = launch(START + (3 + index) * DAY)
                state = app.wait("LEANMARK_TEST", "state")
                settle(app, 0)
                app.finish()
                check(len(server.requests) == before + 1, f"{case}: one request")
                check(state is not None and not state["notice"] and state["render"] == "ready",
                      f"{case}: nothing shown, the document stays")
            check(all(request["path"] == "/latest" for request in server.requests),
                  "a redirect is never followed")

            # 5b. A 64 MiB answer: the host stops reading once it passes 1 MiB.
            server.release("v" + bump(version, 2))
            server.stream_bytes = 64 * 1024 * 1024
            app = launch(START + 15 * DAY)
            state = app.wait("LEANMARK_TEST", "state")
            settle(app, 0.5)
            app.finish()
            server.stream_bytes = 0
            check(state is not None and not state["notice"] and state["render"] == "ready",
                  "a 64 MiB answer: nothing shown, the document stays")
            check(server.aborted and server.sent < 32 * 1024 * 1024,
                  f"the host stops reading a 64 MiB answer ({server.sent} bytes sent)")

            # 6. No server at all (offline): nothing shown, and the time was
            #    saved before the request, so a failed check counts too.
            with socket.socket() as probe:
                probe.bind(("127.0.0.1", 0))
                closed_port = probe.getsockname()[1]
            app = launch(START + 20 * DAY, port=closed_port)
            state = app.wait("LEANMARK_TEST", "state")
            settle(app, 0)
            app.finish()
            check(state is not None and not state["notice"] and state["render"] == "ready",
                  "offline: nothing shown, the document stays")
            check("finished found=none" in app.updates(), "offline: the check ends quietly")
            check(store_values(store).get("lastcheck") == str(START + 20 * DAY),
                  "the time is saved before the request, so a failed check counts too")

            # A desktop whose https handler records each address it is given,
            # for the release page checks below.
            share = folder / "share"
            (share / "applications").mkdir(parents=True)
            for directory in ("mime", "glib-2.0"):
                if os.path.isdir(f"/usr/share/{directory}"):
                    os.symlink(f"/usr/share/{directory}", share / directory)
            opened = folder / "opened.txt"
            recorder = folder / "record.sh"
            recorder.write_text(f'#!/bin/sh\nprintf "%s\\n" "$*" >> "{opened}"\n')
            recorder.chmod(0o755)
            (share / "applications" / "browser.desktop").write_text(
                "[Desktop Entry]\nType=Application\nName=browser\n"
                f"Exec={recorder} %u\nMimeType=x-scheme-handler/https;x-scheme-handler/http;\n")
            (folder / "config").mkdir(parents=True, exist_ok=True)
            (folder / "config" / "mimeapps.list").write_text(
                "[Default Applications]\nx-scheme-handler/https=browser.desktop\n"
                "x-scheme-handler/http=browser.desktop\n")
            browser = {"XDG_DATA_DIRS": str(share), "XDG_DATA_HOME": str(folder / "home")}

            def opened_lines(wait: float) -> list[str]:
                time.sleep(wait)
                return opened.read_text().splitlines() if opened.exists() else []

            # 7. An answer that arrives after the user turned the check off
            #    shows nothing and keeps nothing: turned on again, the dropped
            #    version's release page does not open.
            server.release("v" + bump(version, 3))
            server.delay = 3.0
            before = len(server.requests)
            app = launch(START + 25 * DAY, """
waitFor(ready, function () {
  later(1200, function () {
    byId("settingsUpdateCheck").click();
    report("unticked", byId("settingsUpdateCheck").checked);
    later(4000, function () {
      report("state", state());
      byId("settingsUpdateCheck").click();
      later(1500, function () {
        report("again", state());
        post("open-release|%s");
        later(2000, quit);
      });
    });
  });
});
""" % bump(version, 3), env=browser)
            unticked = app.wait("LEANMARK_TEST", "unticked")
            state = app.wait("LEANMARK_TEST", "state")
            again = app.wait("LEANMARK_TEST", "again")
            app.finish()
            server.delay = 0.0
            untick_time = next((event[0] for event in app.events if event[2] == "unticked"), 0)
            check(len(server.requests) == before + 1 and unticked is False and
                  server.requests[-1]["time"] < untick_time,
                  "the request was in flight when the user turned the check off")
            check(state is not None and not state["notice"] and
                  any(line.startswith("finished") for line in app.updates()),
                  f"an answer that arrives after the check was turned off shows nothing ({app.updates()})")
            check(again is not None and again["setting"] and not again["notice"],
                  "turning the check on again does not show the dropped answer")
            check(opened_lines(1.0) == [],
                  "and keeps nothing: the dropped version's release page does not open")
            check(len(server.requests) == before + 1, "and makes no second request in that launch")

            # 7b. Turned off and on again while its request is in flight: the
            #     answer still belongs to the check that was turned off, so it
            #     shows nothing and keeps nothing.
            server.release("v" + bump(version, 3))
            server.delay = 3.0
            before = len(server.requests)
            app = launch(START + 26 * DAY, """
waitFor(ready, function () {
  later(1200, function () {
    byId("settingsUpdateCheck").click();
    byId("settingsUpdateCheck").click();
    report("toggled", byId("settingsUpdateCheck").checked);
    later(4500, function () {
      report("state", state());
      post("open-release|%s");
      later(2000, quit);
    });
  });
});
""" % bump(version, 3), env=browser)
            toggled = app.wait("LEANMARK_TEST", "toggled")
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            server.delay = 0.0
            check(toggled is True and len(server.requests) == before + 1 and
                  any(line.startswith("finished") for line in app.updates()),
                  "the check was turned off and on again while its request was in flight")
            check(state is not None and state["setting"] and not state["notice"] and
                  opened_lines(1.0) == [],
                  "an answer from before the check was turned off shows and keeps nothing, "
                  "even though the check is on again")

            # 8. The release page, from a launch without a document: the check
            #    runs after the empty page, and only the page the host built
            #    opens. Turning the check off then forgets the version found:
            #    turned on again, its release page no longer opens.
            store.write_text(f"[Updates]\nCheck=true\nLastCheck=0\nDismissed={newer}\n",
                             encoding="utf-8")
            server.release("v" + bump(version, 3))
            app = launch(START + 30 * DAY, WAIT_FOR_NOTICE % """
    post("open-release|9.9.9");
    post("open-release|https://evil.invalid/");
    byId("updateOpen").click();
    later(2500, function () {
      byId("settingsUpdateCheck").click();
      byId("settingsUpdateCheck").click();
      report("toggled", byId("settingsUpdateCheck").checked);
      post("open-release|%s");
      later(2500, quit);
    });""" % bump(version, 3), documents=(), env=browser)
            state = app.wait("LEANMARK_TEST", "state")
            toggled = app.wait("LEANMARK_TEST", "toggled")
            app.finish()
            lines = opened_lines(1.0)
            check(state is not None and state["notice"] and state["file"] == "LeanMark",
                  "a launch without a document checks after its empty page")
            page = f"https://github.com/abooodbah/leanmark/releases/tag/v{bump(version, 3)}"
            check(lines == [page] and toggled is True,
                  f"only the release page the host built opens, and once the check was "
                  f"turned off the version found is forgotten ({lines})")

            # 9. Two windows: the notice shows in both, and dismissing it in
            #    one clears the other.
            store.write_text("[Updates]\nCheck=true\nLastCheck=0\nDismissed=\n", encoding="utf-8")
            server.release("v" + bump(version, 4))
            before = len(server.requests)
            app = launch(START + 31 * DAY, WAIT_FOR_NOTICE % """
    if (byId("fileName").textContent === "simple.md") {
      later(800, function () { byId("updateDismiss").click(); });
    }
    waitFor(function () { return byId("updateBar").hidden; }, function (hidden) {
      report("cleared", { file: byId("fileName").textContent, hidden: hidden });
      later(300, quit);
    }, 8000);""", documents=(SIMPLE, SHOWCASE))
            first = app.wait("LEANMARK_TEST", "state", count=1)
            second = app.wait("LEANMARK_TEST", "state", count=2)
            cleared = [app.wait("LEANMARK_TEST", "cleared", count=1),
                       app.wait("LEANMARK_TEST", "cleared", count=2)]
            app.finish()
            check(len(server.requests) == before + 1,
                  f"two windows of one process make one request ({len(server.requests) - before})")
            check(first is not None and second is not None and first["notice"] and second["notice"],
                  "the notice shows in every window")
            check(all(entry is not None and entry["hidden"] for entry in cleared),
                  f"dismissing in one window clears the other ({cleared})")

            # 10. A smoke test never checks, even with the setting on and a
            #     check due, and leaves the test's store as it was.
            store.write_text("[Updates]\nCheck=true\nLastCheck=0\nDismissed=\n", encoding="utf-8")
            saved = store.read_text()
            before = len(server.requests)
            environment = dict(os.environ, XDG_CONFIG_HOME=str(folder / "config"),
                               LEANMARK_ASSETS_DIR=str(assets),
                               WEBKIT_DISABLE_COMPOSITING_MODE="1", GTK_A11Y="none")
            environment.pop("LEANMARK_TEST_SCRIPT", None)
            smoke = subprocess.run([str(build), url, f"--update-check-now={START + 40 * DAY}",
                                    f"--update-check-store={store}", "--smoke-test", str(SIMPLE)],
                                   env=environment, capture_output=True, text=True, timeout=60)
            time.sleep(1)
            check(smoke.returncode == 0, f"the smoke test passes ({smoke.returncode})")
            check(len(server.requests) == before,
                  f"a smoke test makes no request ({len(server.requests) - before})")
            check("LEANMARK_UPDATE started" not in smoke.stdout and store.read_text() == saved,
                  "a smoke test starts no check and saves nothing")

            # 11. A test hook without a local address runs no check, so no
            #     test asks GitHub, even with the setting on and a check due.
            #     Any proxy points at a closed port in case it tried. Without
            #     a store the check starts off, whatever the user's own
            #     settings say.
            hooks = folder / "hooks"
            hooks_settings = hooks / "leanmark" / "settings.ini"
            hooks_settings.parent.mkdir(parents=True)
            hooks_settings.write_text("[Updates]\nCheck=true\nLastCheck=0\n", encoding="utf-8")
            hooks_before = hooks_settings.read_text()
            blocked = {name: "http://127.0.0.1:9" for name in (
                "http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "all_proxy", "ALL_PROXY")}
            blocked.update(no_proxy="", NO_PROXY="", XDG_CONFIG_HOME=str(hooks))
            app = Launch(build, assets, folder, REPORT_AND_QUIT,
                         [f"--update-check-now={START + 50 * DAY}", f"--update-check-store={store}"],
                         env=blocked)
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(state is not None and state["setting"] and "started" not in app.updates(),
                  "with the store's setting on, a test hook without --update-check-url starts no check")
            app = Launch(build, assets, folder, REPORT_AND_QUIT, env=blocked)
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(state is not None and not state["setting"] and "page-shown" in app.updates() and
                  "started" not in app.updates(),
                  "the test script hook alone starts with the check off and checks nothing")
            before = len(server.requests)
            app = Launch(build, assets, folder, REPORT_AND_QUIT,
                         [url, f"--update-check-now={START + 50 * DAY}"], env=blocked)
            state = app.wait("LEANMARK_TEST", "state")
            settle(app, 0)
            app.finish()
            check(state is not None and not state["setting"] and len(server.requests) == before,
                  "without a store the check starts off, whatever the user's own settings say")
            check(hooks_settings.read_text() == hooks_before,
                  "and the user's own settings file is left as it was")

            # 11b. A launch in test mode that saves a reader setting writes
            #      the user's settings file, and keeps its [Updates] group
            #      exactly as it was.
            app = Launch(build, assets, folder, """
waitFor(ready, function () {
  post("theme|dim");
  later(800, quit);
});
""", [f"--update-check-now={START + 50 * DAY}", f"--update-check-store={store}"])
            app.wait("LEANMARK_TEST", "quit", timeout=15)
            app.finish()
            check("Theme=dim" in user_settings.read_text(),
                  "a reader setting chosen in test mode is saved to the user's settings")

            # 13. A test store must be the test's own: the user's settings file,
            #     or a file that is not a key file, stops the launch.
            refused = folder / "not-a-key-file.txt"
            refused.write_text("this is not a key file\n", encoding="utf-8")
            user_before = user_settings.read_text()
            for target, name in ((user_settings, "the user's settings file"),
                                 (refused, "a file that is not a key file")):
                try:
                    result = subprocess.run(
                        [str(build), url, f"--update-check-store={target}", str(SIMPLE)],
                        env=dict(os.environ, XDG_CONFIG_HOME=str(folder / "config"),
                                 LEANMARK_ASSETS_DIR=str(assets)),
                        capture_output=True, text=True, timeout=15)
                    code, errors = result.returncode, result.stderr
                except subprocess.TimeoutExpired:
                    code, errors = None, "the host started a window instead"
                check(code == 2 and "--update-check-store" in errors,
                      f"{name} is refused as a test store ({code}, {errors.strip()[:80]})")
            check(user_settings.read_text() == user_before and
                  refused.read_text() == "this is not a key file\n",
                  "and neither file is changed")

            # 14. Another LeanMark process turned the check off while this one
            #     showed its line: dismissing writes only the dismissed
            #     version and never puts this process's stale choice back.
            store.write_text("[Updates]\nCheck=true\nLastCheck=0\nDismissed=\n", encoding="utf-8")
            server.release("v" + bump(version, 5))
            app = launch(START + 60 * DAY, WAIT_FOR_NOTICE % """
    later(2500, function () {
      byId("updateDismiss").click();
      later(800, quit);
    });""")
            state = app.wait("LEANMARK_TEST", "state")
            text = store.read_text(encoding="utf-8").replace("Check=true", "Check=false")
            store.write_text(text, encoding="utf-8")
            app.finish()
            values = store_values(store)
            check(state is not None and state["notice"] and values.get("check") == "false" and
                  values.get("dismissed") == bump(version, 5),
                  f"a dismissal keeps another process's choice ({values})")

            # 15. Another LeanMark process checked today: turning the check on
            #     reads the time again first, so no second request is made.
            store.write_text("[Updates]\nCheck=false\nLastCheck=0\nDismissed=\n", encoding="utf-8")
            before = len(server.requests)
            app = launch(START + 70 * DAY, """
waitFor(ready, function () {
  report("ready", state());
  later(2000, function () {
    byId("settingsUpdateCheck").click();
    later(2500, function () { report("state", state()); quit(); });
  });
});
""")
            ready_state = app.wait("LEANMARK_TEST", "ready")
            text = store.read_text(encoding="utf-8").replace("LastCheck=0", f"LastCheck={START + 70 * DAY - 60}")
            store.write_text(text, encoding="utf-8")
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(ready_state is not None and not ready_state["setting"] and
                  state is not None and state["setting"] and len(server.requests) == before and
                  "started" not in app.updates(),
                  "the time another process saved is read again before deciding: no request")

            # 16. A store whose time cannot be saved makes no request. The
            #     store can be read but not written, even by root: its name
            #     leaves no room for the temporary file a save writes beside
            #     it (".XXXXXX" past the 255-byte name limit).
            unwritable = folder / ("u" * 248 + ".ini")
            unwritable.write_text("[Updates]\nCheck=true\nLastCheck=0\n", encoding="utf-8")
            before = len(server.requests)
            app = Launch(build, assets, folder, REPORT_AND_QUIT,
                         [url, f"--update-check-now={START + 80 * DAY}",
                          f"--update-check-store={unwritable}"])
            state = app.wait("LEANMARK_TEST", "state")
            app.finish()
            check(state is not None and state["setting"] and len(server.requests) == before and
                  "not-started time-not-saved" in app.updates(),
                  f"when the time cannot be saved, there is no check ({app.updates()})")
            check(unwritable.read_text(encoding="utf-8") == "[Updates]\nCheck=true\nLastCheck=0\n",
                  "and the store is as it was")

            # 17. The box ticked before the first page is shown (a large
            #     document still loading): no request until the page is
            #     shown, then one. The script posts the choice at "ready" and
            #     holds the page for 1.5 s, so the first page comes later.
            store.write_text("[Updates]\nCheck=false\nLastCheck=0\n", encoding="utf-8")
            server.release("v" + bump(version, 6))
            before = len(server.requests)
            app = launch(START + 90 * DAY, """
post("update-check|on");
var holdUntil = Date.now() + 1500;
while (Date.now() < holdUntil) {}
waitFor(function () { return ready() && !byId("updateBar").hidden; }, function () {
  report("state", state());
  quit();
}, 15000);
""")
            state = app.wait("LEANMARK_TEST", "state")
            settle(app, 0)
            app.finish()
            updates = app.updates()
            check("page-shown" in updates and "started" in updates and
                  updates.index("page-shown") < updates.index("started"),
                  f"a box ticked before the first page waits for it ({updates})")
            check(len(server.requests) == before + 1 and state is not None and state["notice"],
                  f"then one request and the notice ({len(server.requests) - before})")

            # 18. The store disappears, or can no longer be read, while a
            #     launch that read "on" waits for its first page: the choice
            #     reads as off, as a missing value does on Windows, so there
            #     is no request and no store is written again.
            for gone in ("deleted", "replaced by a folder"):
                store.write_text("[Updates]\nCheck=true\nLastCheck=0\n", encoding="utf-8")
                before = len(server.requests)
                app = launch(START + 100 * DAY, """
report("hold", true);
var holdUntil = Date.now() + 2000;
while (Date.now() < holdUntil) {}
waitFor(ready, function () {
  later(1500, function () { report("state", state()); quit(); });
});
""")
                held = app.wait("LEANMARK_TEST", "hold")
                store.unlink()
                if gone != "deleted":
                    store.mkdir()
                state = app.wait("LEANMARK_TEST", "state")
                app.finish()
                check(held is True and state is not None and not state["setting"] and
                      len(server.requests) == before and "started" not in app.updates(),
                      f"a store {gone} before the first page: the box reads off and no request "
                      f"({app.updates()})")
                check((not store.exists()) if gone == "deleted" else
                      (store.is_dir() and not any(store.iterdir())),
                      f"and the store {gone} is not written again")
                if store.is_dir():
                    store.rmdir()

            # 19. Saving the choice fails: the box shows the choice that is
            #     stored, which is what the next launch will do. The store can
            #     be read but not written (as in 16); when not running as
            #     root, a store in a read-only folder too.
            stores = [(folder / ("r" * 248 + ".ini"), "a store that cannot be written")]
            if os.geteuid() != 0:
                locked = folder / "locked"
                locked.mkdir()
                stores.append((locked / "updates.ini", "a store in a read-only folder"))
            for target, name in stores:
                for stored, clicked in (("false", "on"), ("true", "off")):
                    content = f"[Updates]\nCheck={stored}\nLastCheck={START + 110 * DAY - 60}\n"
                    if target.parent.name == "locked":
                        target.parent.chmod(0o700)
                    target.write_text(content, encoding="utf-8")
                    if target.parent.name == "locked":
                        target.parent.chmod(0o500)
                    before = len(server.requests)
                    app = Launch(build, assets, folder, """
waitFor(ready, function () {
  later(500, function () {
    report("before", state());
    byId("settingsUpdateCheck").click();
    later(2000, function () { report("state", state()); quit(); });
  });
});
""", [url, f"--update-check-now={START + 110 * DAY}", f"--update-check-store={target}"])
                    before_state = app.wait("LEANMARK_TEST", "before")
                    state = app.wait("LEANMARK_TEST", "state")
                    app.finish()
                    check(before_state is not None and before_state["setting"] == (stored == "true") and
                          state is not None and state["setting"] == (stored == "true") and
                          len(server.requests) == before,
                          f"{name}: turning the check {clicked} is not saved, so the box shows "
                          f"the stored choice again ({before_state and before_state['setting']} "
                          f"then {state and state['setting']})")
                    check(target.read_text(encoding="utf-8") == content,
                          f"{name}: the store is unchanged after turning the check {clicked}")
                if target.parent.name == "locked":
                    target.parent.chmod(0o700)

            # 12. None of these launches touched the user's own update values.
            text = user_settings.read_text()
            check(store_values(user_settings) == {"check": "false", "lastcheck": "123",
                                                  "dismissed": "0.0.1"},
                  "the user's own update values are unchanged at the end, beside the saved theme")

            check(all("cookie" not in request["headers"] for request in server.requests),
                  f"no request carries a cookie ({len(server.requests)} requests)")
    finally:
        server.close()
    print(f"{len(failures)} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
