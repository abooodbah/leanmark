"""The remembered reading positions on the real Linux and macOS hosts.

LEANMARK_TEST_SCRIPT runs a small script in each page that scrolls and
reports, and LEANMARK_TEST_PLACES names the file the positions go to, so
nothing is read from or written to the user's own. Checks
(docs/reading-positions.md):

- a file opens where it was left after the process was killed a second after
  the last scroll, and a file never opened before opens at the top;
- the same file by another spelling of its path has the same place;
- an edited file opens at the same text;
- the store holds keys, places and times only, and only this user can read it;
- two processes keep each other's places;
- a damaged store, and one that cannot be written, never stop a file opening;
- the settings button removes the store;
- the normal location is used by a normal launch and by no test launch.

Usage: places_check.py <leanmark executable> [<staged assets>]
"""

from __future__ import annotations

import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

MAC = sys.platform == "darwin"
failures: list[str] = []


def check(condition: bool, message: str) -> None:
    print(("PASS " if condition else "FAIL ") + message, flush=True)
    if not condition:
        failures.append(message)


SCRIPT = r"""
(function () {
  var report = function (name, value) {
    window.webkit.messageHandlers.leanmark.postMessage("test|" + name + " " + JSON.stringify(value));
  };
  var byId = function (id) { return document.getElementById(id); };
  var lineNow = function () { return document.querySelector(".chrome").getBoundingClientRect().bottom; };
  var top = function () {
    var line = lineNow();
    var nodes = document.querySelectorAll("#article h1, #article h2, #article p, #article li");
    for (var index = 0; index < nodes.length; index += 1) {
      var box = nodes[index].getBoundingClientRect();
      if (box.bottom > line + 2) {
        return { text: nodes[index].textContent.trim().slice(0, 30), offset: Math.round(box.top - line),
          scroll: Math.round(window.scrollY), file: byId("fileName").textContent };
      }
    }
    return { text: "", offset: 0, scroll: Math.round(window.scrollY), file: byId("fileName").textContent };
  };
  var scrollToText = function (text) {
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
    var node = Array.from(document.querySelectorAll("#article p")).filter(function (item) {
      return item.textContent.indexOf(text) === 0; })[0];
    window.scrollBy(0, node.getBoundingClientRect().top - lineNow() + 5);
  };
  var later = function (ms, then) { window.setTimeout(then, ms); };
  var deadline = Date.now() + 20000;
  (function poll() {
    if (document.documentElement.dataset.renderState !== "ready" && Date.now() < deadline) {
      later(50, poll);
      return;
    }
    later(300, function () {
      report("opened", top());
      %s
    });
  }());
}());
"""


def markdown(before: str = "", sections: int = 40) -> str:
    parts = ["# Private title of the notes", before, "[other](other.md) [part](other.md#section-9)"]
    for section in range(1, sections + 1):
        parts.append(f"## Section {section}")
        for paragraph in range(1, 5):
            parts.append(f"Section {section} paragraph {paragraph} speaks about the tide and the harbour. " +
                         "It goes on for some lines so that the page is long enough to scroll. " * 4)
    return "\n\n".join(parts) + "\n"


class Launch:
    """One LeanMark process with a page script, its stdout read line by line."""

    def __init__(self, folder: Path, document: str, then: str = "", store: str | None = None,
                 cwd: Path | None = None):
        script = folder / f"script-{time.monotonic_ns()}.js"
        script.write_text(SCRIPT % then, encoding="utf-8")
        environment = dict(os.environ)
        environment.pop("LEANMARK_TEST_PLACES", None)
        environment.update({
            "LEANMARK_TEST_SCRIPT": str(script),
            "XDG_CONFIG_HOME": str(folder / "config"),
            "XDG_STATE_HOME": str(folder / "state"),
            "WEBKIT_DISABLE_COMPOSITING_MODE": "1",
            "GTK_A11Y": "none",
        })
        if len(sys.argv) > 2:
            environment["LEANMARK_ASSETS_DIR"] = str(Path(sys.argv[2]).resolve())
        if store is not None:
            environment["LEANMARK_TEST_PLACES"] = store
        self.lines: queue.Queue = queue.Queue()
        self.process = subprocess.Popen(
            [str(Path(sys.argv[1]).resolve()), "--", document], env=environment, cwd=cwd,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
            errors="replace")
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        for line in self.process.stdout:
            self.lines.put(line.rstrip("\n"))

    def wait(self, name: str, timeout: float = 30.0) -> dict:
        deadline = time.monotonic() + timeout
        prefix = f"LEANMARK_TEST {name} "
        while time.monotonic() < deadline:
            try:
                line = self.lines.get(timeout=0.2)
            except queue.Empty:
                if self.process.poll() is not None:
                    break
                continue
            if line.startswith(prefix):
                return json.loads(line[len(prefix):])
        return {}

    def kill(self):
        self.process.kill()
        self.process.wait()


def wait_until(condition, timeout: float = 10.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if condition():
            return True
        time.sleep(0.05)
    return False


def main() -> int:
    if len(sys.argv) not in (2, 3):
        print("Usage: places_check.py <leanmark executable> [<staged assets>]", file=sys.stderr)
        return 2
    with tempfile.TemporaryDirectory(prefix="leanmark-places-") as name:
        folder = Path(name).resolve()
        documents = folder / "Documents"
        documents.mkdir()
        notes = documents / "notes.md"
        notes.write_text(markdown(), encoding="utf-8")
        other = documents / "other.md"
        other.write_text(markdown(), encoding="utf-8")
        store = folder / "places" / "places.txt"

        def opened(document, script="", **options) -> dict:
            options.setdefault("store", str(store))
            app = Launch(folder, str(document), script, **options)
            try:
                return app.wait("opened")
            finally:
                app.kill()

        def leave(document, text, target=None) -> dict:
            """Scrolls to `text`, then kills the process a second later."""
            app = Launch(folder, str(document),
                         f'scrollToText("{text}"); later(100, function () {{ report("left", top()); }});',
                         store=target or str(store))
            try:
                app.wait("opened")
                left = app.wait("left")
                time.sleep(1.0)
                return left
            finally:
                app.kill()

        first = opened(notes)
        check(first.get("scroll") == 0 and first.get("file") == "notes.md",
              f"a file opened for the first time shows its top {first}")
        check(not store.exists(), "opening without scrolling writes no store")

        left = leave(notes, "Section 21 paragraph 3")
        check(store.is_file(), "a second after the last scroll the place is on disk")
        again = opened(notes)
        check(left.get("text", "").startswith("Section 21 paragraph 3") and
              again.get("text") == left["text"] and abs(again["offset"] - left["offset"]) <= 3,
              f"after a kill the file opens where it was left {left} {again}")
        if not store.is_file():
            print(f"{len(failures)} failure(s)")
            return 1

        text = store.read_text(encoding="utf-8")
        check(re.fullmatch(r"([0-9a-f]{16}\tv1[;0-9a-f]+\t[0-9]+\n)+", text) is not None,
              f"the store holds a key, a place and a time per line {text!r}")
        check((store.stat().st_mode & 0o077) == 0, "only this user can read the store")
        check(os.listdir(store.parent) == ["places.txt"], "saving leaves no other file behind")

        # The macOS host shows no document for a symbolic link given on its
        # command line, with or without a store, so there the other spelling
        # is one that differs in case.
        link = documents / "link.md"
        link.symlink_to(notes)
        for label, spelling, cwd in (
                ("another case of the name", str(documents / "NOTES.md"), None) if MAC
                else ("a symbolic link", str(link), None),
                ("a relative path", "../Documents/./notes.md", documents)):
            seen = opened(spelling, cwd=cwd)
            check(seen.get("text") == left["text"], f"{label} finds the place {seen}")

        notes.write_text(markdown("\n\n".join(f"A new line {n} in the introduction." for n in range(60)),
                                  sections=60), encoding="utf-8")
        seen = opened(notes)
        check(seen.get("text") == left["text"], f"an edited file opens at the same text {seen}")
        notes.write_text("# Short now\n\nAlmost nothing.\n", encoding="utf-8")
        seen = opened(notes)
        check(seen.get("scroll") == 0, f"a file that became short opens {seen}")
        notes.write_text(markdown(), encoding="utf-8")

        # Two processes at once: each keeps the other's place. The second
        # starts once the first has scrolled: a window it covers gets no
        # frames on macOS, so nothing would scroll there.
        apps = []
        for path, section in ((notes, 12), (other, 30)):
            apps.append(Launch(
                folder, str(path),
                f'scrollToText("Section {section} paragraph 1"); later(100, function () {{ report("left", top()); }});',
                store=str(store)))
            apps[-1].wait("left")
            time.sleep(1.2)
        for app in apps:
            app.kill()
        seen = [opened(notes), opened(other)]
        check(seen[0].get("text", "").startswith("Section 12 ") and
              seen[1].get("text", "").startswith("Section 30 "),
              f"two processes keep each other's places {seen}")

        if not MAC:
            # A link opens in this window on Linux, in a new one on macOS.
            for index, wanted, message in (
                    (0, "Section 30 ", "a link to a file opens it at its place"),
                    (1, "", "a link to a heading does not use the remembered place")):
                app = Launch(folder, str(notes), f"""
                  if (byId("fileName").textContent === "notes.md") {{
                    document.querySelectorAll("#article a")[{index}].click();
                    later(1500, function () {{ report("linked", top()); }});
                  }}""", store=str(store))
                seen = app.wait("linked")
                app.kill()
                check(seen.get("file") == "other.md" and (
                    seen["text"].startswith(wanted) if wanted else seen["scroll"] == 0),
                    f"{message} {seen}")

        app = Launch(folder, str(notes), """
          byId("settingsButton").click();
          byId("clearPlaces").click();
          later(800, function () {
            report("cleared", { text: byId("statusToast").textContent }); });""", store=str(store))
        seen = app.wait("cleared")
        app.kill()
        check(seen.get("text") == "LeanMark forgot all reading positions." and not store.exists(),
              f"the settings button removes the store {seen}")
        seen = opened(notes)
        check(seen.get("scroll") == 0, f"after that a file opens at its top {seen}")

        store.write_bytes(b"\xff\x00\x01garbage\n" * 1000)
        seen = opened(notes)
        check(seen.get("scroll") == 0 and seen.get("file") == "notes.md",
              f"a damaged store does not stop a file opening {seen}")
        leave(notes, "Section 5 paragraph 2")
        seen = opened(notes)
        check(seen.get("text", "").startswith("Section 5 paragraph 2"),
              f"the next save replaces a damaged store {seen}")
        blocked = folder / "blocked"
        blocked.write_text("a file where the folder should be", encoding="utf-8")
        leave(notes, "Section 5 paragraph 2", str(blocked / "places.txt"))
        seen = opened(notes, store=str(blocked / "places.txt"))
        check(seen.get("scroll") == 0 and seen.get("file") == "notes.md",
              f"a store that cannot be written does not stop a file opening {seen}")

        if not MAC:
            normal = folder / "state" / "leanmark" / "places.txt"
            app = Launch(folder, str(notes), 'scrollToText("Section 5 paragraph 2");')
            app.wait("opened")
            time.sleep(1.2)
            app.kill()
            check(not normal.exists(), "a test launch leaves the user's places alone")
            leave(notes, "Section 6 paragraph 2", "user")
            check(normal.is_file(), "a normal launch keeps the places in $XDG_STATE_HOME/leanmark")

    print(f"{len(failures)} failure(s)")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
