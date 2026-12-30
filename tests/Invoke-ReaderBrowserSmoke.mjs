#!/usr/bin/env node

// Dependency-free browser test for the shared reader page. It serves the
// staged reader assets on loopback, stands in for a native host through the
// WebView2 message bridge, and drives the page in a test-owned headless
// Chrome, Edge, or Chromium over the DevTools protocol.
//
// Usage: node tests/Invoke-ReaderBrowserSmoke.mjs --assets <staged assets dir>
//          [--browser <executable>] [--capture-dir <dir>] [--reduced-motion]
//
// --reduced-motion runs the page as a system with animations turned off,
// which Windows CI runners are already.

import { spawn } from "node:child_process";
import { once } from "node:events";
import { promises as fs } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";

const MIME_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "application/javascript; charset=utf-8"],
  [".woff2", "font/woff2"],
]);

function fail(message) {
  throw new Error(message);
}

function argument(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) {
    return null;
  }
  if (!process.argv[index + 1]) {
    fail(name + " requires a value.");
  }
  return process.argv[index + 1];
}

async function findBrowser() {
  const requested = argument("--browser") || process.env.LEANMARK_BROWSER;
  const candidates = requested ? [requested] : [];
  if (process.platform === "win32") {
    for (const root of [
      process.env["ProgramFiles(x86)"],
      process.env.ProgramFiles,
      process.env.LOCALAPPDATA,
    ].filter(Boolean)) {
      candidates.push(join(root, "Microsoft", "Edge", "Application", "msedge.exe"));
      candidates.push(join(root, "Google", "Chrome", "Application", "chrome.exe"));
    }
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/microsoft-edge",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/opt/pw-browsers/chromium-1194/chrome-linux/chrome",
    );
  }
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try the next known browser location.
    }
  }
  fail("No supported Chrome, Edge, or Chromium executable was found.");
}

async function startAssetServer(root) {
  const rootPrefix = root.endsWith(sep) ? root : root + sep;
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url || "/", "http://127.0.0.1/");
      const candidate = resolve(root, "." + decodeURIComponent(url.pathname));
      if (!candidate.startsWith(rootPrefix)) {
        response.writeHead(403);
        response.end();
        return;
      }
      const content = await fs.readFile(candidate);
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": MIME_TYPES.get(extname(candidate)) ||
          "application/octet-stream",
      });
      response.end(content);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}

class CdpClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (pending) {
          this.pending.delete(message.id);
          if (message.error) {
            pending.reject(new Error(JSON.stringify(message.error)));
          } else {
            pending.resolve(message.result);
          }
        }
        return;
      }
      for (const listener of this.listeners.get(message.method) || []) {
        listener(message.params || {});
      }
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolveOpen, rejectOpen) => {
      socket.addEventListener("open", resolveOpen, { once: true });
      socket.addEventListener("error", () =>
        rejectOpen(new Error("DevTools WebSocket connection failed.")), { once: true });
    });
    return new CdpClient(socket);
  }

  on(method, listener) {
    this.listeners.set(method, (this.listeners.get(method) || []).concat(listener));
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveResult, rejectResult) => {
      this.pending.set(id, { resolve: resolveResult, reject: rejectResult });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      fail("Page expression failed: " + JSON.stringify(result.exceptionDetails));
    }
    return result.result.value;
  }

  close() {
    this.socket.close();
  }
}

async function waitFor(client, expression, description, seconds = 20) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (await client.evaluate(expression) === true) {
      return;
    }
    await delay(50);
  }
  fail("Timed out waiting for " + description + ".");
}

function check(condition, message) {
  if (!condition) {
    fail(message);
  }
  console.log("PASS " + message);
}

const KEYS = {
  "+": { code: "Equal", keyCode: 187, shift: true },
  "=": { code: "Equal", keyCode: 187 },
  "-": { code: "Minus", keyCode: 189 },
  "0": { code: "Digit0", keyCode: 48 },
  "1": { code: "Digit1", keyCode: 49 },
  Escape: { code: "Escape", keyCode: 27 },
  Tab: { code: "Tab", keyCode: 9 },
  ArrowRight: { code: "ArrowRight", keyCode: 39 },
  ArrowDown: { code: "ArrowDown", keyCode: 40 },
  Enter: { code: "Enter", keyCode: 13 },
  L: { code: "KeyL", keyCode: 76, shift: true },
  T: { code: "KeyT", keyCode: 84, shift: true },
  "/": { code: "Slash", keyCode: 191 },
  F1: { code: "F1", keyCode: 112 },
};

async function press(client, key, { ctrl = false } = {}) {
  const info = KEYS[key];
  const modifiers = (ctrl ? 2 : 0) | (info.shift ? 8 : 0);
  for (const type of ["rawKeyDown", "keyUp"]) {
    await client.send("Input.dispatchKeyEvent", {
      type,
      key,
      code: info.code,
      windowsVirtualKeyCode: info.keyCode,
      nativeVirtualKeyCode: info.keyCode,
      modifiers,
    });
  }
}

async function clickSelector(client, selector) {
  const point = await client.evaluate(`(function () {
    var node = document.querySelector(${JSON.stringify(selector)});
    node.scrollIntoView({ block: "center" });
    var rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }())`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await client.send("Input.dispatchMouseEvent", {
      type, x: point.x, y: point.y, button: "left", clickCount: 1,
    });
  }
}

const IMAGES = {
  "wide.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300">' +
    '<rect width="800" height="300" fill="#1d4ed8"/>' +
    '<circle cx="400" cy="150" r="110" fill="#f8d66d"/></svg>',
  "badge.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20">' +
    '<rect width="80" height="20" fill="#3b82f6"/></svg>',
  "tiny.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16">' +
    '<rect width="16" height="16" fill="#b45309"/></svg>',
};

// The HTML MD4C produces for this Markdown; the reader never sees Markdown.
const DOCUMENT_HTML = [
  "<h1>Viewer fixture</h1>",
  '<p>An inline badge <img src="badge.svg" alt="badge"> stays in its line.</p>',
  "<h2>Deployment flow</h2>",
  '<pre><code class="language-mermaid">flowchart LR\n' +
    "    A[Merge] --&gt; B[Build and test]\n" +
    "    B --&gt; C{Healthy?}\n" +
    "    C --&gt;|yes| D[Promote]\n" +
    "    C --&gt;|no| E[Roll back]\n</code></pre>",
  "<h2>Pictures</h2>",
  '<p><img src="wide.svg" alt="Wide figure"></p>',
  '<p><a href="other.md"><img src="wide.svg?linked" alt="Linked figure"></a></p>',
  '<p><img src="tiny.svg" alt="tiny"></p>',
  "<h2>Searchable</h2>",
  "<p>needle one, needle two, needle three.</p>",
].join("\n");

// A typical document, as MD4C renders it, for the theme checks and screenshots.
const THEME_DOCUMENT_HTML = [
  "<h1>Release notes</h1>",
  "<p>This page is shown in every reader theme. It has <strong>bold</strong> " +
    'text, <a href="https://example.com/">a link</a>, and <code>inline code</code>.</p>',
  "<h2>Checklist</h2>",
  "<ul>\n<li>Build the reader</li>\n<li>Run the tests\n<ul>\n" +
    "<li>Core checks</li>\n</ul>\n</li>\n</ul>",
  "<ol>\n<li>Tag the release</li>\n<li>Publish it</li>\n</ol>",
  "<blockquote>\n<p>Read-only, offline, and quick to open.</p>\n</blockquote>",
  '<p><img src="missing-screenshot.png" alt="A screenshot that is not in the folder"></p>',
  "<h2>Code</h2>",
  '<pre><code class="language-js">function add(a, b) {\n  return a + b;\n}\n</code></pre>',
  "<h3>Platforms</h3>",
  "<table>\n<thead>\n<tr>\n<th>Platform</th>\n<th>Host</th>\n</tr>\n</thead>\n<tbody>\n" +
    "<tr>\n<td>Windows</td>\n<td>WebView2</td>\n</tr>\n" +
    "<tr>\n<td>Linux</td>\n<td>WebKitGTK</td>\n</tr>\n</tbody>\n</table>",
  "<h2>Flow</h2>",
  '<pre><code class="language-mermaid">flowchart LR\n' +
    "    A[Write] --&gt; B[Review]\n" +
    "    B --&gt; C{Ready?}\n" +
    "    C --&gt;|yes| D[Ship]\n</code></pre>",
].join("\n");

// A short status note with one H1 and no H2 or H3, so it has no outline:
// four short paragraphs, three opening in bold, and one diagram. It has the
// shape of the 2.1 KB file that 0.7.0 showed in a 220 px column in a wide
// window; the text is made up.
const SHORT_STATUS_HTML = [
  "<h1>Harbor relay 10.30.100.40 status</h1>",
  "<p>Checked Nov 2, 2026, at 09:15 UTC. This is the logical view: relay, " +
    "then two workers, then two sensors each. Physically, the sensors all " +
    "plug into the site switch, and each worker's software sets which " +
    "sensors it reads.</p>",
  "<p><strong>Result: all hardware is connected and on its listed address, " +
    "and all four sensors report directly to their worker.</strong></p>",
  "<p><strong>Changed since the 08:50 UTC check:</strong> sensor_4 is online " +
    "and sensor_3's main feed works on worker 2.</p>",
  "<p><strong>Note on sensor_3:</strong> its second feed is out of scope for " +
    "this test, so the sensor is marked correct on its main feed. The monitor " +
    "still reports it as offline overall because the second feed returns 404.</p>",
  '<pre><code class="language-mermaid">flowchart TD\n' +
    '    hub["Hub"] --&gt;|"VPN"| relay["Relay"]\n' +
    '    relay --&gt; w1["Worker 1"]\n' +
    '    relay --&gt; w2["Worker 2"]\n' +
    '    w1 --&gt; s1["Sensor 1"]\n' +
    '    w1 --&gt; s2["Sensor 2"]\n' +
    '    w2 --&gt; s3["Sensor 3"]\n' +
    '    w2 --&gt; s4["Sensor 4"]\n</code></pre>',
].join("\n");

// The softer dark themes from issue #6. The reader must apply exactly these
// token values; they are the contract a later shared theme system reuses.
const CALLOUTS_HTML = [
  "<blockquote>",
  "<p>[!NOTE]",
  "Useful information.</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!tip]<br>",
  "Lower case, trailing spaces.</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!IMPORTANT]</p>",
  "<p>Second paragraph.</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!WARNING]</p>",
  "<ul>",
  "<li>a list</li>",
  "</ul>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!Caution]",
  "Mixed <strong>case</strong>.</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!NOTE] same line</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!NOTE]</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!INFO]",
  "unknown</p>",
  "</blockquote>",
  "<ul>",
  "<li><p>item</p>",
  "<blockquote>",
  "<p>[!TIP]",
  "in a list</p>",
  "</blockquote>",
  "</li>",
  "</ul>",
  "<blockquote>",
  "<blockquote>",
  "<p>[!TIP]",
  "nested</p>",
  "</blockquote>",
  "</blockquote>",
  "<blockquote>",
  "<p>Plain",
  "[!NOTE]</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!NOTE]",
  "escaped</p>",
  "</blockquote>",
  "<blockquote>",
  "<p>[!NOTE]<strong>bold</strong>",
  "on the marker line</p>",
  "</blockquote>",
].join("\n");

// MD4C output for tests/fixtures/footnotes.md, with the footnote guard in
// third_party/md4c/md4c.c.
const FOOTNOTES_HTML = [
  "<h1>Footnotes</h1>",
  "<p>Text with a note[^1], a named one[^Note], and the first again[^1].",
  "A missing one[^zz] stays text, and so does <code>[^1]</code> in code.</p>",
  "<blockquote>",
  "<p>A quote with a note[^q].</p>",
  "</blockquote>",
  "<p>[^1]: First note with <strong>bold</strong>.",
  "[^NOTE]: <a href=\"https://example.com\">https://example.com</a>",
  "[^unused]: Never referenced.</p>",
  "<p>[^q]: Source <strong>x</strong>[^y]: not a definition</p>",
].join("\n");

const CODE_HTML = [
  "<h1>Code</h1>",
  "<pre><code class=\"language-js\">function greet(name) {",
  "  // Say hello.",
  "  return &quot;Hello, &quot; + name + 42;",
  "}",
  "</code></pre>",
  "<pre><code class=\"language-python\">def area(r):",
  "    return 3.14 * r * r",
  "</code></pre>",
  "<pre><code class=\"language-sh\">echo &quot;$HOME&quot; | grep -c x",
  "</code></pre>",
  "<pre><code class=\"language-nosuchlanguage\">just text",
  "</code></pre>",
  "<pre><code>untagged",
  "</code></pre>",
  "<pre><code class=\"language-html\">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
  "&lt;img src=x onerror=alert(1)&gt;",
  "</code></pre>",
].join("\n");

const SOFT_THEME_TOKENS = {
  dim: {
    "--canvas": "#1e2023",
    "--surface": "#25282c",
    "--surface-muted": "#2d3035",
    "--border": "#393d43",
    "--text-primary": "#c8ccd2",
    "--text-secondary": "#9ea4ac",
    "--link": "#86aee6",
    "--code-canvas": "#282b30",
    "--selection": "#34486a",
    "--find": "#5c4d1f",
    "--find-current": "#7a5317",
    "--find-text": "#e8e4dc",
    "--quote-rule": "#4a4f56",
  },
  dusk: {
    "--canvas": "#221e19",
    "--surface": "#29241e",
    "--surface-muted": "#322c25",
    "--border": "#3f3830",
    "--text-primary": "#d4c8b4",
    "--text-secondary": "#a99c87",
    "--link": "#e0a86e",
    "--code-canvas": "#2c2721",
    "--selection": "#4d3f2c",
    "--find": "#6a5420",
    "--find-current": "#82561c",
    "--find-text": "#f1e9db",
    "--quote-rule": "#574c3f",
  },
};

function parseColor(value) {
  const text = String(value).trim().toLowerCase();
  let match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(text);
  if (match) {
    return match.slice(1).map((part) => parseInt(part, 16));
  }
  match = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(text);
  if (match) {
    return match.slice(1).map(Number);
  }
  fail("Unreadable colour: " + value);
}

function luminance(value) {
  const [red, green, blue] = parseColor(value).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

// WCAG 2 contrast ratio between two opaque colours.
function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Reads the applied theme: token values and the colours elements really get.
const READ_THEME = `(function () {
  var root = document.documentElement;
  var rootStyle = getComputedStyle(root);
  var article = document.getElementById("article");
  var token = function (name) { return rootStyle.getPropertyValue(name).trim().toLowerCase(); };
  var style = function (selector) { return getComputedStyle(article.querySelector(selector)); };
  var names = ["--canvas", "--surface", "--surface-muted", "--border", "--text-primary",
    "--text-secondary", "--link", "--code-canvas", "--selection", "--find",
    "--find-current", "--find-text", "--quote-rule"];
  var tokens = {};
  names.forEach(function (name) { tokens[name] = token(name); });
  var node = article.querySelector("figure.diagram g.node");
  var shape = node && node.querySelector(".label-container, rect, polygon, path");
  var label = node && (node.querySelector(".nodeLabel") || node.querySelector("text"));
  var edge = article.querySelector("figure.diagram .flowchart-link, figure.diagram path.edge");
  return {
    attribute: root.getAttribute("data-theme"),
    button: document.getElementById("themeButton").textContent,
    tokens: tokens,
    canvas: getComputedStyle(document.body).backgroundColor,
    body: style("p").color,
    heading: style("h2").color,
    link: style("p a").color,
    inlineCode: style("p code").color,
    inlineCodeBackground: style("p code").backgroundColor,
    codeBlock: style("pre code").color,
    codeBlockBackground: style("pre").backgroundColor,
    cell: style("td").color,
    cellBorder: style("td").borderBottomColor,
    headerCell: style("th").color,
    headerCellBackground: style("th").backgroundColor,
    quote: style("blockquote").color,
    quoteRule: style("blockquote").borderLeftColor,
    blockedImage: style(".blocked-image").color,
    blockedImageBackground: style(".blocked-image").backgroundColor,
    diagramFill: shape ? getComputedStyle(shape).fill : "",
    diagramLabel: label ? (label.tagName.toLowerCase() === "text"
      ? getComputedStyle(label).fill : getComputedStyle(label).color) : "",
    diagramLine: edge ? getComputedStyle(edge).stroke : "",
    colorScheme: rootStyle.colorScheme,
    wordmark: getComputedStyle(document.querySelector(".wordmark")).backgroundColor,
    // On every element of the article, inherited from the article.
    highlightShown: Array.from(new Set(Array.from(
      document.querySelectorAll("#article *"), function (node) {
        return getComputedStyle(node, "::highlight(leanmark-find)").backgroundColor + " " +
          getComputedStyle(node, "::highlight(leanmark-find-current)").backgroundColor;
      }))).join("/"),
    addedSheets: document.adoptedStyleSheets.length,
    highlightColors: Array.from(document.styleSheets).flatMap(function (sheet) {
      return Array.from(sheet.cssRules);
    }).filter(function (rule) {
      return /^\\.article::highlight\\(leanmark-find(-current)?\\)/.test(rule.selectorText || "");
    }).map(function (rule) { return rule.style.color; })
  };
}())`;

// Runs before reader.js: a stand-in for the WebView2 bridge that records what
// the reader posts and lets the test deliver host messages.
const HOST_STUB = `
  window.__posted = [];
  window.__listeners = [];
  window.chrome = window.chrome || {};
  window.chrome.webview = {
    postMessage: function (message) {
      window.__posted.push(String(message));
      // What the page showed when it said its first page was shown.
      if (String(message) === "page-shown") {
        var reader = document.getElementById("readerPane");
        var state = document.getElementById("statePane");
        window.__pageShown = {
          reader: !!reader && !reader.hidden,
          state: !!state && !state.hidden,
          render: document.documentElement.dataset.renderState || ""
        };
      }
    },
    // Records what the page hands over with objects, such as dropped files.
    postMessageWithAdditionalObjects: function (message, objects) {
      var list = Array.prototype.slice.call(objects || []);
      window.__postedWithObjects.push({
        message: String(message),
        names: list.map(function (item) { return item && item.name; }),
        allFiles: list.every(function (item) { return item instanceof File; })
      });
    },
    addEventListener: function (type, listener) {
      if (type === "message") { window.__listeners.push(listener); }
    }
  };
  window.__postedWithObjects = [];
  window.__deliver = function (data) {
    window.__listeners.forEach(function (listener) { listener({ data: data }); });
  };
`;

// Files dropped on the window (WebView2): only the host can read their full
// paths, so the page hands the File objects over in one "open-dropped"
// message. A drag without files, such as text or a link dragged inside the
// page, is left to the browser's own handling and posts nothing.
async function checkFileDrop(client, origin) {
  await client.send("Page.navigate", { url: origin + "/reader.html?lang=en" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to load again for the file drop");
  const drag = (type, withFiles) => client.evaluate(`(function () {
    var data = new DataTransfer();
    if (${withFiles}) {
      data.items.add(new File(["# One"], "one.md", { type: "text/markdown" }));
      data.items.add(new File(["# Two"], "two.md", { type: "text/markdown" }));
    } else {
      data.setData("text/plain", "other");
      data.setData("text/uri-list", "file:///home/u/notes/other.md");
    }
    var event = new DragEvent(${JSON.stringify(type)},
      { bubbles: true, cancelable: true, dataTransfer: data });
    document.body.dispatchEvent(event);
    return { prevented: event.defaultPrevented,
      calls: window.__postedWithObjects.slice() };
  }())`);

  const fileOver = await drag("dragover", true);
  check(fileOver.prevented && fileOver.calls.length === 0,
    "a drag carrying files is taken and posts nothing before the drop " +
    JSON.stringify(fileOver));
  const fileDrop = await drag("drop", true);
  check(fileDrop.prevented && fileDrop.calls.length === 1 &&
    fileDrop.calls[0].message === "open-dropped" && fileDrop.calls[0].allFiles &&
    JSON.stringify(fileDrop.calls[0].names) === JSON.stringify(["one.md", "two.md"]),
    "a file drop hands the files to the host in one open-dropped message " +
    JSON.stringify(fileDrop));

  await client.evaluate("window.__postedWithObjects.length = 0; true");
  const textOver = await drag("dragover", false);
  const textDrop = await drag("drop", false);
  check(!textOver.prevented && !textDrop.prevented && textDrop.calls.length === 0,
    "a drag without files keeps the default handling and posts nothing " +
    JSON.stringify({ over: textOver, drop: textDrop }));
}

// GitHub callouts. CALLOUTS_HTML is MD4C's output for
// tests/fixtures/callouts.md. GitHub's rules, checked against its own
// renderer: the marker is the whole first line of a top-level quote, in any
// case, and something has to follow it. Quotes inside lists or other quotes
// stay quotes.
async function checkCallouts(client, origin) {
  await client.send("Page.navigate", { url: origin + "/reader.html?lang=en" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to load again for the callouts");
  const deliver = (data) => client.evaluate(
    "window.__deliver(" + JSON.stringify(data) + "); true");
  await deliver({ type: "host", copySource: true, tabs: true });
  await deliver({
    type: "document", tabId: 1, theme: "light", fileName: "callouts.md",
    path: "/fixtures/callouts.md", documentBaseUrl: "", sourceBytes: 400,
    hasMermaid: false, html: CALLOUTS_HTML,
  });
  await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
    "the callout document");
  const shape = await client.evaluate(`(function () {
    var article = document.getElementById("article");
    return {
      callouts: Array.from(article.querySelectorAll(".markdown-alert")).map(function (box) {
        var title = box.querySelector(":scope > .markdown-alert-title");
        var icon = title && title.querySelector("svg");
        return {
          kind: box.className,
          parent: box.parentElement === article,
          title: title ? title.textContent : null,
          iconHidden: !!icon && icon.getAttribute("aria-hidden") === "true" &&
            !!icon.querySelector("path"),
          body: Array.from(box.children).slice(1).map(function (child) {
            return child.tagName + ":" + child.textContent.trim();
          })
        };
      }),
      quotes: Array.from(article.querySelectorAll("blockquote")).map(function (quote) {
        return quote.textContent.replace(/\\s+/g, " ").trim();
      })
    };
  })()`);
  const expected = [
    ["markdown-alert markdown-alert-note", "Note", ["P:Useful information."]],
    ["markdown-alert markdown-alert-tip", "Tip", ["P:Lower case, trailing spaces."]],
    ["markdown-alert markdown-alert-important", "Important", ["P:Second paragraph."]],
    ["markdown-alert markdown-alert-warning", "Warning", ["UL:a list"]],
    ["markdown-alert markdown-alert-caution", "Caution", ["P:Mixed case."]],
    ["markdown-alert markdown-alert-note", "Note", ["P:escaped"]],
  ];
  check(shape.callouts.length === expected.length && expected.every((want, index) => {
    const got = shape.callouts[index];
    return got.kind === want[0] && got.title === want[1] && got.parent &&
      got.iconHidden && JSON.stringify(got.body) === JSON.stringify(want[2]);
  }), "the five callout types render with a title, an icon, and their body " +
    JSON.stringify(shape.callouts));
  check(JSON.stringify(shape.quotes) === JSON.stringify([
    "[!NOTE] same line", "[!NOTE]", "[!INFO] unknown", "[!TIP] in a list",
    "[!TIP] nested", "[!TIP] nested", "Plain [!NOTE]", "[!NOTE]bold on the marker line",
  ]), "a marker with text after it, a bare marker, an unknown type, and quotes " +
    "inside lists or quotes stay plain quotes " + JSON.stringify(shape.quotes));
  check(await client.evaluate(
    '!!document.querySelector("#article .markdown-alert strong")'),
    "inline formatting in a callout body is kept");

  // Each callout has its own colour, and its title passes WCAG AA against the
  // page in every theme.
  const READ_CALLOUTS = `(function () {
    var canvas = getComputedStyle(document.documentElement)
      .getPropertyValue("--canvas").trim();
    return {
      canvas: canvas,
      boxes: Array.from(document.querySelectorAll("#article .markdown-alert"))
        .slice(0, 5).map(function (box) {
          var title = box.querySelector(".markdown-alert-title");
          return {
            rule: getComputedStyle(box).borderLeftColor,
            ruleWidth: parseFloat(getComputedStyle(box).borderLeftWidth),
            title: getComputedStyle(title).color,
            icon: getComputedStyle(title.querySelector("svg")).fill
          };
        })
    };
  })()`;
  for (const [theme, scheme] of [["light", "light"], ["dark", "light"],
    ["dim", "light"], ["dusk", "light"], ["system", "light"], ["system", "dark"]]) {
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: scheme }],
    });
    await deliver({ type: "theme", value: theme });
    const look = await client.evaluate(READ_CALLOUTS);
    const label = theme + (theme === "system" ? " (" + scheme + ")" : "");
    const colours = new Set(look.boxes.map((box) => parseColor(box.rule).join()));
    check(colours.size === 5 && look.boxes.every((box) =>
      box.ruleWidth >= 3 &&
      parseColor(box.rule).join() === parseColor(box.title).join() &&
      parseColor(box.icon).join() === parseColor(box.title).join()),
    "the " + label + " theme gives each callout its own colour on the rule, " +
      "title, and icon " + JSON.stringify(look));
    const lowest = Math.min(...look.boxes.map((box) => contrast(box.title, look.canvas)));
    check(lowest >= 4.5, "callout titles pass WCAG AA in the " + label +
      " theme (" + lowest.toFixed(2) + ")");
  }
  await client.send("Emulation.setEmulatedMedia", { features: [] });
}

// Footnotes, as GitHub shows them: references become numbered links in the
// order they are first used, and the notes move to a list at the end with
// links back. A label is matched in any case, a definition nobody refers to
// is left out, and a reference without a definition stays text.
async function checkFootnotes(client, origin) {
  await client.send("Page.navigate", { url: origin + "/reader.html?lang=en" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to load again for the footnotes");
  const deliver = (data) => client.evaluate(
    "window.__deliver(" + JSON.stringify(data) + "); true");
  await deliver({ type: "host", copySource: true, tabs: true });
  // The reader scrolls to the top in the frame after it says it is ready. On
  // a slow runner that frame is late, so it is made late here every time.
  await client.evaluate(`(function () {
    var frame = window.requestAnimationFrame.bind(window);
    window.__heldFrames = 0;
    window.requestAnimationFrame = function (callback) {
      window.__heldFrames += 1;
      return frame(function (time) {
        window.setTimeout(function () {
          window.__heldFrames -= 1;
          callback(time);
        }, 2000);
      });
    };
    return true;
  })()`);
  await deliver({
    type: "document", tabId: 1, theme: "light", fileName: "footnotes.md",
    path: "/fixtures/footnotes.md", documentBaseUrl: "", sourceBytes: 400,
    hasMermaid: false, html: FOOTNOTES_HTML,
  });
  await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
    "the footnote document");
  // Frame callbacks run in the order they were asked for, so this one runs
  // after the reader has scrolled to the top.
  await client.evaluate("new Promise(function (done) { " +
    "window.requestAnimationFrame(function () { done(true); }); })");
  const notes = await client.evaluate(`(function () {
    var article = document.getElementById("article");
    var section = article.querySelector("section.footnotes");
    return {
      references: Array.from(article.querySelectorAll("sup > a.footnote-ref")).map(function (a) {
        return [a.textContent, a.getAttribute("href"), a.id];
      }),
      paragraph: article.querySelector("p").textContent,
      code: article.querySelector("p code").textContent,
      last: !!section && article.lastElementChild === section,
      label: section && section.getAttribute("aria-label"),
      notes: section ? Array.from(section.querySelectorAll("ol > li")).map(function (li) {
        return {
          id: li.id,
          text: li.textContent,
          bold: !!li.querySelector("strong"),
          link: !!li.querySelector('a[href="https://example.com"]'),
          back: Array.from(li.querySelectorAll("a.footnote-backref")).map(function (a) {
            return [a.getAttribute("href"), a.getAttribute("aria-label")];
          })
        };
      }) : [],
      leftover: Array.from(article.querySelectorAll("p")).filter(function (p) {
        return /^\\[\\^/.test(p.textContent);
      }).length,
      unused: article.textContent.indexOf("Never referenced") >= 0,
      headings: article.querySelectorAll("h1, h2, h3, h4, h5, h6").length,
      quote: article.querySelector("blockquote").textContent.trim()
    };
  })()`);
  check(JSON.stringify(notes.references) === JSON.stringify([
    ["1", "#fn:1", "fnref:1"], ["2", "#fn:2", "fnref:2"],
    ["1", "#fn:1", "fnref:1:2"], ["3", "#fn:3", "fnref:3"],
  ]), "references become numbered links in order of first use, in any case " +
    JSON.stringify(notes.references));
  check(/A missing one\[\^zz\] stays text/.test(notes.paragraph) && notes.code === "[^1]",
    "a reference without a definition and one in code stay text " +
    JSON.stringify([notes.paragraph, notes.code]));
  check(notes.last && notes.label === "Footnotes" && JSON.stringify(notes.notes.map((note) =>
    [note.id, note.text, note.back])) === JSON.stringify([
    ["fn:1", "First note with bold. ↩ ↩2",
      [["#fnref:1", "Back to reference 1"], ["#fnref:1:2", "Back to reference 1-2"]]],
    ["fn:2", "https://example.com ↩", [["#fnref:2", "Back to reference 2"]]],
    // A "[^y]:" after other text on the line does not start a definition.
    ["fn:3", "Source x[^y]: not a definition ↩", [["#fnref:3", "Back to reference 3"]]],
  ]) && notes.notes[0].bold && notes.notes[1].link,
  "the notes are listed at the end with links back to each reference " +
    JSON.stringify(notes.notes));
  check(notes.leftover === 0 && !notes.unused && notes.quote === "A quote with a note3.",
    "definitions leave the text, and an unused one is left out " + JSON.stringify(notes));
  check(notes.headings === 1, "the notes add no heading, so section copy keeps its count");

  // Following a reference brings its note into view below the toolbar, and
  // the back link returns to the reference.
  const placed = (selector) => client.evaluate(`(function () {
    var target = document.getElementById(${JSON.stringify(selector)});
    var rect = target.getBoundingClientRect();
    var chrome = document.querySelector(".chrome").getBoundingClientRect().bottom;
    var placed = rect.top >= chrome - 1 && rect.bottom <= innerHeight + 1;
    // The numbers go into the check's message when it fails.
    return placed || JSON.stringify({ top: rect.top, bottom: rect.bottom,
      toolbar: chrome, innerHeight: innerHeight, scrollY: scrollY });
  })()`);
  // A smooth scroll passes through the viewport before it stops, so the
  // place is read once the page has stopped moving.
  const settled = async () => {
    let last = -1;
    for (let tries = 0; tries < 40; tries += 1) {
      const now = await client.evaluate("scrollY");
      if (now === last) {
        return;
      }
      last = now;
      await delay(150);
    }
  };
  // Space before, between and after, so neither target sits at an end of the
  // page where the browser could not scroll it under the toolbar.
  await client.evaluate(`(function () {
    var article = document.getElementById("article");
    var spacer = function () {
      var block = document.createElement("div");
      block.style.height = "3000px";
      return block;
    };
    article.insertBefore(spacer(), article.firstChild);
    article.insertBefore(spacer(), article.querySelector("section.footnotes"));
    article.appendChild(spacer());
    return true;
  })()`);
  // At 200% the document is zoomed but the toolbar is not, which is where an
  // offset that ignores the zoom would hide the target.
  await deliver({ type: "zoom", percent: 200 });
  // A DOM click, as the outline jump test uses: mouse coordinates under CSS
  // zoom differ between Chrome versions.
  await client.evaluate('document.getElementById("fnref:3").click(); true');
  await waitFor(client, `(function () {
    var target = document.getElementById("fn:3");
    var rect = target.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  })()`, "the third note to come into view");
  await waitFor(client, "window.__heldFrames === 0", "the late frames to run");
  await settled();
  const note = await placed("fn:3");
  check(note === true, "following a reference at 200% shows its note below the toolbar " +
    (note === true ? "" : note));
  check(JSON.stringify(await client.evaluate("window.__posted.filter(function (m) { " +
    "return m.indexOf('open-link') === 0; })")) === "[]",
  "footnote links stay in the page and ask the host for nothing");
  await client.evaluate(
    'document.getElementById("fn:3").querySelector("a.footnote-backref").click(); true');
  await waitFor(client, `(function () {
    var rect = document.getElementById("fnref:3").getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  })()`, "the reference to come back into view");
  await settled();
  const back = await placed("fnref:3");
  check(back === true, "the back link at 200% returns to the reference below the toolbar " +
    (back === true ? "" : back));
  await deliver({ type: "zoom", percent: 100 });

  // Note 1 refers to a label used nowhere else, which joins the end of the
  // list, and so on down the chain. Listing the notes must not walk every
  // label again for each note: with 2,000 notes that was two million steps.
  const chain = ["<p>Start[^n1].</p>"];
  for (let index = 1; index <= 2000; index += 1) {
    chain.push("<p>[^n" + index + "]: Note " + index +
      (index < 2000 ? " then[^n" + (index + 1) + "]" : "") + "</p>");
  }
  const chained = await client.evaluate(`(function () {
    var steps = 0;
    var iterator = Object.getPrototypeOf(new Map().keys());
    var next = iterator.next;
    iterator.next = function () { steps += 1; return next.call(this); };
    try {
      window.__deliver(${JSON.stringify({
        type: "document", tabId: 1, theme: "light", fileName: "chain.md",
        path: "/fixtures/chain.md", documentBaseUrl: "", sourceBytes: 100,
        hasMermaid: false, html: chain.join("\n"),
      })});
    } finally {
      iterator.next = next;
    }
    var items = document.querySelectorAll("#article section.footnotes > ol > li");
    return {
      steps: steps,
      count: items.length,
      inOrder: Array.from(items).every(function (item, index) {
        return item.id === "fn:" + (index + 1) &&
          item.textContent.indexOf("Note " + (index + 1)) === 0;
      })
    };
  }())`);
  check(chained.count === 2000 && chained.inOrder,
    "a note first referenced from another note joins the end of the list " +
    JSON.stringify(chained));
  check(chained.steps < 10000,
    "2,000 footnotes are listed in " + chained.steps +
    " steps through the labels, not about two million");
}

// Syntax colours. highlight.js loads only for a document with a fenced code
// block that names a language, like KaTeX, and colours only languages it
// knows. CODE_HTML is MD4C's output for tests/fixtures/code.md.
async function checkCodeColours(client, origin) {
  await client.send("Page.navigate", { url: origin + "/reader.html?lang=en" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to load again for the code colours");
  const deliver = (data) => client.evaluate(
    "window.__deliver(" + JSON.stringify(data) + "); true");
  const show = (html, name) => deliver({
    type: "document", tabId: 1, theme: "light", fileName: name,
    path: "/fixtures/" + name, documentBaseUrl: "", sourceBytes: html.length,
    hasMermaid: false, html,
  });
  await deliver({ type: "host", copySource: true, tabs: true });
  await show('<h1>Plain</h1>\n<p>Inline <code>const x</code>.</p>\n' +
    '<pre><code>const untagged = 1;\n</code></pre>\n' +
    '<pre><code class="language-text">plain text\n</code></pre>\n', "plain.md");
  await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
    "the document without tagged code");
  await delay(300);
  check(await client.evaluate(
    '!window.hljs && !document.querySelector(\'script[src*="highlight"]\') && ' +
    '!document.documentElement.dataset.codeState'),
  "a document with only untagged or text blocks does not load highlight.js");

  // highlight.js reports an unknown language on the console; the page asks
  // it only about languages it knows.
  await client.evaluate(`window.__consoleErrors = [];
    console.error = function () {
      window.__consoleErrors.push(Array.from(arguments).join(" "));
    }; true`);

  await show(CODE_HTML, "code.md");
  await waitFor(client, 'document.documentElement.dataset.codeState === "ready"',
    "the code blocks to be coloured");
  const blocks = await client.evaluate(`(function () {
    return Array.from(document.querySelectorAll("#article pre > code")).map(function (code) {
      return {
        language: (/language-(\\S+)/.exec(code.className) || [])[1] || "",
        text: code.textContent,
        kinds: Array.from(new Set(Array.from(code.querySelectorAll("span"))
          .map(function (span) { return span.className; }))).sort(),
        elements: Array.from(code.querySelectorAll("*")).map(function (node) {
          return node.tagName;
        }).filter(function (tag) { return tag !== "SPAN"; })
      };
    });
  })()`);
  const byLanguage = Object.fromEntries(blocks.map((block) => [block.language, block]));
  check(blocks.length === 6 && byLanguage.js.kinds.includes("hljs-keyword") &&
    byLanguage.js.kinds.includes("hljs-string") &&
    byLanguage.js.kinds.includes("hljs-comment") &&
    byLanguage.python.kinds.includes("hljs-keyword") &&
    byLanguage.sh.kinds.length > 0,
  "tagged blocks in known languages and aliases are coloured " + JSON.stringify(blocks));
  check(byLanguage.nosuchlanguage.kinds.length === 0 && byLanguage[""].kinds.length === 0 &&
    JSON.stringify(await client.evaluate("window.__consoleErrors")) === "[]",
  "an unknown language and an untagged block stay plain, with nothing on the console " +
    JSON.stringify(blocks));
  check(blocks.every((block) => block.elements.length === 0) &&
    byLanguage.html.text === '<script>alert("x")</script>\n<img src=x onerror=alert(1)>\n' &&
    await client.evaluate('!document.querySelector("#article script, #article img")'),
  "code that looks like HTML stays text " + JSON.stringify(byLanguage.html));
  check(byLanguage.js.text === 'function greet(name) {\n  // Say hello.\n' +
    '  return "Hello, " + name + 42;\n}\n',
  "colouring keeps the exact code text " + JSON.stringify(byLanguage.js.text));

  // Colours: every token class has a theme colour that passes WCAG AA on the
  // code background, and the main kinds differ, in every theme.
  const TOKENS = ["hljs-keyword", "hljs-title function_", "hljs-number",
    "hljs-string", "hljs-built_in", "hljs-comment", "hljs-name", "hljs-addition",
    "hljs-deletion", "hljs-attr", "hljs-meta", "hljs-regexp", "hljs-symbol",
    "hljs-section", "hljs-selector-tag", "hljs-type", "hljs-variable language_"];
  const READ_TOKENS = `(function () {
    var code = document.querySelector("#article pre > code");
    var canvas = getComputedStyle(code.parentElement).backgroundColor;
    var colours = ${JSON.stringify(TOKENS)}.map(function (kind) {
      var probe = document.createElement("span");
      probe.className = kind;
      probe.textContent = "x";
      code.appendChild(probe);
      var colour = getComputedStyle(probe).color;
      probe.remove();
      return colour;
    });
    return { canvas: canvas, text: getComputedStyle(code).color, colours: colours };
  })()`;
  for (const [theme, scheme] of [["light", "light"], ["dark", "light"],
    ["dim", "light"], ["dusk", "light"], ["system", "light"], ["system", "dark"]]) {
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: scheme }],
    });
    await deliver({ type: "theme", value: theme });
    const look = await client.evaluate(READ_TOKENS);
    const label = theme + (theme === "system" ? " (" + scheme + ")" : "");
    const ratios = look.colours.map((colour) => contrast(colour, look.canvas));
    const lowest = Math.min(...ratios);
    check(lowest >= 4.5, "every syntax colour passes WCAG AA on the code background in the " +
      label + " theme (" + lowest.toFixed(2) + " for " +
      TOKENS[ratios.indexOf(lowest)] + ")");
    const main = [0, 1, 2, 3, 4, 5, 6].map((index) => parseColor(look.colours[index]).join());
    check(new Set(main).size === 7 && !main.includes(parseColor(look.text).join()),
      "keywords, names, numbers, strings, built-ins, comments, and tags each have " +
      "their own colour in the " + label + " theme " + JSON.stringify(look));
  }
  await client.send("Emulation.setEmulatedMedia", { features: [] });
  await deliver({ type: "theme", value: "light" });

  // Size limits: a block of 100,000 characters is coloured and one more
  // character is not; colouring stops after 2,000,000 characters in all.
  const line = "let value = 1;\n";
  const sized = (length) => line.repeat(Math.floor(length / line.length)) +
    "x".repeat(length % line.length);
  const block = (text) => '<pre><code class="language-js">' + text + "</code></pre>\n";
  await show(block(sized(100000)) + block(sized(100001)), "large.md");
  await waitFor(client, 'document.documentElement.dataset.codeState === "ready"',
    "the large blocks");
  check(JSON.stringify(await client.evaluate(
    'Array.from(document.querySelectorAll("#article pre > code")).map(function (c) { ' +
    'return [c.textContent.length, !!c.querySelector("span")]; })')) ===
    JSON.stringify([[100000, true], [100001, false]]),
  "a block of 100,000 characters is coloured and a longer one is not");
  await show(block(sized(100000)).repeat(20) + block("let after = 1;"), "many.md");
  await waitFor(client, 'document.documentElement.dataset.codeState === "ready" && ' +
    'document.querySelectorAll("#article pre > code").length === 21',
  "the many blocks");
  check(JSON.stringify(await client.evaluate(
    'Array.from(document.querySelectorAll("#article pre > code")).map(function (c) { ' +
    'return !!c.querySelector("span"); })')) ===
    JSON.stringify(Array(20).fill(true).concat([false])),
  "colouring stops after 2,000,000 characters of code in one document");

  // The page takes highlight.js's markup only when it is nothing but <span
  // class> around the same text. A highlighter that returns anything else
  // leaves the block plain.
  for (const [name, markup] of [
    ["an element other than span", '<img src="x" onerror="window.__bad = 1">let a = 1;'],
    ["a link with a highlight.js class", '<a class="hljs-keyword">let</a> a = 1;'],
    ["an attribute other than class", '<span class="hljs-keyword" onclick="x()">let</span> a = 1;'],
    ["a class that is not highlight.js's", '<span class="copy-section">let</span> a = 1;'],
    ["different text", '<span class="hljs-keyword">var</span> a = 1;'],
  ]) {
    await client.evaluate(`window.hljs = {
      getLanguage: function () { return {}; },
      highlight: function () { return { value: ${JSON.stringify(markup)} }; }
    }; true`);
    await show(block("let a = 1;"), "fake.md");
    await waitFor(client, 'document.documentElement.dataset.codeState === "ready"',
      "the block with " + name);
    check(await client.evaluate(
      '(function () { var code = document.querySelector("#article pre > code"); ' +
      'return !code.querySelector("*") && code.textContent === "let a = 1;" && ' +
      '!window.__bad; })()'),
    "markup with " + name + " is refused and the block stays plain");
  }
}

// The copy button on code blocks. There is one button for the whole page,
// not one per block: it moves over the block under the pointer or with
// keyboard focus, sits in that block's top right corner, copies the block's
// exact code through the host, says "Copied" for a moment, and follows the
// interface language. A block itself stays as MD4C wrote it, plus a tab stop.
async function checkCodeCopy(client, origin) {
  await client.send("Page.navigate", { url: origin + "/reader.html?lang=en" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to load again for the code copy button");
  // Opacity as it ends up: the fade is finished first, so a headless browser
  // that is slow to draw frames does not leave it half way.
  await client.evaluate(`window.__opacity = function (element) {
    element.getAnimations().forEach(function (animation) { animation.finish(); });
    return getComputedStyle(element).opacity;
  }; true`);
  const deliver = (data) => client.evaluate(
    "window.__deliver(" + JSON.stringify(data) + "); true");
  const posted = () => client.evaluate("window.__posted.slice()");
  const clearPosted = () => client.evaluate("window.__posted.length = 0; true");
  const show = (html) => deliver({
    type: "document", tabId: 1, theme: "light", fileName: "code.md",
    path: "/fixtures/code.md", documentBaseUrl: "", sourceBytes: html.length,
    hasMermaid: false, html,
  });
  const copies = async () => (await posted()).filter((m) => m.startsWith("copy-text|"));
  const mouse = (x, y, type = "mouseMoved") => client.send("Input.dispatchMouseEvent",
    { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
  // The block's centre after scrolling it into view.
  const blockPoint = (index) => client.evaluate(`(function () {
    var pre = document.querySelectorAll("#article pre")[${index}];
    pre.scrollIntoView({ block: "center" });
    var rect = pre.getBoundingClientRect();
    return { x: rect.left + 40, y: rect.top + rect.height / 2 };
  }())`);
  const hover = async (index) => {
    const point = await blockPoint(index);
    await mouse(point.x, point.y);
    await waitFor(client, 'window.__opacity(document.querySelector(".copy-code")) === "1"',
      "the copy button to show over block " + index, 3);
  };
  const leave = async () => {
    await mouse(2, 2);
    await delay(400);
  };
  // Where the button is against a block, in screen pixels: #69's button was
  // 28 px, 8 px in from the block's top and right edges, all times the zoom.
  const placement = (index) => client.evaluate(`(function () {
    var pre = document.querySelectorAll("#article pre")[${index}].getBoundingClientRect();
    var button = document.querySelector(".copy-code");
    var rect = button.getBoundingClientRect();
    var style = getComputedStyle(button);
    return { top: rect.top - pre.top, right: pre.right - rect.right,
      width: rect.width, opacity: window.__opacity(button), events: style.pointerEvents,
      hidden: document.getElementById("codeCopy").getAttribute("aria-hidden") };
  })()`);
  const buttonCentre = () => client.evaluate(`(function () {
    var rect = document.querySelector(".copy-code").getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }())`);
  // Tab with Alt (1), Ctrl (2), Meta (4) or Shift (8).
  const tab = async (modifiers = 0) => {
    for (const type of ["rawKeyDown", "keyUp"]) {
      await client.send("Input.dispatchKeyEvent", { type, key: "Tab", code: "Tab",
        windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers });
    }
  };
  const activeIs = (expression) => client.evaluate("document.activeElement === " + expression);
  const BLOCK = (index) => 'document.querySelectorAll("#article pre")[' + index + "]";
  const BUTTON = 'document.querySelector(".copy-code")';
  const near = (a, b) => Math.abs(a - b) <= 1;
  const placed = (where, zoom) => near(where.top, 8 * zoom) && near(where.right, 8 * zoom) &&
    near(where.width, 28 * zoom);
  const copyFrom = async (index) => {
    await hover(index);
    await client.evaluate('document.querySelector(".copy-code").click(); true');
  };

  // Before any document the button is hidden from screen readers, and its
  // "Copied" is never read on its own: the live region says it once.
  check(await client.evaluate('document.getElementById("codeCopy").getAttribute("aria-hidden") === "true" && ' +
    'document.querySelector(".copy-code-status").getAttribute("aria-hidden") === "true"'),
  "the copy button is hidden from screen readers until a block has it");

  await deliver({ type: "host", copySource: true, copyText: true, tabs: true });

  // A long document adds two elements per block, its pre and code, and
  // nothing else: no wrapper, no button and no status per block.
  const countFor = async (blocks) => {
    await show("<p>Start</p>\n" + "<pre><code>block\n</code></pre>\n".repeat(blocks));
    return client.evaluate('document.querySelectorAll("*").length');
  };
  const one = await countFor(1);
  const forty = await countFor(40);
  const perBlock = await client.evaluate(`(function () {
    var pres = Array.from(document.querySelectorAll("#article pre"));
    return {
      blocks: pres.length,
      bare: pres.filter(function (pre) {
        return pre.parentElement.id === "article" && pre.attributes.length === 1 &&
          pre.getAttribute("tabindex") === "0" && pre.childElementCount === 1 &&
          pre.firstElementChild.tagName === "CODE";
      }).length,
      buttons: document.querySelectorAll(".copy-code").length,
      statuses: document.querySelectorAll(".copy-code-status").length,
      inArticle: document.querySelectorAll("#article button, #article .code-block").length
    };
  })()`);
  check(forty - one === 39 * 2 && perBlock.blocks === 40 && perBlock.bare === 40 &&
    perBlock.buttons === 1 && perBlock.statuses === 1 && perBlock.inArticle === 0,
  "40 code blocks add only their pre and code, with one copy button for the page " +
    JSON.stringify({ one, forty, perBlock }));

  const QUOTED = "<blockquote>\n<pre><code>quoted code\n</code></pre>\n</blockquote>\n";
  const WIDE = "<pre><code>" + "wide ".repeat(80) + "end\n</code></pre>\n";
  const RAW = "<pre>raw pre, no code element\n</pre>\n";
  await show(CODE_HTML + WIDE + QUOTED + RAW +
    "<h2>After</h2>\n<p>Inline <code>x</code>.</p>\n");
  await waitFor(client, 'document.documentElement.dataset.codeState === "ready"',
    "the code blocks for the copy button");

  const resting = await client.evaluate(`(function () {
    var button = document.querySelector(".copy-code");
    return {
      name: button.getAttribute("aria-label") + "|" + button.title + "|" + button.type +
        "|" + button.textContent,
      opacity: window.__opacity(button),
      events: getComputedStyle(button).pointerEvents,
      hidden: document.getElementById("codeCopy").getAttribute("aria-hidden"),
      text: document.getElementById("article").innerText
    };
  })()`);
  check(resting.name === "Copy code|Copy code|button|" && resting.opacity === "0" &&
    resting.events === "none" && resting.hidden === "true" && !/Copy/.test(resting.text),
  "the copy button is named Copy code, hidden and out of reach at rest, and adds no " +
    "text to the document " + JSON.stringify({ ...resting, text: undefined }));

  // Hover shows it in the block's top right corner and moves it from block
  // to block; the pointer can go onto it; it hides when the pointer leaves.
  await hover(0);
  const first = await placement(0);
  check(placed(first, 1) && first.opacity === "1" && first.events === "auto" &&
    first.hidden === null,
  "hovering a code block shows the button in its top right corner " + JSON.stringify(first));
  await hover(2);
  const third = await placement(2);
  check(placed(third, 1) && third.opacity === "1",
    "hovering another block moves the button there " + JSON.stringify(third));
  const onButton = await client.evaluate(`(function () {
    var rect = document.querySelector(".copy-code").getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }())`);
  await mouse(onButton.x, onButton.y);
  await delay(400);
  check((await placement(2)).opacity === "1", "the button stays while the pointer is on it");
  await leave();
  const away = await placement(2);
  check(away.opacity === "0" && away.events === "none" && away.hidden === "true",
    "the button hides when the pointer leaves the block and the button " + JSON.stringify(away));
  // From the button straight out of the page hides it too.
  await hover(1);
  const fromButton = await client.evaluate(`(function () {
    var rect = document.querySelector(".copy-code").getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }())`);
  await mouse(fromButton.x, fromButton.y);
  await leave();
  check((await placement(1)).opacity === "0", "leaving from the button hides it");

  // Moving over the spans of one block does not move or measure anything.
  await hover(0);
  const span = await blockPoint(0);
  await client.evaluate(`window.__measured = 0;
    window.__rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      window.__measured += 1;
      return window.__rect.call(this);
    }; true`);
  for (const dx of [0, 30, 60, 90, 120, 150]) {
    await mouse(span.x + dx, span.y - 10);
    await mouse(span.x + dx, span.y + 10);
  }
  await delay(200);
  const measured = await client.evaluate("window.__measured");
  await client.evaluate("Element.prototype.getBoundingClientRect = window.__rect; true");
  check(measured === 0 && (await placement(0)).opacity === "1",
    "moving within a block keeps the button without measuring again (" + measured + ")");
  await leave();

  // A pre without a code element is not a code block: no tab stop, no button.
  const raw = await blockPoint(8);
  await mouse(raw.x, raw.y);
  await delay(400);
  check((await placement(8)).opacity === "0" &&
    await client.evaluate("!" + BLOCK(8) + '.hasAttribute("tabindex")'),
  "a pre without code gets no button and no tab stop");
  await leave();

  // Code scrolled sideways, a block inside a quote, and zoom.
  await client.evaluate('document.querySelectorAll("#article pre")[6].scrollLeft = 300; true');
  await hover(6);
  const wide = await placement(6);
  check(await client.evaluate('document.querySelectorAll("#article pre")[6].scrollLeft') > 0 &&
    placed(wide, 1) && wide.opacity === "1",
  "on code scrolled sideways the button stays in the block's corner " + JSON.stringify(wide));
  await hover(7);
  const quoted = await placement(7);
  check(placed(quoted, 1), "on a block inside a quote too " + JSON.stringify(quoted));
  await leave();
  await deliver({ type: "zoom", percent: 200 });
  await hover(0);
  const zoomed = await placement(0);
  check(placed(zoomed, 2) && zoomed.opacity === "1",
    "at 200% the button is twice the size, in the same corner " + JSON.stringify(zoomed));
  // A zoom change while the button shows moves it with the block.
  await deliver({ type: "zoom", percent: 150 });
  await delay(100);
  const rezoomed = await placement(0);
  check(placed(rezoomed, 1.5), "a zoom change keeps the button on its block " +
    JSON.stringify(rezoomed));
  await leave();
  await client.evaluate('document.documentElement.setAttribute("data-zoom-fallback", ""); true');
  await hover(0);
  const scaled = await placement(0);
  check(placed(scaled, 1.5), "with the scale fallback for zoom too " + JSON.stringify(scaled));
  await leave();
  await client.evaluate('document.documentElement.removeAttribute("data-zoom-fallback"); true');
  await deliver({ type: "zoom", percent: 100 });

  // Content above that grows, such as a late image, moves the button with
  // its block. The block is reached with Tab, so the pointer plays no part.
  await client.evaluate(BLOCK(1) + ".focus(); true");
  for (let step = 0; step < 3 && !(await activeIs(BLOCK(2))); step += 1) {
    await tab();
  }
  await client.evaluate('document.querySelector("#article h1").style.paddingTop = "120px"; true');
  await delay(200);
  const grown = await placement(2);
  await client.evaluate('document.querySelector("#article h1").style.paddingTop = ""; ' +
    "document.activeElement.blur(); true");
  check(await activeIs("document.body") && placed(grown, 1) && grown.opacity === "1",
    "content growing above keeps the button on its block " + JSON.stringify(grown));
  // So does a zoom change, which leaves the column's width as it was.
  await client.evaluate(BLOCK(1) + ".focus(); true");
  for (let step = 0; step < 3 && !(await activeIs(BLOCK(2))); step += 1) {
    await tab();
  }
  await deliver({ type: "zoom", percent: 150 });
  await delay(200);
  const refit = await placement(2);
  await deliver({ type: "zoom", percent: 100 });
  await client.evaluate("document.activeElement.blur(); true");
  check(placed(refit, 1.5) && refit.opacity === "1",
    "a zoom change keeps the button on a block reached with Tab " + JSON.stringify(refit));
  // A wider window moves the centred column sideways without changing its
  // size, so only the layout pass can move the button with it.
  await client.evaluate(BLOCK(1) + ".focus(); true");
  for (let step = 0; step < 3 && !(await activeIs(BLOCK(2))); step += 1) {
    await tab();
  }
  const metrics = (width) => client.send("Emulation.setDeviceMetricsOverride",
    { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await metrics(1000);
  await delay(200);
  const widened = await placement(2);
  await metrics(1200);
  await client.evaluate("document.activeElement.blur(); true");
  check(placed(widened, 1) && widened.opacity === "1",
    "a window resize keeps the button on a block reached with Tab " + JSON.stringify(widened));

  // A real click on the button: once the pointer leaves, it hides, though
  // the button keeps the click's focus.
  await hover(3);
  const press3 = await buttonCentre();
  await clearPosted();
  await mouse(press3.x, press3.y);
  await mouse(press3.x, press3.y, "mousePressed");
  await mouse(press3.x, press3.y, "mouseReleased");
  const clicked = await copies();
  check(JSON.stringify(clicked) === JSON.stringify(["copy-text|1|just text"]),
    "a click on the button copies its block " + JSON.stringify(clicked));
  await leave();
  check(await activeIs(BUTTON) && (await placement(3)).opacity === "0",
    "after a click the button hides when the pointer leaves");
  await deliver({ type: "copied", requestId: 1, ok: true });
  await delay(1700);
  await client.evaluate("document.activeElement.blur(); true");

  // The button takes the code block's colours in every theme, and does not print.
  await hover(0);
  for (const theme of ["light", "dark", "dim", "dusk"]) {
    await deliver({ type: "theme", value: theme });
    const look = await client.evaluate(`(function () {
      var pre = getComputedStyle(document.querySelector("#article pre"));
      var button = getComputedStyle(document.querySelector(".copy-code"));
      return [pre.backgroundColor, pre.borderTopColor, button.backgroundColor,
        button.borderTopColor];
    })()`);
    check(look[0] === look[2] && look[1] === look[3],
      "the button has the code block's background and border in the " + theme +
      " theme " + JSON.stringify(look));
  }
  await deliver({ type: "theme", value: "light" });
  await client.send("Emulation.setEmulatedMedia", { media: "print" });
  check(await client.evaluate('getComputedStyle(document.getElementById("codeCopy")).display') ===
    "none", "the copy button does not print");
  await client.send("Emulation.setEmulatedMedia", { media: "" });
  await leave();

  // A mouse click puts focus in a block, but only the pointer keeps the
  // button there.
  const inside = await blockPoint(1);
  await mouse(inside.x, inside.y, "mousePressed");
  await mouse(inside.x, inside.y, "mouseReleased");
  await leave();
  check(await client.evaluate('document.activeElement === document.querySelectorAll("#article pre")[1]') &&
    (await placement(1)).opacity === "0",
  "a block focused by a click does not keep the button once the pointer leaves");

  // Keyboard: Tab reaches the block and shows the button, Tab again reaches
  // the button, and Tab from there goes on to the next block.
  await client.evaluate('document.querySelector("#article h1").tabIndex = -1; ' +
    'document.querySelector("#article h1").focus(); true');
  // The heading's own copy button may come first.
  for (let step = 0; step < 4 && !(await client.evaluate(
    'document.activeElement.tagName === "PRE"')); step += 1) {
    await press(client, "Tab");
  }
  await delay(400);
  const keyed = await placement(0);
  check(await client.evaluate('document.activeElement === document.querySelector("#article pre")') &&
    placed(keyed, 1) && keyed.opacity === "1",
  "Tab reaches the first block and shows its button " + JSON.stringify(keyed));
  await press(client, "Tab");
  const reached = await placement(0);
  check(await activeIs(BUTTON) && reached.opacity === "1" && reached.hidden === null,
    "Tab again reaches the copy button " + JSON.stringify(reached));
  // While it has keyboard focus, pointing at another block does not take it away.
  await hover(2);
  const kept = await placement(0);
  check(await activeIs(BUTTON) && placed(kept, 1) && kept.opacity === "1",
    "the focused button stays on its block while the pointer is on another " +
    JSON.stringify(kept));
  await leave();

  // Enter copies the exact code, without the colour markup or the final
  // newline, through the host.
  await clearPosted();
  for (const type of ["keyDown", "keyUp"]) {
    await client.send("Input.dispatchKeyEvent", {
      type, key: "Enter", code: "Enter", text: type === "keyDown" ? "\r" : undefined,
      windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
    });
  }
  const sent = await copies();
  check(JSON.stringify(sent) === JSON.stringify(["copy-text|2|function greet(name) {\n" +
    '  // Say hello.\n  return "Hello, " + name + 42;\n}']),
  "the button asks the host to copy the raw code " + JSON.stringify(sent));
  await deliver({ type: "copied", requestId: 2, ok: true });
  const copied = await client.evaluate(`(function () {
    var button = document.querySelector(".copy-code");
    return { mark: button.hasAttribute("data-copied"),
      status: button.previousElementSibling.textContent,
      opacity: window.__opacity(button) };
  })()`);
  await waitFor(client, 'document.getElementById("liveStatus").textContent === "Code copied."',
    "the copy to be announced", 3);
  check(copied.mark && copied.status === "Copied" && copied.opacity === "1",
    "a copy shows Copied beside the button " + JSON.stringify(copied));
  await delay(1700);
  check(await client.evaluate('(function () { var b = document.querySelector(".copy-code"); ' +
    'return !b.hasAttribute("data-copied") && b.previousElementSibling.textContent === ""; })()'),
  "Copied goes away after a moment");
  await press(client, "Tab");
  check(await activeIs(BLOCK(1)), "Tab from the button goes on to the next block");
  await press(client, "Tab");
  check(await activeIs(BUTTON) && placed(await placement(1), 1),
    "Tab from the second block reaches the button on that block");
  await tab(8);
  check(await activeIs(BLOCK(1)), "Shift+Tab from the button goes back to its block");
  await tab(8);
  check(!(await activeIs(BUTTON)) && !(await activeIs(BLOCK(1))),
    "Shift+Tab from a block goes back past it, not to the button");
  await client.evaluate(BLOCK(1) + ".focus(); true");
  // The browser keeps some of these keys for itself, so the page gets them
  // as events.
  for (const name of ["altKey", "ctrlKey", "metaKey"]) {
    await client.evaluate(BLOCK(1) + ".focus(); " + BLOCK(1) + ".dispatchEvent(new KeyboardEvent(" +
      '"keydown", { key: "Tab", bubbles: true, cancelable: true, ' + name + ": true })); true");
    check(!(await activeIs(BUTTON)), name + " with Tab on a block is left to the browser and the app");
  }
  await client.evaluate(BLOCK(1) + ".focus(); true");
  await press(client, "Tab");
  check(await activeIs(BUTTON), "the button again");
  await client.evaluate("document.activeElement.blur(); true");
  await delay(400);
  check((await placement(1)).opacity === "0", "the button hides when it loses focus");
  // Tab on a block while the pointer holds the button on another block goes
  // on through the page.
  await client.evaluate(BLOCK(0) + ".focus(); true");
  await hover(2);
  await tab();
  check(await activeIs(BLOCK(1)),
    "Tab on a block goes on when the button is on the block under the pointer");
  await leave();
  await client.evaluate("document.activeElement.blur(); true");
  await delay(400);
  check((await placement(1)).opacity === "0", "the button hides when the block loses focus");

  // Copied stays for its moment when the pointer leaves, and a copy that
  // ends after the button moved to another block marks nothing.
  await clearPosted();
  await copyFrom(1);
  await deliver({ type: "copied", requestId: 3, ok: true });
  await leave();
  check(await client.evaluate('document.querySelector(".copy-code").hasAttribute("data-copied") && ' +
    'window.__opacity(document.querySelector(".copy-code")) === "1"'),
  "Copied stays for its moment after the pointer leaves");
  await delay(1700);
  // A second copy starts its own moment.
  await copyFrom(1);
  await deliver({ type: "copied", requestId: 4, ok: true });
  await delay(1000);
  await copyFrom(1);
  await deliver({ type: "copied", requestId: 5, ok: true });
  await delay(800);
  check(await client.evaluate(BUTTON + '.hasAttribute("data-copied")'),
    "a second copy keeps Copied for its own moment");
  // Moving to another block takes Copied away.
  await hover(2);
  check(await client.evaluate("!" + BUTTON + '.hasAttribute("data-copied") && ' +
    'document.querySelector(".copy-code-status").textContent === ""'),
  "the button moved to another block does not say Copied");
  await delay(1000);
  await copyFrom(0);
  await hover(2);
  await deliver({ type: "copied", requestId: 6, ok: true });
  check(await client.evaluate('!document.querySelector(".copy-code").hasAttribute("data-copied")'),
    "a copy answered after the button moved on does not mark the new block");
  await leave();

  // Markup characters copy as themselves; a failed copy shows no Copied.
  await clearPosted();
  await copyFrom(5);
  check(JSON.stringify(await copies()) ===
    JSON.stringify(['copy-text|7|<script>alert("x")</script>\n<img src=x onerror=alert(1)>']),
  "code that looks like HTML is copied as its text");
  await deliver({ type: "copied", requestId: 7, ok: false });
  check(await client.evaluate('!document.querySelector(".copy-code").hasAttribute("data-copied")'),
    "a failed copy does not say Copied");
  await leave();

  // A host without copy-text: the page writes the clipboard itself.
  await deliver({ type: "host", copySource: true, tabs: true });
  await clearPosted();
  await client.evaluate(`window.__written = [];
    navigator.clipboard.writeText = function (text) {
      window.__written.push(text);
      return Promise.resolve();
    }; true`);
  await copyFrom(1);
  await waitFor(client, 'document.querySelector(".copy-code").hasAttribute("data-copied")',
    "the page's own copy", 3);
  check(JSON.stringify(await client.evaluate("window.__written")) ===
    JSON.stringify(["def area(r):\n    return 3.14 * r * r"]) &&
    (await copies()).length === 0,
  "without host copy the page copies the code itself");
  await leave();

  // The page sends at most 2,000,000 characters, the hosts' limit; a longer
  // block says the copy failed and asks the host for nothing.
  const long = (length) => "<pre><code>" + "x".repeat(length) + "\n</code></pre>\n";
  await deliver({ type: "host", copySource: true, copyText: true, tabs: true });
  await clearPosted();
  await copyFrom(0);
  await deliver({ type: "copied", requestId: 8, ok: true });
  await leave();
  check(await client.evaluate('document.querySelector(".copy-code").hasAttribute("data-copied")'),
    "Copied shows before the document changes");
  await show(long(2000000) + long(2000001));
  await waitFor(client, 'document.querySelectorAll("#article pre").length === 2',
    "the two long blocks");
  check(await client.evaluate('!document.querySelector(".copy-code").hasAttribute("data-copied") && ' +
    'document.querySelector(".copy-code-status").textContent === ""'),
  "a new document does not carry Copied over from the last one");
  await clearPosted();
  await copyFrom(0);
  await copyFrom(1);
  const longCopies = await client.evaluate('window.__posted.filter(function (m) { ' +
    'return m.indexOf("copy-text|") === 0; }).map(function (m) { ' +
    'return m.length - m.indexOf("|", 10) - 1; })');
  check(JSON.stringify(longCopies) === "[2000000]" && await client.evaluate(
    '!document.getElementById("statusToast").hidden && ' +
    'document.getElementById("statusToast").textContent === ' +
    '"LeanMark could not copy to the clipboard."'),
  "a block of 2,000,000 characters goes to the host and a longer one says the copy failed " +
    JSON.stringify(longCopies));
  await leave();
  await show(CODE_HTML);
  await waitFor(client, 'document.documentElement.dataset.codeState === "ready"',
    "the code blocks again");

  // A new document while the pointer is on the button takes the button away,
  // and with no block a click on it asks for nothing.
  await hover(1);
  const onIt = await buttonCentre();
  await mouse(onIt.x, onIt.y);
  await show('<p>Short, with <a href="#end">a link</a>.</p>\n');
  await delay(400);
  check(await client.evaluate('!document.getElementById("codeCopy").hasAttribute("data-shown") && ' +
    "window.__opacity(" + BUTTON + ') === "0"'),
  "a new document takes the button off the last document's block");
  await clearPosted();
  await client.evaluate(BUTTON + ".click(); true");
  check((await copies()).length === 0, "the button with no block copies nothing");
  await client.evaluate('document.querySelector("#article a").focus(); true');
  await press(client, "Tab");
  check(!(await activeIs(BUTTON)), "with no block, Tab never goes to the button");
  await client.evaluate("document.activeElement.blur(); true");
  await leave();
  await show(CODE_HTML);
  await waitFor(client, 'document.documentElement.dataset.codeState === "ready"',
    "the code blocks once more");

  // The labels follow the interface language.
  for (const [language, name, done] of [["zh-CN", "复制代码", "已复制"],
    ["ja", "コードをコピー", "コピーしました"], ["ru", "Копировать код", "Скопировано"],
    ["en", "Copy code", "Copied"]]) {
    await deliver({ type: "host", copySource: true, copyText: true, tabs: true,
      language, systemLanguage: "en-US" });
    await clearPosted();
    await copyFrom(2);
    const id = Number(((await copies())[0] || "").split("|")[1]);
    await deliver({ type: "copied", requestId: id, ok: true });
    const label = await client.evaluate(`(function () {
      var button = document.querySelector(".copy-code");
      return [button.getAttribute("aria-label"), button.title,
        button.previousElementSibling.textContent];
    })()`);
    check(JSON.stringify(label) === JSON.stringify([name, name, done]),
      "the copy button speaks " + language + " " + JSON.stringify(label));
    await leave();
  }

  // The button is reached only from its block: Tab from the last block's
  // button leaves the document and does not come back to the button.
  await client.evaluate(BLOCK(5) + ".focus(); true");
  await tab();
  check(await activeIs(BUTTON), "the last block's button");
  await tab();
  check(!(await activeIs(BUTTON)) && !(await activeIs(BLOCK(5))),
    "Tab from the last block's button goes on past the document");
  await client.evaluate("document.activeElement.blur(); true");

  // An engine without :focus-visible shows the button for any focus.
  await client.evaluate(`window.__matches = Element.prototype.matches;
    Element.prototype.matches = function (selector) {
      if (selector === ":focus-visible") {
        throw new SyntaxError("unsupported");
      }
      return window.__matches.call(this, selector);
    }; true`);
  await client.evaluate(BLOCK(0) + ".focus(); true");
  await delay(400);
  const fallback = await placement(0);
  await client.evaluate("Element.prototype.matches = window.__matches; " +
    "document.activeElement.blur(); true");
  check(placed(fallback, 1) && fallback.opacity === "1",
    "without :focus-visible a focused block still shows the button " + JSON.stringify(fallback));
}

// The version line and the optional update check (docs/update-check.md).
// The page only shows what the host found and posts the reader's choices,
// naming a version and never an address; the host makes the request and
// opens the release page.
// A long document for the reading positions: sections whose sub-headings
// repeat, as in a changelog, a list, a table, a long code block, and a
// diagram near the top.
function placesDocument({ before = "", skip = () => false, sections = 12, diagram = true } = {}) {
  const parts = ["<h1>Field notes</h1>", before];
  if (diagram) {
    parts.push('<pre><code class="language-mermaid">flowchart TD\n' +
      "  A[Start] --&gt; B[Middle]\n  B --&gt; C[Next]\n  C --&gt; D[End]\n</code></pre>");
  }
  for (let section = 1; section <= sections; section += 1) {
    if (skip(section)) {
      continue;
    }
    parts.push("<h2>Week " + section + "</h2>");
    for (const name of ["Added", "Fixed"]) {
      parts.push("<h3>" + name + "</h3>");
      for (let paragraph = 1; paragraph <= 4; paragraph += 1) {
        parts.push(`<p>Week ${section} ${name} paragraph ${paragraph}. ` +
          "The river was high in the morning and fell through the day, so the lower path opened again before dark. ".repeat(3) +
          "</p>");
      }
    }
    parts.push("<ul>" + Array.from({ length: 30 }, (_unused, item) =>
      `<li>Week ${section} list entry number ${item + 1} with a few words</li>`).join("\n") + "</ul>");
    parts.push("<table><thead><tr><th>Day</th><th>Level</th></tr></thead><tbody>" +
      Array.from({ length: 20 }, (_unused, row) =>
        `<tr><td>Week ${section} day ${row + 1}</td><td>${section * 100 + row}</td></tr>`).join("") +
      "</tbody></table>");
  }
  return parts.join("\n");
}

// The remembered reading positions (docs/reading-positions.md).
async function checkPlaces(client, origin) {
  const KEY = "00112233445566ff";
  const OTHER = "ffeeddccbbaa9988";
  const viewport = (width, height) => client.send("Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: false });
  const deliver = (message) => client.evaluate(
    "window.LeanMarkHost.receive(" + JSON.stringify(message) + "); true");
  const load = async (options = {}) => {
    await client.send("Page.navigate", { url: origin + "/reader.html" });
    await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
      "the reader to report ready for the reading positions");
    await deliver({ type: "host", copySource: true, tabs: true, places: true,
      zoom: options.zoom || 100, width: options.width || "narrow" });
  };
  const documentMessage = (html, extra = {}) => ({
    type: "document", tabId: 1, theme: "light", fileName: "notes.md", path: "/fixtures/notes.md",
    documentBaseUrl: "https://d1.doc.leanmark.invalid/", sourceBytes: 9000,
    hasMermaid: html.includes("language-mermaid"), placeKey: KEY, place: "", html, ...extra,
  });
  const settle = async () => {
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
      "the document of the reading positions to render");
    await client.evaluate("new Promise(function (done) { requestAnimationFrame(function () {" +
      " requestAnimationFrame(function () { done(true); }); }); })");
  };
  // What a reader sees at the top: the text of the smallest block there, how
  // far its top is from the toolbar, and the scroll position.
  const TOP = `(function () {
    var line = document.querySelector(".chrome").getBoundingClientRect().bottom;
    var found = null;
    document.querySelectorAll("#article h1, #article h2, #article h3, #article p, #article li, #article tr, #article pre, #article figure").forEach(function (node) {
      var box = node.getBoundingClientRect();
      if (!found && box.bottom > line + 2) {
        found = { text: node.textContent.trim().slice(0, 40), offset: Math.round(box.top - line),
          height: Math.round(box.height) };
      }
    });
    found.scroll = Math.round(window.scrollY);
    return found;
  }())`;
  const top = () => client.evaluate(TOP);
  const places = () => client.evaluate(
    'window.__posted.filter(function (m) { return m.indexOf("place|") === 0; })');
  const clear = () => client.evaluate("window.__posted.length = 0; true");
  // Scrolls as a reader does: a wheel turn, then the jump the test needs.
  const scrollTo = async (text, inside = 0) => {
    await client.evaluate(`(function () {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 1 }));
      var line = document.querySelector(".chrome").getBoundingClientRect().bottom;
      var node = Array.from(document.querySelectorAll("#article p, #article li, #article tr, #article h2, #article h3")).filter(
        function (item) { return item.textContent.indexOf(${JSON.stringify(text)}) === 0; })[0];
      var box = node.getBoundingClientRect();
      window.scrollBy({ top: box.top - line + box.height * ${inside}, behavior: "instant" });
      return true;
    }())`);
  };
  const remembered = async (text, inside = 0) => {
    await clear();
    await scrollTo(text, inside);
    await waitFor(client, 'window.__posted.some(function (m) { return m.indexOf("place|") === 0; })',
      "the reader to save the place at " + text, 5);
    const all = await places();
    return all[all.length - 1].split("|")[2];
  };

  await viewport(1120, 780);
  await load();
  await clear();
  await deliver(documentMessage(placesDocument()));
  await settle();
  await delay(700);
  check((await places()).length === 0, "a document that was not scrolled saves no place");

  await clear();
  await scrollTo("Week 7 Fixed paragraph 3", 0.4);
  await delay(900);
  const saved = await places();
  check(saved.length === 1 && saved[0].startsWith("place|" + KEY + "|v1;") &&
    /^v1(;([0-9a-f]{8}|0));\d+;\d+;\d+;\d+;([0-9a-f]{8}|0);\d+$/.test(saved[0].split("|")[2]),
    "scrolling saves one place once it stops " + JSON.stringify(saved));
  check(!/week|fixed|notes|river/i.test(saved.join("")), "a saved place holds nothing from the text");
  const before = await top();
  const place = saved[0].split("|")[2];

  await load();
  const firstFrame = await client.evaluate("new Promise(function (done) {" +
    "window.LeanMarkHost.receive(" + JSON.stringify(documentMessage(placesDocument(), { place })) + ");" +
    "requestAnimationFrame(function () { done(window.scrollY); }); })");
  check(firstFrame > 1000,
    "the first frame already shows the remembered place (" + Math.round(firstFrame) + ")");
  await clear();
  await settle();
  let after = await top();
  check(after.text === before.text && Math.abs(after.offset - before.offset) <= 4,
    "a document opens where it was left, also once its diagram is drawn " +
    JSON.stringify({ before, after }));
  await delay(700);
  check((await places()).length === 0, "opening at a place does not save it again");

  // Another window size, text size and width: the same text, not the same pixels.
  await viewport(700, 600);
  await load({ zoom: 150, width: "full" });
  await deliver(documentMessage(placesDocument(), { place, theme: "dark" }));
  await settle();
  after = await top();
  check(after.text === before.text &&
    Math.abs(after.offset / after.height - before.offset / before.height) < 0.05,
    "the place holds in another window size, zoom and theme " + JSON.stringify({ before, after }));

  // Older engines (Chrome before 128, and WebKit) give the boxes of zoomed
  // elements in the element's own pixels, so 150% does not show in them.
  // `top` measures what is on screen with the engine's own answer.
  await load({ zoom: 150, width: "full" });
  await client.evaluate(`(function () {
    var real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      var box = real.call(this);
      if (window.__realBoxes || !this.closest(".content-grid")) { return box; }
      return new DOMRect(box.x / 1.5, box.y / 1.5, box.width / 1.5, box.height / 1.5);
    };
    return true;
  }())`);
  const realBoxes = (on) => client.evaluate("window.__realBoxes = " + on + "; true");
  await deliver(documentMessage(placesDocument(), { place, theme: "dark" }));
  await settle();
  await realBoxes(true);
  after = await top();
  check(after.text === before.text &&
    Math.abs(after.offset / after.height - before.offset / before.height) < 0.05,
    "the place holds at another zoom in an engine with unzoomed boxes " +
    JSON.stringify({ before, after }));
  await clear();
  await scrollTo("Week 9 Fixed paragraph 2", 0.4);
  await realBoxes(false);
  await waitFor(client, 'window.__posted.some(function (m) { return m.indexOf("place|") === 0; })',
    "the reader to save the place in an engine with unzoomed boxes", 5);
  const old = (await places()).pop().split("|")[2];
  await load();
  await deliver(documentMessage(placesDocument(), { place: old }));
  await settle();
  after = await top();
  check(after.text.startsWith("Week 9 Fixed paragraph 2"),
    "such an engine also saves the right place at 150% " + JSON.stringify(after));
  await viewport(1120, 780);

  // A window that changes size before the reader does anything keeps the place.
  await load();
  await deliver(documentMessage(placesDocument(), { place }));
  await settle();
  await viewport(800, 780);
  await settle();
  after = await top();
  check(after.text === before.text, "resizing before reading on keeps the place " + JSON.stringify(after));
  await viewport(1120, 780);
  await settle();

  // Lists and tables: the entry, not only the block.
  for (const text of ["Week 5 list entry number 22", "Week 9 day 14", "Week 3"]) {
    await load();
    await deliver(documentMessage(placesDocument()));
    await settle();
    const spot = await remembered(text);
    await load();
    await deliver(documentMessage(placesDocument(), { place: spot }));
    await settle();
    after = await top();
    check(after.text.startsWith(text) && Math.abs(after.offset) <= 3,
      "the place in \"" + text + "\" comes back " + JSON.stringify(after));
  }

  // The file changed while it was closed.
  const edited = async (html, spot = place) => {
    await load();
    await deliver(documentMessage(html, { place: spot }));
    await settle();
    return top();
  };
  const extra = Array.from({ length: 40 }, (_unused, index) =>
    `<p>New line ${index} that was not here before, long enough to be told apart from the others.</p>`).join("");
  after = await edited(placesDocument({ before: "<h2>News</h2><h3>Fixed</h3>" + extra }));
  check(after.text === before.text, "text added above does not move the place " + JSON.stringify(after));
  after = await edited(placesDocument().replace("<p>Week 7 Fixed paragraph 1.", extra + "<p>Week 7 Fixed paragraph 1."));
  check(after.text === before.text, "text added in the same section does not move it " + JSON.stringify(after));
  after = await edited(placesDocument({ sections: 30 }));
  check(after.text === before.text, "a document that grew at its end opens at the place " + JSON.stringify(after));
  after = await edited(placesDocument().replace("<h2>Week 7</h2>", "<h2>Seventh week</h2>"));
  check(after.text === before.text, "a renamed heading is found by the text under it " + JSON.stringify(after));
  after = await edited(placesDocument().replace(/<p>Week 7 Fixed paragraph 3[^<]*<\/p>/,
    "<p>Entirely rewritten words stand here now, and none of the old ones are left in this one.</p>"));
  check(/^(Entirely rewritten|Week 7 Fixed)/.test(after.text),
    "a rewritten paragraph opens at the same block of its section " + JSON.stringify(after));
  after = await edited(placesDocument({ skip: (week) => week === 7 }));
  check(/^Week (6|7|8)|^(Added|Fixed)/.test(after.text) && after.scroll > 1000,
    "a removed section opens near the old place " + JSON.stringify(after));
  after = await edited("<h1>Field notes</h1>\n<p>Almost everything was removed from this file.</p>");
  check(after.scroll === 0, "a file that is now short opens without an error " + JSON.stringify(after));

  for (const bad of ["x", "v1;0;0", "v9;0;0;50;0;0;0;50", "v1;zzzzzzzz;0;0;0;0;0;50", 7, null, "v1;" + "9;".repeat(400)]) {
    await load();
    await deliver(documentMessage(placesDocument({ diagram: false }), { place: bad }));
    await settle();
    after = await top();
    if (after.scroll !== 0) {
      check(false, "a malformed place opens the document at the top " + JSON.stringify({ bad, after }));
    }
  }
  check(true, "a malformed place opens the document at the top");

  // A host that sent no place chose the top: a link to a heading, a new file.
  await load();
  await deliver(documentMessage(placesDocument()));
  await settle();
  check((await top()).scroll === 0, "a document without a place opens at the top");

  // A live reload keeps the position on screen, not the remembered one.
  await scrollTo("Week 2 Added paragraph 2");
  await delay(700);
  const reading = await top();
  await deliver(documentMessage(placesDocument(), { place }));
  await settle();
  after = await top();
  check(Math.abs(after.scroll - reading.scroll) < 60,
    "a live reload keeps its own position " + JSON.stringify({ reading, after }));

  // Leaving at once, before the pause that normally saves: the place still
  // goes to the file it belongs to.
  await clear();
  await scrollTo("Week 4 Added paragraph 2");
  await client.evaluate("new Promise(function (done) { requestAnimationFrame(function () { done(true); }); })");
  await deliver(documentMessage("<h1>Other</h1><p>Another file.</p>",
    { path: "/fixtures/other.md", fileName: "other.md", placeKey: OTHER }));
  await settle();
  await delay(700);
  const left = await places();
  check(left.length === 1 && left[0].startsWith("place|" + KEY + "|v1;"),
    "leaving a document saves its place under its own key " + JSON.stringify(left));

  // Back at the top there is nothing to remember.
  await load();
  await deliver(documentMessage(placesDocument(), { place }));
  await settle();
  await clear();
  await client.evaluate('window.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));' +
    ' window.scrollTo({ top: 0, behavior: "instant" }); true');
  await delay(900);
  check(JSON.stringify(await places()) === JSON.stringify(["place|" + KEY + "|"]),
    "going back to the top forgets the place " + JSON.stringify(await places()));

  // The reader takes over: nothing pulls the page back.
  await load();
  await deliver(documentMessage(placesDocument(), { place }));
  await settle();
  await scrollTo("Week 3 Added paragraph 1");
  await viewport(1000, 780);
  await settle();
  after = await top();
  check(/^Week (2|3|4)|^(Added|Fixed)/.test(after.text),
    "after the reader scrolls, the remembered place lets go " + JSON.stringify(after));
  await viewport(1120, 780);
  await settle();

  // Settings: one button forgets every place.
  await clear();
  await scrollTo("Week 6 Added paragraph 1");
  await clickSelector(client, "#settingsButton");
  const group = await client.evaluate(`({
    shown: !document.getElementById("placesGroup").hidden,
    label: document.getElementById("placesLabel").textContent,
    note: document.getElementById("placesNote").textContent,
    button: document.getElementById("clearPlaces").textContent
  })`);
  check(group.shown && group.label === "Reading positions" &&
    /remembers where you stopped/.test(group.note) && group.button === "Forget all reading positions",
    "settings has the reading positions " + JSON.stringify(group));
  await clear();
  await clickSelector(client, "#clearPlaces");
  await delay(900);
  const cleared = await client.evaluate("window.__posted.slice()");
  check(JSON.stringify(cleared.filter((message) => /^place/.test(message))) === '["places-clear"]',
    "the button asks the host to forget, and nothing is saved again " + JSON.stringify(cleared));
  await client.evaluate('window.scrollBy({ top: 60, behavior: "instant" }), true');
  await delay(900);
  check(!(await places()).length, "a small move by the layout does not save a place again");
  await scrollTo("Week 8 Added paragraph 1");
  await delay(900);
  check((await places()).length === 1, "scrolling on after that saves the place again");
  await deliver({ type: "placesCleared" });
  check(await client.evaluate('document.getElementById("statusToast").textContent') ===
    "LeanMark forgot all reading positions.", "the page says that the positions are forgotten");
  await press(client, "Escape");

  // A host without a store shows no such setting.
  await client.send("Page.navigate", { url: origin + "/reader.html" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to report ready without a store");
  await deliver({ type: "host", copySource: true, tabs: true });
  await deliver(documentMessage(placesDocument({ diagram: false }), { placeKey: undefined, place: undefined }));
  await settle();
  await clear();
  await scrollTo("Week 6 Added paragraph 1");
  await delay(700);
  check((await places()).length === 0 &&
    await client.evaluate('document.getElementById("placesGroup").hidden'),
    "a host without a store gets no places and shows no setting");
}

async function checkUpdateCheck(client, origin) {
  await client.send("Page.navigate", { url: origin + "/reader.html?lang=en" });
  await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
    "the reader to load again for the update check");
  const deliver = (data) => client.evaluate(
    "window.__deliver(" + JSON.stringify(data) + "); true");
  const posted = () => client.evaluate("window.__posted.slice()");
  const clearPosted = () => client.evaluate("window.__posted.length = 0; true");
  const visible = (id) => client.evaluate(
    "!document.getElementById(" + JSON.stringify(id) + ").hidden");
  const text = (id) => client.evaluate(
    "document.getElementById(" + JSON.stringify(id) + ").textContent");
  const openSettings = async () => {
    if (!(await visible("settingsPanel"))) {
      await clickSelector(client, "#settingsButton");
    }
  };
  const updateMessages = async () => (await posted()).filter((message) =>
    /^(update-check|open-release|dismiss-update)\|/.test(message));

  // The page says when its first page is shown, once per load, and only
  // after a document, an error, or the empty page is on screen.
  await delay(300);
  check((await posted()).indexOf("page-shown") < 0,
    "the page does not report a page shown before it shows one");
  await deliver({ type: "host", copySource: true, tabs: true, version: "0.9.0" });
  await deliver({
    type: "document", tabId: 1, theme: "light", fileName: "viewer.md",
    path: "/fixtures/viewer.md", documentBaseUrl: "", sourceBytes: 20,
    hasMermaid: false, html: "<h1>Update check</h1><p>Text.</p>",
  });
  await waitFor(client, 'window.__posted.indexOf("page-shown") >= 0',
    "the page to report its first page");
  const shown = await client.evaluate("window.__pageShown");
  check(shown.reader && !shown.state && shown.render === "ready",
    "the first page is reported once the document is on screen " + JSON.stringify(shown));
  await deliver({ type: "empty", theme: "light" });
  await deliver({
    type: "document", tabId: 1, theme: "light", fileName: "viewer.md",
    path: "/fixtures/viewer.md", documentBaseUrl: "", sourceBytes: 20,
    hasMermaid: false, html: "<h1>Again</h1>",
  });
  await delay(300);
  check((await posted()).filter((message) => message === "page-shown").length === 1,
    "the first page is reported once per load");

  // A Store host: the version line, and no setting or notice.
  await openSettings();
  check(await text("settingsVersion") === "LeanMark 0.9.0" && await visible("settingsVersion"),
    "Settings name the host's version");
  check(!(await visible("settingsUpdates")), "a host without updateCheck offers no setting");
  await deliver({ type: "update", version: "9.0.0" });
  check(!(await visible("updateBar")), "a host without updateCheck shows no notice");
  check((await updateMessages()).length === 0, "the page posts nothing about an update check");
  await deliver({ type: "host", copySource: true, tabs: true, version: "0.10.12" });
  check(await text("settingsVersion") === "LeanMark 0.10.12", "the version is the host's");
  await deliver({ type: "host", copySource: true, tabs: true, version: "<b>x</b>" });
  check(!(await visible("settingsVersion")), "a version that is not X.Y.Z is not shown");

  // The setting: off by default, and the choice goes to the host.
  await deliver({ type: "host", copySource: true, tabs: true, version: "0.9.0",
    updateCheck: { available: true, enabled: false } });
  const setting = await client.evaluate(`(function () {
    var input = document.getElementById("settingsUpdateCheck");
    return {
      shown: !document.getElementById("settingsUpdates").hidden,
      checked: input.checked,
      name: input.closest("label").textContent.trim(),
      note: document.getElementById(input.getAttribute("aria-describedby")).textContent
    };
  }())`);
  check(setting.shown && !setting.checked, "the setting is shown and off by default");
  check(setting.name === "Check for a new version once a day" &&
    setting.note === "LeanMark asks GitHub (api.github.com) for the number of its latest release. " +
      "GitHub sees your IP address. Off unless you turn it on.",
    "the setting is one tick box with a note on what it sends");
  await deliver({ type: "update", version: "0.10.0" });
  check(!(await visible("updateBar")), "no notice while the check is off");
  await clearPosted();
  await clickSelector(client, "#settingsUpdateCheck");
  await clickSelector(client, "#settingsUpdateCheck");
  check(JSON.stringify(await updateMessages()) ===
    JSON.stringify(["update-check|on", "update-check|off"]),
    "turning the check on and off posts the choice");
  await press(client, "Escape");

  // A newer version: one quiet line whose button asks the host for the
  // release page by version.
  await deliver({ type: "host", copySource: true, tabs: true, version: "0.9.0",
    updateCheck: { available: true, enabled: true } });
  await client.evaluate('document.getElementById("findInput").focus(); true');
  await clearPosted();
  await deliver({ type: "update", version: "0.10.0", url: "https://evil.invalid/" });
  const notice = await client.evaluate(`(function () {
    var chrome = document.querySelector(".chrome").getBoundingClientRect();
    return {
      shown: !document.getElementById("updateBar").hidden,
      text: document.getElementById("updateText").textContent,
      button: !document.getElementById("updateOpen").hidden,
      command: !document.getElementById("updateCommand").hidden,
      focus: document.activeElement.id,
      chrome: Math.ceil(chrome.height),
      height: document.documentElement.style.getPropertyValue("--chrome-height")
    };
  }())`);
  check(notice.shown && notice.text === "Version 0.10.0 is available." && notice.button &&
    !notice.command, "a newer version shows a line with the release page button");
  check(notice.focus === "findInput", "the line takes no focus");
  check(notice.height === notice.chrome + "px",
    "the header height the panels sit below includes the line (" + notice.height + ")");
  await waitFor(client,
    'document.getElementById("liveStatus").textContent === "Version 0.10.0 is available."',
    "the line to be announced politely");
  await openSettings();
  const placed = await client.evaluate(`(function () {
    return Math.round(document.getElementById("settingsPanel").getBoundingClientRect().top) ===
      Math.round(document.querySelector(".chrome").getBoundingClientRect().bottom);
  }())`);
  check(placed, "the settings panel opens below the line, not over it");
  await press(client, "Escape");
  await clickSelector(client, "#updateOpen");
  check(JSON.stringify(await updateMessages()) === JSON.stringify(["open-release|0.10.0"]),
    "the button names a version, never an address");
  await clearPosted();
  await clickSelector(client, "#updateDismiss");
  check(JSON.stringify(await updateMessages()) === JSON.stringify(["dismiss-update|0.10.0"]) &&
    !(await visible("updateBar")), "dismissing hides the line and tells the host");
  check(await client.evaluate(
    'document.documentElement.style.getPropertyValue("--chrome-height") === ""'),
    "the header height goes back to the stylesheet's");
  for (const version of ["0.10", "v0.10.0", "0.10.0-beta", "1.2.3.4", "<b>1</b>.0.0"]) {
    await deliver({ type: "update", version });
  }
  check(!(await visible("updateBar")), "a version that is not X.Y.Z shows nothing");

  // Turning the check off hides the line; a late answer shows nothing, and
  // turning it on again brings nothing back.
  await deliver({ type: "update", version: "0.10.0" });
  check(await visible("updateBar"), "the line shows again for the next answer");
  await openSettings();
  await clearPosted();
  await clickSelector(client, "#settingsUpdateCheck");
  check(JSON.stringify(await updateMessages()) === JSON.stringify(["update-check|off"]) &&
    !(await visible("updateBar")), "turning the check off hides the line");
  await deliver({ type: "update", version: "0.10.1" });
  check(!(await visible("updateBar")), "an answer after the check was turned off shows nothing");
  await clickSelector(client, "#settingsUpdateCheck");
  check(!(await visible("updateBar")), "turning it on again does not bring back an old answer");
  // Another window of the same host changed the choice, or dismissed the line.
  await deliver({ type: "update", version: "0.10.1" });
  await deliver({ type: "updateCheck", available: true, enabled: false });
  check(!(await visible("updateBar")) &&
    !(await client.evaluate('document.getElementById("settingsUpdateCheck").checked')),
    "a host's updateCheck message sets the box and hides the line");
  await deliver({ type: "updateCheck", available: true, enabled: true });
  await deliver({ type: "update", version: "0.10.1" });
  await deliver({ type: "update", version: "" });
  check(!(await visible("updateBar")), "an update message without a version takes the line away");
  await press(client, "Escape");

  // A package manager install: its upgrade command instead of the button,
  // in the interface language.
  await deliver({ type: "host", copySource: true, tabs: true, version: "0.9.0",
    language: "ja", systemLanguage: "en-US", updateCheck: { available: true, enabled: true } });
  await deliver({ type: "update", version: "0.10.0", command: "winget upgrade abooodbah.LeanMark" });
  const command = await client.evaluate(`(function () {
    return {
      button: !document.getElementById("updateOpen").hidden,
      command: document.getElementById("updateCommandText").textContent,
      label: document.querySelector('#updateCommand [data-i18n="update.commandLabel"]').textContent,
      note: document.getElementById("updateCommandNote").textContent,
      noteShown: !!document.getElementById("updateCommandNote").getClientRects().length,
      text: document.getElementById("updateText").textContent,
      bar: document.getElementById("updateBar").getAttribute("aria-label"),
      dismiss: document.getElementById("updateDismiss").getAttribute("aria-label")
    };
  }())`);
  check(!command.button && command.command === "winget upgrade abooodbah.LeanMark",
    "a package manager install shows its command instead of the button");
  check(command.text === "バージョン 0.10.0 が公開されています。" &&
    command.label === "更新するには、次を実行します:" && command.bar === "新しいバージョン" &&
    command.dismiss === "閉じる", "the line is in Japanese " + JSON.stringify(command));
  check(command.noteShown &&
    command.note === "パッケージ マネージャーにはまだ新しいバージョンがない場合があります。",
    "the command says the package manager can lag behind GitHub");
  await openSettings();
  await clickSelector(client, '#settingsPanel input[name="settings-language"][value="zh-CN"]');
  check(await text("updateText") === "版本 0.10.0 已发布。" &&
    await text("settingsVersion") === "LeanMark 0.9.0" &&
    await client.evaluate(
      'document.querySelector("#settingsUpdates legend").textContent === "更新"'),
    "the line, the setting, and the version line follow the language");
  await clickSelector(client, '#settingsPanel input[name="settings-language"][value="en"]');
  await press(client, "Escape");

  // The line is readable in every theme.
  const themes = ["light", "dark", "dim", "dusk", "system"];
  for (const theme of themes) {
    await client.evaluate("window.LeanMarkTest.applyTheme(" + JSON.stringify(theme) + "); true");
    await delay(250);
    const look = await client.evaluate(`(function () {
      var bar = getComputedStyle(document.getElementById("updateBar"));
      return {
        background: bar.backgroundColor,
        text: getComputedStyle(document.getElementById("updateText")).color,
        command: getComputedStyle(document.getElementById("updateCommandText")).color,
        version: getComputedStyle(document.getElementById("settingsVersion")).color,
        panel: getComputedStyle(document.getElementById("settingsPanel")).backgroundColor
      };
    }())`);
    check(contrast(look.text, look.background) >= 4.5 &&
      contrast(look.command, look.background) >= 4.5 &&
      contrast(look.version, look.panel) >= 4.5,
      "the update line and the version line pass WCAG AA in the " + theme + " theme (" +
      contrast(look.text, look.background).toFixed(2) + ", " +
      contrast(look.version, look.panel).toFixed(2) + ")");
  }
  await deliver({ type: "update", version: "0.10.2" });
  for (const theme of themes) {
    await client.evaluate("window.LeanMarkTest.applyTheme(" + JSON.stringify(theme) + "); true");
    await delay(250);
    const look = await client.evaluate(`(function () {
      return {
        background: getComputedStyle(document.getElementById("updateBar")).backgroundColor,
        button: getComputedStyle(document.getElementById("updateOpen")).color
      };
    }())`);
    check(contrast(look.button, look.background) >= 4.5,
      "the release page button passes WCAG AA in the " + theme + " theme (" +
      contrast(look.button, look.background).toFixed(2) + ")");
  }
}

async function run() {
  const assetsArgument = argument("--assets");
  if (!assetsArgument) {
    fail("--assets <staged reader assets directory> is required.");
  }
  const assets = resolve(assetsArgument);
  await fs.access(join(assets, "reader.html"));
  await fs.access(join(assets, "vendor", "mermaid.min.js"));
  await fs.access(join(assets, "vendor", "katex", "katex.min.js"));
  await fs.access(join(assets, "vendor", "highlight", "highlight.min.js"));
  const captureDirectory = argument("--capture-dir");

  const { server, origin } = await startAssetServer(assets);
  const profile = await fs.mkdtemp(join(tmpdir(), "leanmark-reader-smoke-"));
  const browser = spawn(await findBrowser(), [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "--window-size=1200,900",
    // Chromium refuses to start its sandbox as root, as in some CI containers.
    ...(process.getuid && process.getuid() === 0 ? ["--no-sandbox"] : []),
    "about:blank",
  ], { stdio: "ignore" });

  let client = null;
  try {
    const portFile = join(profile, "DevToolsActivePort");
    const deadline = Date.now() + 20000;
    let port = "";
    while (!port && Date.now() < deadline) {
      try {
        port = (await fs.readFile(portFile, "utf8")).split("\n")[0].trim();
      } catch {
        await delay(75);
      }
    }
    if (!port) {
      fail("The headless browser did not expose DevTools.");
    }
    const targets = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    const page = targets.find((target) => target.type === "page");
    client = await CdpClient.connect(page.webSocketDebuggerUrl);

    const consoleErrors = [];
    client.on("Runtime.exceptionThrown", (event) =>
      consoleErrors.push(JSON.stringify(event.exceptionDetails)));
    client.on("Fetch.requestPaused", async (event) => {
      const name = new URL(event.request.url).pathname.slice(1);
      const body = IMAGES[name];
      await client.send(body ? "Fetch.fulfillRequest" : "Fetch.failRequest",
        body
          ? {
            requestId: event.requestId,
            responseCode: 200,
            responseHeaders: [{ name: "Content-Type", value: "image/svg+xml" }],
            body: Buffer.from(body).toString("base64"),
          }
          : { requestId: event.requestId, errorReason: "Failed" });
    });
    await client.send("Runtime.enable");
    await client.send("Page.enable");
    await client.send("Fetch.enable", {
      patterns: [{ urlPattern: "https://d1.doc.leanmark.invalid/*" }],
    });
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: 1200, height: 900, deviceScaleFactor: 1, mobile: false,
    });
    if (process.argv.includes("--reduced-motion")) {
      await client.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }],
      });
    }
    await client.send("Page.addScriptToEvaluateOnNewDocument", { source: HOST_STUB });

    // An engine in which text does not inherit the find colours: the page adds
    // a rule for each element of the article.
    const each = await client.send("Page.addScriptToEvaluateOnNewDocument", { source: `
      window.__style = window.getComputedStyle;
      window.getComputedStyle = function (node, pseudo) {
        return pseudo && node.tagName === "SPAN"
          ? { backgroundColor: "rgba(0, 0, 0, 0)" }
          : window.__style(node, pseudo);
      };` });
    await client.send("Page.navigate", { url: origin + "/reader.html" });
    await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
      "the reader to report ready without inherited find colours");
    const eachRules = await client.evaluate(`document.adoptedStyleSheets.flatMap(function (sheet) {
      return Array.from(sheet.cssRules);
    }).map(function (rule) {
      return rule.selectorText + " " + rule.style.background + " " + rule.style.color;
    })`);
    check(JSON.stringify(eachRules) === JSON.stringify([
      ".article ::highlight(leanmark-find) var(--find) var(--find-text)",
      ".article ::highlight(leanmark-find-current) var(--find-current) var(--find-text)",
    ]), "an engine that does not inherit the find colours gets a rule for each element " +
      JSON.stringify(eachRules));
    await client.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: each.identifier });

    await client.send("Page.navigate", { url: origin + "/reader.html" });
    await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0 && !window.__style',
      "the reader to report ready");

    const deliver = (data) => client.evaluate(
      "window.__deliver(" + JSON.stringify(data) + "); true");
    const posted = () => client.evaluate("window.__posted.slice()");
    const clearPosted = () => client.evaluate("window.__posted.length = 0; true");

    await deliver({ type: "host", copySource: true, tabs: true });
    await deliver({
      type: "document",
      tabId: 1,
      theme: "dark",
      fileName: "viewer.md",
      path: "/fixtures/viewer.md",
      documentBaseUrl: "https://d1.doc.leanmark.invalid/",
      sourceBytes: 1014,
      hasMermaid: true,
      html: DOCUMENT_HTML,
    });
    await waitFor(client,
      'document.documentElement.dataset.renderState === "ready" && ' +
      '!!document.querySelector("#article figure.diagram svg") && ' +
      'document.querySelectorAll("#article .figure-frame-image[data-expandable]").length === 2',
      "the diagram and images to finish");

    // Expand buttons: one per rendered diagram and per standalone image
    // large enough to inspect. Inline and tiny images get none.
    const layout = await client.evaluate(`(function () {
      var article = document.getElementById("article");
      var button = article.querySelector(".figure-frame-diagram .expand-figure");
      var figure = article.querySelector("figure.diagram");
      var b = button.getBoundingClientRect();
      var f = figure.getBoundingClientRect();
      return {
        diagramWorkspaces: document.querySelectorAll(".diagram-workspace").length,
        diagramFrames: article.querySelectorAll(".figure-frame-diagram[data-expandable]").length,
        imageFrames: article.querySelectorAll(".figure-frame-image").length,
        expandableImages: article.querySelectorAll(".figure-frame-image[data-expandable]").length,
        visibleButtons: Array.from(article.querySelectorAll(".expand-figure")).filter(function (node) {
          return getComputedStyle(node).display !== "none";
        }).length,
        badgeFramed: !!article.querySelector('img[alt="badge"]').closest(".figure-frame"),
        linkedFrameWrapsLink: !!article.querySelector(".figure-frame-image > a > img"),
        opacity: Number(getComputedStyle(button).opacity),
        rightGap: f.right - b.right,
        bottomGap: f.bottom - b.bottom,
        buttonText: button.textContent,
        copyButtons: article.querySelectorAll(".copy-section").length,
        outline: document.querySelectorAll("#outlineList a").length
      };
    }())`);
    check(layout.diagramFrames === 1, "a rendered diagram gets an expand button");
    check(layout.diagramWorkspaces === 0,
      "the area Mermaid draws in is gone once the diagrams are in the page");
    // Five boxes in one row: if Mermaid measured its labels mid-transition,
    // this comes out roughly square instead of several times wider than tall.
    const shape = await client.evaluate(
      'document.querySelector("#article figure.diagram svg").viewBox.baseVal.width / ' +
      'document.querySelector("#article figure.diagram svg").viewBox.baseVal.height');
    check(shape > 2.5, "Mermaid lays out the left-to-right flowchart correctly (" +
      shape.toFixed(2) + ":1)");
    check(layout.imageFrames === 3 && layout.expandableImages === 2,
      "standalone images get a frame, and only large ones an expand button");
    check(layout.visibleButtons === 3, "exactly three expand buttons are shown");
    check(!layout.badgeFramed, "an inline image keeps its place in the line");
    check(layout.linkedFrameWrapsLink, "a linked image is framed together with its link");
    check(layout.opacity > 0.3 && layout.opacity < 0.8,
      "the expand button is semi-transparent at rest");
    check(layout.rightGap >= 0 && layout.rightGap < 16 &&
      layout.bottomGap >= 0 && layout.bottomGap < 16,
      "the expand button sits in the figure's bottom-right corner");
    check(layout.buttonText === "", "the expand button adds no text to search or copy");
    check(layout.copyButtons === 4 && layout.outline === 3,
      "headings still get copy buttons and an outline");

    // Page zoom shortcuts go to the host, which owns the zoom level.
    await clearPosted();
    await press(client, "=", { ctrl: true });
    await press(client, "+", { ctrl: true });
    await press(client, "-", { ctrl: true });
    await press(client, "0", { ctrl: true });
    check(JSON.stringify(await posted()) ===
      JSON.stringify(["zoom|in", "zoom|in", "zoom|out", "zoom|reset"]),
      "Ctrl+= / Ctrl++ / Ctrl+- / Ctrl+0 ask the host to zoom the page");
    await deliver({ type: "zoom", percent: 125 });
    check(await client.evaluate(
      '!document.getElementById("zoomIndicator").hidden && ' +
      'document.getElementById("zoomIndicator").textContent === "Zoom 125%"'),
      "the host's new zoom level is shown briefly");
    await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
      "the zoom indicator to fade", 5);

    // Expanding a diagram moves its SVG into the viewer at a fitted size.
    await clickSelector(client, ".figure-frame-diagram .expand-figure");
    const opened = await client.evaluate(`(function () {
      var viewer = document.getElementById("figureViewer");
      var svg = document.querySelector("#viewerCanvas > svg");
      return {
        visible: !viewer.hidden,
        moved: !!svg && !document.querySelector("#article figure.diagram svg"),
        placeholder: !!document.querySelector("#article .viewer-placeholder"),
        width: svg ? svg.getBoundingClientRect().width : 0,
        height: svg ? svg.getBoundingClientRect().height : 0,
        stage: document.getElementById("viewerStage").clientWidth,
        stageHeight: document.getElementById("viewerStage").clientHeight,
        focused: document.activeElement === document.getElementById("viewerStage"),
        state: window.LeanMarkTest.viewerState(),
        level: document.getElementById("viewerLevel").textContent,
        title: document.getElementById("viewerTitle").textContent
      };
    }())`);
    check(opened.visible && opened.moved && opened.placeholder,
      "the expand button opens the viewer with the diagram moved, not copied");
    // Fitted means one dimension fills the stage, less its padding, unless
    // the 4x enlargement cap was reached first.
    const fills = Math.abs(opened.width - (opened.stage - 48)) < 2 ||
      Math.abs(opened.height - (opened.stageHeight - 48)) < 2 ||
      Math.abs(opened.state.scale - 4) < 0.001;
    check(opened.state.mode === "fit" && fills,
      "the expanded diagram is scaled to fit the window (" +
      JSON.stringify(opened) + ")");
    check(opened.focused, "the viewer takes keyboard focus");
    check(opened.level === Math.round(opened.state.scale * 100) + "%",
      "the viewer shows its zoom level");
    if (captureDirectory) {
      await fs.mkdir(resolve(captureDirectory), { recursive: true });
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(join(resolve(captureDirectory), "reader-viewer.png"),
        Buffer.from(shot.data, "base64"));
    }

    const fitScale = opened.state.scale;
    await clearPosted();
    await press(client, "1");
    check((await client.evaluate("window.LeanMarkTest.viewerState()")).scale === 1,
      "1 shows the diagram at actual size");
    await press(client, "+");
    check((await client.evaluate("window.LeanMarkTest.viewerState()")).scale === 1.25,
      "+ zooms the diagram one level in");
    await press(client, "=", { ctrl: true });
    check((await client.evaluate("window.LeanMarkTest.viewerState()")).scale === 1.5,
      "Ctrl+= zooms the diagram, not the page, while expanded");
    await press(client, "-");
    await press(client, "-");
    await press(client, "-");
    check((await client.evaluate("window.LeanMarkTest.viewerState()")).scale === 0.75,
      "- zooms the diagram out through the levels");
    await press(client, "0");
    const refit = await client.evaluate("window.LeanMarkTest.viewerState()");
    check(refit.mode === "fit" && Math.abs(refit.scale - fitScale) < 0.001,
      "0 fits the diagram to the window again");
    check((await posted()).every((message) => !message.startsWith("zoom|")),
      "zoom keys inside the viewer never reach the page zoom");

    for (let step = 0; step < 4; step += 1) {
      await press(client, "+");
    }
    const panned = await client.evaluate(`(function () {
      var stage = document.getElementById("viewerStage");
      var before = stage.scrollLeft;
      return before;
    }())`);
    await press(client, "ArrowRight");
    await press(client, "ArrowDown");
    const afterPan = await client.evaluate(`(function () {
      var stage = document.getElementById("viewerStage");
      return [stage.scrollLeft, stage.scrollTop, stage.scrollWidth, stage.clientWidth,
        stage.scrollHeight, stage.clientHeight, window.LeanMarkTest.viewerState().scale,
        document.activeElement && document.activeElement.id,
        (function () {
          var svg = document.querySelector("#viewerCanvas > svg");
          var canvas = document.getElementById("viewerCanvas");
          var rect = svg ? svg.getBoundingClientRect() : null;
          return svg ? {
            style: svg.getAttribute("style"),
            viewBox: svg.getAttribute("viewBox"),
            width: svg.getAttribute("width"),
            rect: [rect.width, rect.height],
            maxWidth: getComputedStyle(svg).maxWidth,
            maxHeight: getComputedStyle(svg).maxHeight,
            computed: ["width", "height", "display", "position", "transform", "zoom",
              "box-sizing", "padding"].map(function (name) {
              return name + "=" + getComputedStyle(svg).getPropertyValue(name);
            }).join("; "),
            canvasComputed: ["width", "height", "display", "flex", "margin"].map(function (name) {
              return name + "=" + getComputedStyle(canvas).getPropertyValue(name);
            }).join("; "),
            sizeRules: (function () {
              var found = [];
              Array.from(document.styleSheets).forEach(function (sheet) {
                var rules;
                try { rules = sheet.cssRules; } catch (_error) { return; }
                (function walk(list) {
                  Array.from(list || []).forEach(function (rule) {
                    if (rule.cssRules && !rule.selectorText) { walk(rule.cssRules); return; }
                    if (!rule.selectorText || !rule.style) { return; }
                    var matches = false;
                    try { matches = svg.matches(rule.selectorText); } catch (_error) { }
                    if (matches && /width|height|zoom|scale|transform/.test(rule.style.cssText)) {
                      found.push(rule.selectorText + " {" + rule.style.cssText + "}");
                    }
                  });
                }(rules));
              });
              return found;
            }()),
            inlineWidthPriority: svg.style.getPropertyPriority("width"),
            attrs: Array.from(svg.attributes).map(function (a) { return a.name; }).join(","),
            outer: (function () {
              var copy = svg.cloneNode(true);
              copy.querySelectorAll("style").forEach(function (node) { node.remove(); });
              return copy.outerHTML.slice(0, 2500);
            }()),
            canvas: [canvas.offsetWidth, canvas.offsetHeight, canvas.offsetLeft]
          } : null;
        }())];
    }())`);
    // Each axis that overflows must have moved; at least one must overflow.
    const overflowsX = afterPan[2] > afterPan[3];
    const overflowsY = afterPan[4] > afterPan[5];
    check((overflowsX || overflowsY) &&
      (!overflowsX || afterPan[0] > panned) && (!overflowsY || afterPan[1] > 0),
      "arrow keys pan a zoomed diagram (before " + panned + ", after " +
      JSON.stringify(afterPan) + ")");

    const pageScroll = await client.evaluate("window.scrollY");
    for (const y of [40, 500]) {
      await client.send("Input.dispatchMouseEvent", {
        type: "mouseWheel", x: 600, y, deltaX: 0, deltaY: 400,
      });
    }
    await delay(300);
    check(await client.evaluate("window.scrollY") === pageScroll,
      "the wheel inside the viewer never scrolls the page behind it");

    await deliver({ type: "zoom-command", action: "out" });
    check((await client.evaluate("window.LeanMarkTest.viewerState()")).mode === "zoom" &&
      (await posted()).length === 0,
      "a native zoom menu command zooms the open viewer");

    await press(client, "Tab");
    await press(client, "Tab");
    check(await client.evaluate(
      'document.getElementById("figureViewer").contains(document.activeElement)'),
      "Tab keeps focus inside the viewer");

    await press(client, "Escape");
    const closed = await client.evaluate(`(function () {
      var svg = document.querySelector("#article figure.diagram > svg");
      return {
        hidden: document.getElementById("figureViewer").hidden,
        restored: !!svg && !document.querySelector(".viewer-placeholder"),
        styleRestored: svg && svg.style.width === "" && svg.style.maxWidth !== "none",
        focus: document.activeElement &&
          document.activeElement.classList.contains("expand-figure")
      };
    }())`);
    check(closed.hidden && closed.restored && closed.styleRestored,
      "Escape closes the viewer and returns the diagram unchanged");
    check(closed.focus, "focus returns to the expand button");

    // Images open the same way; a backdrop click closes the viewer.
    await clickSelector(client, ".figure-frame-image[data-expandable] .expand-figure");
    const image = await client.evaluate(`(function () {
      var img = document.querySelector("#viewerCanvas > img");
      return {
        open: !!img,
        title: document.getElementById("viewerTitle").textContent,
        state: window.LeanMarkTest.viewerState()
      };
    }())`);
    check(image.open && image.title === "Wide figure",
      "a standalone image opens in the viewer under its alt text");
    check(image.state.mode === "fit" && image.state.scale > 1,
      "an SVG image is enlarged to fit like a diagram (" +
      JSON.stringify(image.state) + ")");
    for (const type of ["mousePressed", "mouseReleased"]) {
      await client.send("Input.dispatchMouseEvent", {
        type, x: 20, y: 880, button: "left", clickCount: 1,
      });
    }
    check(await client.evaluate('document.getElementById("figureViewer").hidden && ' +
      '!!document.querySelector("#article .figure-frame-image img")'),
      "clicking the backdrop closes the viewer and restores the image");

    // Clicking the linked image's button opens the viewer, not the link.
    await clearPosted();
    await clickSelector(client, ".figure-frame-image:nth-of-type(1)");
    await client.evaluate(
      'document.querySelectorAll("#article .figure-frame-image[data-expandable] .expand-figure")[1].click(); true');
    check(await client.evaluate('!document.getElementById("figureViewer").hidden') &&
      (await posted()).every((message) => !message.startsWith("open-link")),
      "the expand button on a linked image does not follow the link");

    // A live reload or theme change closes the viewer first.
    await deliver({ type: "theme", value: "light" });
    await waitFor(client,
      'document.documentElement.dataset.renderState === "ready" && ' +
      'document.getElementById("figureViewer").hidden && ' +
      '!document.querySelector(".viewer-placeholder")',
      "a theme change to close the viewer and redraw");

    // Find runs after a pause in typing, or at once on Enter.
    await client.evaluate(
      'var input = document.getElementById("findInput"); input.focus(); ' +
      'input.value = "needle"; input.dispatchEvent(new Event("input")); true');
    await press(client, "Enter");
    check(await client.evaluate('document.getElementById("findCount").textContent') === "1/3",
      "Enter runs a pending search immediately");
    await press(client, "Escape");

    // Math: KaTeX loads only for a document that has math, as MD4C marks it
    // with <x-equation>. Every document so far had none.
    check(await client.evaluate(
      '!window.katex && !document.querySelector(\'script[src*="katex"], link[href*="katex"]\')'),
      "a document without math does not load KaTeX");
    await deliver({
      type: "document",
      tabId: 1,
      theme: "dark",
      fileName: "math.md",
      path: "/fixtures/math.md",
      documentBaseUrl: "https://d1.doc.leanmark.invalid/",
      sourceBytes: 200,
      hasMermaid: false,
      html: '<h1>Math</h1>' +
        '<p>Inline <x-equation>\\frac{a}{b} + \\text{mathword}</x-equation> here.</p>' +
        '<p><x-equation type="display">\\sum_{i=1}^{n} x_i^2</x-equation></p>' +
        '<p>Broken <x-equation>\\frac{1}{</x-equation> stays readable.</p>' +
        '<p>From $5 to $10.</p>',
    });
    await waitFor(client, 'document.documentElement.dataset.mathState === "ready"',
      "the formulas to render");
    const math = await client.evaluate(`(function () {
      var article = document.getElementById("article");
      var error = article.querySelector(".katex-error");
      return {
        rendered: article.querySelectorAll("x-equation > .katex, x-equation > .katex-display").length,
        display: article.querySelectorAll("x-equation .katex-display").length,
        fraction: !!article.querySelector("x-equation .mfrac"),
        mathml: article.querySelectorAll("x-equation .katex-mathml math").length,
        error: error ? error.textContent : null,
        errorColor: error ? getComputedStyle(error).color : null,
        danger: (function () {
          var probe = document.createElement("span");
          probe.style.color = "var(--danger-500)";
          article.appendChild(probe);
          var color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        })(),
        money: Array.from(article.querySelectorAll("p")).some(function (p) {
          return p.textContent === "From $5 to $10.";
        })
      };
    })()`);
    check(math.rendered === 2 && math.display === 1 && math.fraction && math.mathml === 2,
      "inline and display formulas render with KaTeX and keep MathML for screen readers " +
      JSON.stringify(math));
    check(math.error === "\\frac{1}{" && math.errorColor === math.danger,
      "a formula KaTeX cannot read keeps its source in the theme's danger colour " +
      JSON.stringify(math));
    check(math.money, "text outside the formulas is unchanged " + JSON.stringify(math));
    check(await client.evaluate(
      'Array.from(document.fonts).some(function (f) { return f.family.indexOf("KaTeX") >= 0; })'),
      "KaTeX fonts come from the staged assets");
    // MathML repeats each formula for screen readers; Find counts the visible copy only.
    await client.evaluate(
      'var input = document.getElementById("findInput"); input.focus(); ' +
      'input.value = "mathword"; input.dispatchEvent(new Event("input")); true');
    await press(client, "Enter");
    check(await client.evaluate('document.getElementById("findCount").textContent') === "1/1",
      "Find matches a word inside a formula once");
    await press(client, "Escape");

    // Themes. The theme button cycles through every theme, and each choice
    // goes to the host, which saves it.
    await deliver({
      type: "document", tabId: 1, theme: "system", fileName: "themes.md",
      path: "/fixtures/themes.md", documentBaseUrl: "", sourceBytes: 900,
      hasMermaid: true, html: THEME_DOCUMENT_HTML,
    });
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready" && ' +
      '!!document.querySelector("#article figure.diagram svg")', "the theme document");
    await clearPosted();
    const labels = [];
    for (let step = 0; step < 5; step += 1) {
      await clickSelector(client, "#themeButton");
      labels.push(await client.evaluate('document.getElementById("themeButton").textContent'));
    }
    check(JSON.stringify(labels) === JSON.stringify(["Light", "Dark", "Dim", "Dusk", "System"]),
      "the theme button cycles System, Light, Dark, Dim, Dusk (" + labels.join(", ") + ")");
    check(JSON.stringify(await posted()) === JSON.stringify(
      ["theme|light", "theme|dark", "theme|dim", "theme|dusk", "theme|system"]),
      "each theme choice is sent to the host to be saved");

    const applyTheme = async (name) => {
      await deliver({ type: "theme", value: name });
      await waitFor(client, 'document.documentElement.dataset.renderState === "ready" && ' +
        '!!document.querySelector("#article figure.diagram svg")', "the " + name + " theme");
      return client.evaluate(READ_THEME);
    };
    const readings = {};
    for (const name of ["light", "dark", "dim", "dusk"]) {
      readings[name] = await applyTheme(name);
      if (captureDirectory) {
        await fs.mkdir(resolve(captureDirectory), { recursive: true });
        const metrics = await client.send("Page.getLayoutMetrics");
        const size = metrics.cssContentSize || metrics.contentSize;
        const shot = await client.send("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 },
        });
        await fs.writeFile(join(resolve(captureDirectory), "theme-" + name + ".png"),
          Buffer.from(shot.data, "base64"));
      }
    }

    // Contrast of each part of the page, printed for every theme.
    const ratios = {};
    for (const [name, r] of Object.entries(readings)) {
      ratios[name] = {
        body: contrast(r.body, r.canvas),
        headings: contrast(r.heading, r.canvas),
        links: contrast(r.link, r.canvas),
        inlineCode: contrast(r.inlineCode, r.inlineCodeBackground),
        codeBlock: contrast(r.codeBlock, r.codeBlockBackground),
        tableText: contrast(r.cell, r.canvas),
        tableHeader: contrast(r.headerCell, r.headerCellBackground),
        tableBorder: contrast(r.cellBorder, r.canvas),
        blockquote: contrast(r.quote, r.canvas),
        quoteRule: contrast(r.quoteRule, r.canvas),
        blockedImage: contrast(r.blockedImage, r.blockedImageBackground),
        selection: contrast(r.tokens["--text-primary"], r.tokens["--selection"]),
        find: contrast(r.tokens["--find-text"], r.tokens["--find"]),
        findCurrent: contrast(r.tokens["--find-text"], r.tokens["--find-current"]),
        diagramLabel: r.diagramLabel && r.diagramFill && r.diagramFill !== "none"
          ? contrast(r.diagramLabel, r.diagramFill) : NaN,
        diagramLine: r.diagramLine && r.diagramLine !== "none"
          ? contrast(r.diagramLine, r.canvas) : NaN,
      };
    }
    console.log("Contrast ratios (WCAG 2):");
    for (const part of Object.keys(ratios.dim)) {
      console.log("  " + part.padEnd(13) + Object.keys(ratios).map((name) =>
        (name + " " + ratios[name][part].toFixed(2)).padEnd(13)).join(""));
    }

    // The note shown in place of an image that cannot load follows the theme:
    // it sits on the theme's muted surface in its secondary text colour, so a
    // dark theme does not show a bright light box, and it stays readable.
    for (const [name, r] of Object.entries(readings)) {
      check(parseColor(r.blockedImageBackground).join() ===
          parseColor(r.tokens["--surface-muted"]).join() &&
        parseColor(r.blockedImage).join() === parseColor(r.tokens["--text-secondary"]).join() &&
        ratios[name].blockedImage >= 4.5,
        "the image-unavailable note in " + name + " uses the theme's surface and text (" +
        r.blockedImageBackground + " / " + r.blockedImage + ", " +
        ratios[name].blockedImage.toFixed(2) + ":1)");
    }

    check(readings.dark.tokens["--canvas"] === "#0e0d0b" &&
      readings.dark.tokens["--text-primary"] === "#faf9f7" &&
      readings.light.tokens["--canvas"] === "#faf9f7" &&
      readings.light.tokens["--text-primary"] === "#1a1917",
      "the existing light and dark themes keep their colours");
    check(["light", "dark"].every((name) =>
      parseColor(readings[name].quoteRule).join() === parseColor("#d5cfc3").join() &&
      readings[name].tokens["--find-text"] === "#0e0d0b"),
      "light and dark keep their quote rule and find text colours");
    check(Object.keys(readings).every((name) =>
      readings[name].highlightColors.join() === "var(--find-text),var(--find-text)"),
      "find highlights take their text colour from the theme");
    check(Object.values(readings).every((reading) =>
      reading.highlightShown.split("/").length === 1 &&
      reading.highlightShown.split(") ").map(parseColor).join() ===
        [reading.tokens["--find"], reading.tokens["--find-current"]].map(parseColor).join()),
      "every element of the document shows the find colours of the theme " +
        JSON.stringify(readings.light.highlightShown));
    check(Object.values(readings).every((reading) => reading.addedSheets === 0),
      "an engine that inherits the find colours gets no rule for each element");
    check(["dim", "dusk"].every((name) =>
      parseColor(readings[name].wordmark).join() ===
        parseColor(readings[name].tokens["--text-primary"]).join()),
      "the toolbar mark follows the soft themes (" +
      readings.dim.wordmark + ", " + readings.dusk.wordmark + ")");
    for (const name of ["dim", "dusk"]) {
      const r = readings[name];
      const label = name.charAt(0).toUpperCase() + name.slice(1);
      check(r.attribute === name && r.button === label,
        "the " + name + " theme is selectable and named " + label);
      check(r.colorScheme === "dark",
        "the " + name + " theme gives dark scrollbars and controls");
      const wrong = Object.entries(SOFT_THEME_TOKENS[name])
        .filter(([token, value]) => r.tokens[token] !== value)
        .map(([token, value]) => token + " is " + r.tokens[token] + ", expected " + value);
      check(wrong.length === 0, "the " + name + " theme applies its token values" +
        (wrong.length ? ": " + wrong.join("; ") : ""));
      const expected = SOFT_THEME_TOKENS[name];
      const same = (a, b) => parseColor(a).join() === parseColor(b).join();
      check(same(r.canvas, expected["--canvas"]) && same(r.body, expected["--text-primary"]) &&
        same(r.link, expected["--link"]) && same(r.codeBlockBackground, expected["--code-canvas"]) &&
        same(r.cellBorder, expected["--border"]) && same(r.quote, expected["--text-secondary"]) &&
        same(r.quoteRule, expected["--quote-rule"]),
        "the " + name + " tokens reach the page, code, tables, and quotes");
      const text = ["body", "headings", "links", "inlineCode", "codeBlock", "tableText",
        "tableHeader", "blockquote", "selection", "find", "findCurrent", "diagramLabel"];
      const low = text.filter((part) => !(ratios[name][part] >= 4.5));
      check(low.length === 0, "every kind of text in " + name + " meets WCAG AA 4.5:1" +
        (low.length ? "; below: " + low.map((part) => part + " " +
          ratios[name][part].toFixed(2)).join(", ") : ""));
      check(ratios[name].body <= ratios.dark.body * 0.65,
        "the " + name + " body text is clearly softer than dark (" +
        ratios[name].body.toFixed(2) + " against " + ratios.dark.body.toFixed(2) + ")");
      check(same(r.diagramFill, r.tokens["--surface-muted"]) &&
        same(r.diagramLabel, r.tokens["--text-primary"]),
        "Mermaid diagrams in " + name + " are drawn with its tokens");
    }

    // Leaving a soft theme gives the built-in Mermaid look back unchanged.
    const darkAgain = await applyTheme("dark");
    check(darkAgain.diagramFill === readings.dark.diagramFill &&
      darkAgain.diagramLabel === readings.dark.diagramLabel,
      "diagrams look the same in dark after a soft theme was shown");

    // A chosen theme wins over the system setting, in both directions.
    const mediaFeatures = (scheme) => [{ name: "prefers-color-scheme", value: scheme }]
      .concat(process.argv.includes("--reduced-motion")
        ? [{ name: "prefers-reduced-motion", value: "reduce" }] : []);
    await client.send("Emulation.setEmulatedMedia", { features: mediaFeatures("dark") });
    const dimOnDark = await applyTheme("dim");
    const duskOnDark = await applyTheme("dusk");
    check(dimOnDark.tokens["--canvas"] === "#1e2023" &&
      duskOnDark.tokens["--text-primary"] === "#d4c8b4" &&
      parseColor(dimOnDark.wordmark).join() === parseColor("#c8ccd2").join() &&
      parseColor(duskOnDark.wordmark).join() === parseColor("#d4c8b4").join(),
      "the soft themes keep their colours when the system is dark");
    check((await applyTheme("system")).tokens["--canvas"] === "#0e0d0b",
      "the system theme still follows a dark system");
    await client.send("Emulation.setEmulatedMedia", { features: mediaFeatures("light") });
    check((await applyTheme("dim")).tokens["--canvas"] === "#1e2023",
      "the soft themes keep their colours when the system is light");

    // A theme change redraws the diagrams only when their colours change.
    // On a light system, System and Light draw them the same way.
    await client.send("Emulation.setEmulatedMedia", { features: mediaFeatures("light") });
    await applyTheme("system");
    await client.evaluate(`(function () {
      var mermaid = window.mermaid;
      var render = mermaid.render;
      window.__diagramRenders = 0;
      mermaid.render = function () {
        window.__diagramRenders += 1;
        return render.apply(mermaid, arguments);
      };
      return true;
    }())`);
    const rendersAfter = async (name) => {
      await applyTheme(name);
      await delay(300);
      await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
        "the " + name + " theme to settle");
      return client.evaluate("window.__diagramRenders");
    };
    const redraws = [];
    for (const name of ["light", "dark", "dark", "dim", "dim", "system"]) {
      redraws.push(await rendersAfter(name));
    }
    check(JSON.stringify(redraws) === JSON.stringify([0, 1, 1, 2, 2, 3]) &&
      await client.evaluate('!!document.querySelector("#article figure.diagram svg")'),
      "a theme change redraws the diagram only when its colours change " +
      "(renders after Light, Dark, Dark, Dim, Dim, System: " + JSON.stringify(redraws) + ")");

    // An unknown theme from a host or an old setting falls back to System.
    const unknown = await applyTheme("neon");
    check(unknown.attribute === null && unknown.button === "System" &&
      unknown.tokens["--canvas"] === "#faf9f7",
      "an unknown theme falls back to the system theme");
    await client.send("Emulation.setEmulatedMedia", {
      features: process.argv.includes("--reduced-motion")
        ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [],
    });

    // Text width, the settings panel, the theme dot, and zoom that leaves the
    // toolbar alone (issue #6 follow-up). The column widths are the contract:
    // Narrow is the 0.5.0 column, Wide is 960 px, Full is the window less the
    // page padding.
    const NARROW_PX = 720;
    const WIDE_PX = 960;
    const PAGE_PADDING_PX = 32;
    const setViewport = (width, height = 900) =>
      client.send("Emulation.setDeviceMetricsOverride", {
        width, height, deviceScaleFactor: 1, mobile: false,
      });
    const showWidthDocument = async (host = {}) => {
      await deliver(Object.assign({ type: "host", copySource: true, tabs: true }, host));
      await deliver({
        type: "document", tabId: 1, theme: "light", fileName: "themes.md",
        path: "/fixtures/themes.md", documentBaseUrl: "", sourceBytes: 900,
        hasMermaid: true, html: THEME_DOCUMENT_HTML,
      });
      await waitFor(client, 'document.documentElement.dataset.renderState === "ready" && ' +
        '!!document.querySelector("#article figure.diagram svg")', "the width document");
    };
    const COLUMN = `(function () {
      var main = document.getElementById("mainContent").getBoundingClientRect();
      var pane = document.getElementById("readerPane");
      var style = getComputedStyle(pane);
      var zoom = Number(document.documentElement.dataset.zoom || "100") / 100;
      var outline = document.getElementById("outline");
      var sideColumns = getComputedStyle(outline).display === "none" ? 0
        : 2 * (220 + parseFloat(style.columnGap));
      return {
        width: main.width,
        full: (pane.clientWidth / zoom - parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight) - sideColumns) * zoom,
        padding: parseFloat(style.paddingLeft),
        attribute: document.documentElement.dataset.width,
        scroll: document.documentElement.scrollWidth - window.innerWidth
      };
    }())`;

    await setViewport(1800);
    await showWidthDocument({ zoom: 100, width: "narrow" });
    let column = await client.evaluate(COLUMN);
    check(Math.round(column.width) === NARROW_PX && column.attribute === "narrow",
      "Narrow is the 0.5.0 column of " + NARROW_PX + " px (" + column.width + ")");
    check(column.padding === PAGE_PADDING_PX,
      "the page keeps its " + PAGE_PADDING_PX + " px side padding");
    await clearPosted();
    await press(client, "L", { ctrl: true });
    column = await client.evaluate(COLUMN);
    check(Math.round(column.width) === WIDE_PX && column.attribute === "wide",
      "Ctrl+Shift+L widens the column to Wide, " + WIDE_PX + " px (" + column.width + ")");
    await press(client, "L", { ctrl: true });
    column = await client.evaluate(COLUMN);
    check(column.attribute === "full" && Math.abs(column.width - column.full) < 1,
      "Ctrl+Shift+L again gives Full, the window less its padding (" +
      column.width + " of " + column.full + ")");
    await press(client, "L", { ctrl: true });
    column = await client.evaluate(COLUMN);
    check(Math.round(column.width) === NARROW_PX && column.attribute === "narrow",
      "a third Ctrl+Shift+L returns to Narrow");
    check(JSON.stringify(await posted()) ===
      JSON.stringify(["width|wide", "width|full", "width|narrow"]),
      "each width choice is sent to the host to be saved");
    await clearPosted();
    await deliver({ type: "width", value: "wide" });
    check(Math.round((await client.evaluate(COLUMN)).width) === WIDE_PX &&
      (await posted()).length === 0,
      "a width from the host is applied without being sent back");
    await showWidthDocument({ width: "huge" });
    check((await client.evaluate(COLUMN)).attribute === "narrow",
      "an unknown saved width falls back to Narrow");
    await showWidthDocument({ width: "full" });
    check((await client.evaluate(COLUMN)).attribute === "full",
      "the saved width arrives with the host's first message");
    await setViewport(1000);
    column = await client.evaluate(COLUMN);
    check(Math.abs(column.width - column.full) < 1 && column.scroll <= 0,
      "Full fills a narrower window too, with no sideways scroll");

    // A document with no outline gets the same column as any other, in every
    // layout. In 0.7.0 the wide layout kept its outline columns when there was
    // no outline, so the text went into the 220 px outline column.
    const SHORT_COLUMN = `(function () {
      var pane = document.getElementById("readerPane");
      var style = getComputedStyle(pane);
      var main = document.getElementById("mainContent").getBoundingClientRect();
      var box = pane.getBoundingClientRect();
      var left = box.left + pane.clientLeft + parseFloat(style.paddingLeft);
      var space = pane.clientWidth - parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      return {
        width: main.width,
        space: space,
        leftGap: main.left - left,
        rightGap: left + space - main.right,
        rows: style.gridTemplateRows.split(" ").length,
        outline: getComputedStyle(document.getElementById("outline")).display,
        layout: document.documentElement.dataset.layout || "",
        scroll: document.documentElement.scrollWidth - window.innerWidth
      };
    }())`;
    const COLUMN_FOR = { narrow: NARROW_PX, wide: WIDE_PX, full: Infinity };
    const showShortStatus = async (width) => {
      await deliver({ type: "host", copySource: true, tabs: true, zoom: 100, width });
      await deliver({
        type: "document", tabId: 1, theme: "dusk", fileName: "status.md",
        path: "/fixtures/status.md", documentBaseUrl: "", sourceBytes: 2144,
        hasMermaid: true, html: SHORT_STATUS_HTML,
      });
      await waitFor(client, 'document.documentElement.dataset.renderState === "ready" && ' +
        '!!document.querySelector("#article figure.diagram svg")', "the short status note");
    };
    // 966 px is the window of the report; 760 and 761, 1179 and 1180 are the
    // two sides of the compact and wide breakpoints; 1880 is a maximised window.
    for (const width of ["narrow", "wide", "full"]) {
      for (const [viewport, layout] of [[966, ""], [760, ""], [761, ""],
        [1179, ""], [1180, "wide"], [1880, "wide"]]) {
        await setViewport(viewport);
        await showShortStatus(width);
        const short = await client.evaluate(SHORT_COLUMN);
        const expected = Math.min(COLUMN_FOR[width], short.space);
        check(Math.abs(short.width - expected) < 1 && Math.abs(short.leftGap - short.rightGap) < 1 &&
          short.rows === 1 && short.outline === "none" && short.layout === layout &&
          short.scroll <= 0,
          "with no outline, " + width + " at " + viewport + " px is a centred " +
          Math.round(expected) + " px column in one row " + JSON.stringify(short));
      }
    }
    // Going from a document with an outline to one without, and back.
    await showWidthDocument({ zoom: 100, width: "narrow" });
    check(await client.evaluate(
      'getComputedStyle(document.getElementById("outline")).display === "block" && ' +
      'getComputedStyle(document.getElementById("readerPane")).gridTemplateColumns === "220px 720px 220px"'),
      "a document with an outline still gets the outline column at 1880 px");
    await showShortStatus("narrow");
    const switched = await client.evaluate(SHORT_COLUMN);
    check(Math.round(switched.width) === NARROW_PX && switched.rows === 1,
      "the next document without an outline gets the " + NARROW_PX + " px column " +
      JSON.stringify(switched));
    await showWidthDocument({ zoom: 100, width: "narrow" });
    check(Math.round((await client.evaluate(COLUMN)).width) === NARROW_PX && await client.evaluate(
        'getComputedStyle(document.getElementById("outline")).display === "block"'),
      "and the outline comes back with the next document that has one");

    // Zoom. The host keeps its web view at 100% and the page zooms only the
    // document, so the toolbar and tabs keep their size.
    await setViewport(1200);
    await showWidthDocument({ zoom: 100, width: "narrow" });
    await deliver({ type: "tabs", active: 1, tabs: [
      { id: 1, name: "themes.md", path: "/fixtures/themes.md" },
      { id: 2, name: "other.md", path: "/fixtures/other.md" },
    ] });
    const CHROME_AND_CONTENT = `(function () {
      var rect = function (selector) {
        var node = document.querySelector(selector);
        return node ? node.getBoundingClientRect() : null;
      };
      return {
        topbar: rect(".topbar").height,
        tabs: rect("#tabStrip").height,
        find: rect("#findInput").height,
        open: rect("#openButton").width,
        buttonFont: getComputedStyle(document.getElementById("openButton")).fontSize,
        heading: rect("#article h1").height,
        paragraph: rect("#article p").height,
        zoom: document.documentElement.dataset.zoom,
        indicator: !document.getElementById("zoomIndicator").hidden
      };
    }())`;
    const before = await client.evaluate(CHROME_AND_CONTENT);
    await deliver({ type: "zoom", percent: 200 });
    const zoomed = await client.evaluate(CHROME_AND_CONTENT);
    check(zoomed.zoom === "200", "the page applies the host's zoom level itself");
    check(zoomed.topbar === before.topbar && zoomed.tabs === before.tabs &&
      zoomed.find === before.find && zoomed.open === before.open &&
      zoomed.buttonFont === before.buttonFont,
      "at 200% the toolbar and tabs keep their size (" + JSON.stringify(before) +
      " then " + JSON.stringify(zoomed) + ")");
    check(zoomed.heading / before.heading > 1.9 && zoomed.heading / before.heading < 2.1 &&
      zoomed.paragraph > before.paragraph * 1.5,
      "at 200% the document text is twice as large");
    for (const name of ["narrow", "wide", "full"]) {
      await deliver({ type: "width", value: name });
      const contained = await client.evaluate(`(function () {
        var right = window.innerWidth + 0.5;
        var parts = Array.from(document.querySelectorAll(
          "#article pre, #article table, #article figure.diagram svg, #article img, #article p"));
        return {
          scroll: document.documentElement.scrollWidth - window.innerWidth,
          outside: parts.filter(function (node) {
            return node.getBoundingClientRect().right > right;
          }).map(function (node) { return node.tagName; })
        };
      }())`);
      check(contained.scroll <= 0 && contained.outside.length === 0,
        "at 200% " + name + " keeps code, tables, figures, and images in the window " +
        JSON.stringify(contained));
    }
    await deliver({ type: "width", value: "narrow" });
    check(await client.evaluate(
      'getComputedStyle(document.getElementById("outline")).display === "none"'),
      "the outline makes room when zoom leaves too little width for it");

    // The saved level from 0.5.0 arrives with the host's first message and
    // means the same text size; it is applied without the zoom flash.
    await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
      "the zoom indicator to fade", 5);
    await showWidthDocument({ zoom: 125, width: "narrow" });
    const restored = await client.evaluate(CHROME_AND_CONTENT);
    check(restored.zoom === "125" && !restored.indicator &&
      Math.abs(restored.heading / before.heading - 1.25) < 0.06,
      "a saved 125% zoom loads at the same text size, without the indicator");

    // Find, the outline, and the scroll position still work when zoomed. A
    // jump from the outline lands the heading where it lands at 100%.
    await setViewport(1800);
    const jumpTo = async (percent) => {
      await deliver({ type: "zoom", percent });
      await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
        "the zoom indicator to fade", 5);
      await client.evaluate('window.scrollTo(0, 0); true');
      await client.evaluate(`(function () {
        Array.from(document.querySelectorAll("#outlineList a")).find(function (a) {
          return a.textContent === "Checklist";
        }).click();
        return true;
      }())`);
      await delay(300);
      return client.evaluate(`(function () {
        var heading = Array.from(document.querySelectorAll("#article h2")).find(function (h) {
          return h.textContent.indexOf("Checklist") >= 0;
        });
        return {
          top: Math.round(heading.getBoundingClientRect().top),
          chrome: Math.round(document.querySelector(".chrome").getBoundingClientRect().bottom),
          scrollY: Math.round(scrollY),
          maxScroll: document.documentElement.scrollHeight - innerHeight
        };
      }())`);
    };
    const jumpActual = await jumpTo(100);
    const jumpZoomed = await jumpTo(125);
    check(jumpActual.scrollY > 0 && jumpZoomed.scrollY > 0 &&
      jumpZoomed.top > jumpZoomed.chrome && Math.abs(jumpZoomed.top - jumpActual.top) <= 2,
      "at 125% the outline jumps to a heading in the same place below the toolbar " +
      JSON.stringify({ actual: jumpActual, zoomed: jumpZoomed }));
    await client.evaluate(
      'var input = document.getElementById("findInput"); input.focus(); ' +
      'input.value = "Publish"; input.dispatchEvent(new Event("input")); true');
    await press(client, "Enter");
    check(await client.evaluate('document.getElementById("findCount").textContent') === "1/1",
      "find still counts matches when zoomed");
    await press(client, "Escape");
    await setViewport(1200, 500);
    await client.evaluate(
      'window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2); true');
    const ratioBefore = await client.evaluate(
      'scrollY / (document.documentElement.scrollHeight - innerHeight)');
    await deliver({ type: "zoom", percent: 150 });
    const ratioAfter = await client.evaluate(
      'scrollY / (document.documentElement.scrollHeight - innerHeight)');
    check(Math.abs(ratioAfter - ratioBefore) < 0.05,
      "a zoom change keeps the reading position (" + ratioBefore.toFixed(3) + " then " +
      ratioAfter.toFixed(3) + ")");
    await deliver({ type: "zoom", percent: 100 });
    await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
      "the zoom indicator to fade", 5);
    await setViewport(1200);

    // The theme button shows a dot in a fixed colour per theme, all five
    // different, and names the theme for screen readers and the tooltip.
    const SWATCH = { light: "#ffffff", dark: "#000000", dim: "#7f8a99", dusk: "#c98f4f" };
    const SWATCH_RING = "#8c8c8c";
    const THEME_COLOURS = {
      light: { canvas: "#faf9f7", text: "#1a1917", name: "Light" },
      dark: { canvas: "#0e0d0b", text: "#faf9f7", name: "Dark" },
      dim: { canvas: "#1e2023", text: "#c8ccd2", name: "Dim" },
      dusk: { canvas: "#221e19", text: "#d4c8b4", name: "Dusk" },
    };
    const DOT = `(function () {
      var button = document.getElementById("themeButton");
      var dot = button.querySelector(".theme-swatch");
      var style = dot ? getComputedStyle(dot) : null;
      var rect = dot ? dot.getBoundingClientRect() : null;
      return dot ? {
        background: style.backgroundColor,
        image: style.backgroundImage,
        border: style.borderTopColor,
        borderWidth: parseFloat(style.borderTopWidth),
        size: [rect.width, rect.height],
        label: button.getAttribute("aria-label"),
        title: button.title
      } : null;
    }())`;
    const same = (a, b) => parseColor(a).join() === parseColor(b).join();
    await deliver({ type: "theme", value: "system" });
    await clearPosted();
    const seenDots = new Set();
    for (const name of ["light", "dark", "dim", "dusk", "system"]) {
      await press(client, "T", { ctrl: true });
      const dot = await client.evaluate(DOT);
      const label = name === "system" ? "System (Light)" : THEME_COLOURS[name].name;
      const looks = name === "system"
        ? dot && /linear-gradient/.test(dot.image) &&
          /255, 255, 255/.test(dot.image) && /0, 0, 0/.test(dot.image)
        : dot && dot.image === "none" && same(dot.background, SWATCH[name]);
      check(looks && same(dot.border, SWATCH_RING),
        "the theme dot shows " + label + "'s own colour " + JSON.stringify(dot));
      seenDots.add(dot.image === "none" ? dot.background : dot.image);
      check(dot.size[0] === 10 && dot.size[1] === dot.size[0] &&
        dot.borderWidth > 0 && dot.borderWidth <= 1.5,
        "the " + label + " dot is a small round mark with a thin border");
      check(dot.label.indexOf("Theme: " + label) === 0 &&
        dot.title === "Theme: " + label + " (Ctrl+Shift+T)",
        "the theme button names " + label + " in its accessible name and tooltip (" +
        dot.label + " / " + dot.title + ")");
    }
    check(seenDots.size === 5, "the five theme dots all look different " + JSON.stringify([...seenDots]));
    check(JSON.stringify(await posted()) === JSON.stringify(
      ["theme|light", "theme|dark", "theme|dim", "theme|dusk", "theme|system"]),
      "Ctrl+Shift+T still saves each theme through the host");

    // The settings panel: one button, Ctrl+/ or F1, Esc to close.
    const PANEL = `(function () {
      var panel = document.getElementById("settingsPanel");
      var button = document.getElementById("settingsButton");
      return {
        open: !!panel && !panel.hidden,
        expanded: button && button.getAttribute("aria-expanded"),
        focusInside: !!panel && panel.contains(document.activeElement),
        focusOnButton: document.activeElement === button,
        label: button && (button.getAttribute("aria-label") || button.textContent.trim()),
        text: panel ? panel.textContent.replace(/\\s+/g, " ") : ""
      };
    }())`;
    check(await client.evaluate('!!document.getElementById("settingsButton") && ' +
      'document.getElementById("settingsButton").querySelector("svg") !== null'),
      "the toolbar has a settings button drawn with inline SVG");
    await clickSelector(client, "#settingsButton");
    let panel = await client.evaluate(PANEL);
    check(panel.open && panel.expanded === "true" && panel.focusInside,
      "the settings button opens the panel and moves focus into it (" +
      JSON.stringify({ open: panel.open, expanded: panel.expanded, focus: panel.focusInside }) + ")");
    check(/settings/i.test(panel.label) && /shortcut/i.test(panel.label),
      "the settings button is labelled for screen readers (" + panel.label + ")");
    check(/Ctrl\+Shift\+T\s*Change the theme/i.test(panel.text) ||
      /Change the theme\s*Ctrl\+Shift\+T/i.test(panel.text),
      "the panel lists Ctrl+Shift+T for the theme");
    const shortcuts = await client.evaluate("window.LeanMarkTest.shortcuts()");
    const missing = shortcuts.filter((entry) => panel.text.indexOf(entry.keys) < 0 ||
      panel.text.indexOf(entry.label) < 0);
    check(shortcuts.length >= 20 && missing.length === 0,
      "the panel lists all " + shortcuts.length + " shortcuts the key handlers act on" +
      (missing.length ? "; missing " + JSON.stringify(missing) : ""));
    for (const keys of ["Ctrl+O", "Ctrl+F", "F3", "Shift+F3", "Ctrl+R", "Ctrl+Shift+C",
      "Ctrl+Shift+L", "Ctrl+/", "F1", "Ctrl+Tab", "Ctrl+W", "Ctrl+0", "Esc"]) {
      check(shortcuts.some((entry) => entry.keys === keys),
        "the shortcut list includes " + keys);
    }
    // Each key handler's table is listed: the reader, the find box, the tab
    // strip, and the expanded figure.
    for (const [group, keys] of [["Reader", "Ctrl+Shift+T"], ["Find box", "Shift+Enter"],
      ["Tab strip", "Delete"], ["Expanded figure", "Arrow keys"]]) {
      check(shortcuts.some((entry) => entry.group === group && entry.keys === keys) &&
        panel.text.indexOf(group) >= 0,
        "the panel lists the " + group + " keys, such as " + keys);
    }
    await press(client, "Escape");
    panel = await client.evaluate(PANEL);
    check(!panel.open && panel.expanded === "false" && panel.focusOnButton,
      "Esc closes the panel and returns focus to the settings button");
    await client.evaluate('document.getElementById("article").focus(); true');
    await press(client, "/", { ctrl: true });
    check((await client.evaluate(PANEL)).open, "Ctrl+/ opens the panel");
    await press(client, "Escape");
    await press(client, "F1");
    check((await client.evaluate(PANEL)).open, "F1 opens the panel");

    // The panel changes the theme, width, and zoom through the same paths.
    await clearPosted();
    await clickSelector(client, '#settingsPanel input[name="settings-theme"][value="dusk"]');
    check(await client.evaluate('document.documentElement.dataset.theme') === "dusk" &&
      same((await client.evaluate(DOT)).background, SWATCH.dusk),
      "choosing Dusk in the panel applies it and updates the toolbar dot");
    await clickSelector(client, '#settingsPanel input[name="settings-width"][value="wide"]');
    check(await client.evaluate('document.documentElement.dataset.width') === "wide",
      "choosing Wide in the panel widens the column");
    await clickSelector(client, "#settingsZoomIn");
    await clickSelector(client, "#settingsZoomReset");
    check(JSON.stringify(await posted()) ===
      JSON.stringify(["theme|dusk", "width|wide", "zoom|in", "zoom|reset"]),
      "panel choices go to the host like the shortcuts (" +
      JSON.stringify(await posted()) + ")");
    // Each dot shows its own theme whatever theme is on screen, so read them
    // under a light and a dark theme.
    for (const current of ["light", "dusk"]) {
      await deliver({ type: "theme", value: current });
      const swatches = await client.evaluate(`(function () {
        var found = {};
        document.querySelectorAll('#settingsPanel input[name="settings-theme"]').forEach(function (input) {
          var dot = input.closest("label").querySelector(".theme-swatch");
          var style = getComputedStyle(dot);
          found[input.value] = [style.backgroundColor, style.borderTopColor, style.backgroundImage];
        });
        return found;
      }())`);
      check(["light", "dark", "dim", "dusk"].every((name) => swatches[name] &&
        same(swatches[name][0], SWATCH[name]) && same(swatches[name][1], SWATCH_RING)) &&
        /linear-gradient/.test(swatches.system[2]),
        "under " + current + ", each theme choice in the panel shows its own dot, " +
        "System half Light and half Dark " + JSON.stringify(swatches));
    }

    // The panel stays readable in every theme.
    for (const name of ["light", "dark", "dim", "dusk"]) {
      await deliver({ type: "theme", value: name });
      const colours = await client.evaluate(`(function () {
        var panel = document.getElementById("settingsPanel");
        var heading = panel.querySelector("h2");
        var keys = panel.querySelector("kbd");
        var surface = getComputedStyle(panel).backgroundColor;
        return {
          surface: surface,
          heading: getComputedStyle(heading).color,
          keys: getComputedStyle(keys).color,
          keysBackground: getComputedStyle(keys).backgroundColor
        };
      }())`);
      const keyBackground = parseColor(colours.keysBackground)[3] === 0
        ? colours.surface : colours.keysBackground;
      check(contrast(colours.heading, colours.surface) >= 4.5 &&
        contrast(colours.keys, keyBackground) >= 4.5,
        "the panel's text meets 4.5:1 in " + name + " (" +
        contrast(colours.heading, colours.surface).toFixed(2) + ", " +
        contrast(colours.keys, keyBackground).toFixed(2) + ")");
    }

    // On a 760 px window the open panel sits beside the text, not over it.
    await setViewport(760);
    await delay(100);
    const beside = await client.evaluate(`(function () {
      var panel = document.getElementById("settingsPanel").getBoundingClientRect();
      var text = document.getElementById("article").getBoundingClientRect();
      return {
        panel: [panel.left, panel.right, panel.top, panel.bottom],
        text: [text.left, text.right],
        width: window.innerWidth,
        height: window.innerHeight,
        scroll: document.documentElement.scrollWidth - window.innerWidth
      };
    }())`);
    check(beside.text[1] <= beside.panel[0] + 0.5 && beside.panel[1] <= beside.width + 0.5 &&
      beside.panel[3] <= beside.height + 0.5 && beside.scroll <= 0,
      "on a 760 px window the panel does not cover the text " + JSON.stringify(beside));
    await press(client, "Escape");
    await setViewport(1200);
    await deliver({ type: "theme", value: "system" });
    await deliver({ type: "width", value: "narrow" });

    // "On this page" follows the reader (0.7.0), as LeanDoc's outline does.
    // The entry for the section being read has aria-current="location": the
    // last heading at or above the reading line, which is the toolbar's bottom
    // plus a quarter of the height below it, and at least 48 px. The look is
    // the contract in PROGRESS.md that LeanDoc and the Android apps copy.
    const OUTLINE_SECTIONS = 80;
    const outlineDocument = ["<h1>Outline fixture</h1>", "<p>Before the first part.</p>"];
    for (let index = 1; index <= OUTLINE_SECTIONS; index += 1) {
      const tag = index % 4 === 0 ? "h3" : "h2";
      outlineDocument.push("<" + tag + ">Part " + index + "</" + tag + ">");
      const paragraphs = index === OUTLINE_SECTIONS ? 1 : 2 + (index % 3);
      for (let count = 0; count < paragraphs; count += 1) {
        outlineDocument.push("<p>" + ("Words for part " + index + ". ").repeat(24) + "</p>");
      }
    }
    const frames = () => client.evaluate("new Promise(function (done) { " +
      "requestAnimationFrame(function () { requestAnimationFrame(function () { done(true); }); }); })");
    const showOutlineDocument = async (path = "/fixtures/outline.md") => {
      await deliver({
        type: "document", tabId: 1, theme: "light", fileName: "outline.md", path,
        documentBaseUrl: "", sourceBytes: 50000, hasMermaid: false,
        html: outlineDocument.join("\n"),
      });
      await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
        "the outline document");
      await frames();
    };
    const OUTLINE = `(function () {
      var links = Array.from(document.querySelectorAll("#outlineList a"));
      var outline = document.getElementById("outline");
      var box = outline.getBoundingClientRect();
      var currents = links.filter(function (link) {
        return link.getAttribute("aria-current") === "location";
      });
      var chrome = document.querySelector(".chrome").getBoundingClientRect().bottom;
      var line = chrome + Math.max(48, (innerHeight - chrome) * 0.25);
      var expected = 0;
      links.forEach(function (link, index) {
        var heading = document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
        if (heading.getBoundingClientRect().top <= line) { expected = index; }
      });
      if (scrollY <= 1) { expected = 0; }
      var rect = currents.length === 1 ? currents[0].getBoundingClientRect() : null;
      return {
        count: links.length,
        currents: currents.map(function (link) { return links.indexOf(link); }),
        expected: expected,
        visible: getComputedStyle(outline).display !== "none",
        inView: !!rect && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1,
        offset: rect ? Math.round(rect.top - box.top) : null,
        boxHeight: Math.round(box.height),
        outlineScroll: outline.scrollTop,
        scrollable: outline.scrollHeight > outline.clientHeight + 1
      };
    }())`;
    const placeHeading = async (index, offset) => {
      await client.evaluate(`(function () {
        var link = document.querySelectorAll("#outlineList a")[${index}];
        var heading = document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
        var chrome = document.querySelector(".chrome").getBoundingClientRect().bottom;
        var line = chrome + Math.max(48, (innerHeight - chrome) * 0.25);
        window.scrollBy(0, heading.getBoundingClientRect().top - (line + ${offset}));
        return true;
      }())`);
      await frames();
      return client.evaluate(OUTLINE);
    };
    const only = (state, index) => JSON.stringify(state.currents) === JSON.stringify([index]);

    await setViewport(1200);
    await showOutlineDocument();
    let outlineState = await client.evaluate(OUTLINE);
    check(outlineState.visible && outlineState.count === OUTLINE_SECTIONS && outlineState.scrollable,
      "the long document has an outline taller than its column " + JSON.stringify(outlineState));
    check(only(outlineState, 0),
      "at the top the first entry is the current section " + JSON.stringify(outlineState.currents));
    outlineState = await placeHeading(1, -4);
    check(only(outlineState, 1) && outlineState.outlineScroll === 0,
      "a heading just above the reading line makes its entry current, and the outline " +
      "stays put while that entry is in view " + JSON.stringify(outlineState));
    outlineState = await placeHeading(10, -4);
    check(only(outlineState, 10), "scrolling on moves the highlight to entry 10 " +
      JSON.stringify(outlineState.currents));
    outlineState = await placeHeading(10, 4);
    check(only(outlineState, 9),
      "a heading just below the reading line leaves the entry before it current " +
      JSON.stringify(outlineState.currents));

    // At the top of the page the first entry is current, even when the next
    // heading is already above the reading line.
    await deliver({
      type: "document", tabId: 1, theme: "light", fileName: "top.md",
      path: "/fixtures/top.md", documentBaseUrl: "", sourceBytes: 50000,
      hasMermaid: false, html: "<h2>Alpha</h2>\n<h2>Beta</h2>\n" +
        outlineDocument.slice(2).join("\n"),
    });
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
      "the document with two headings at the top");
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(only(outlineState, 0),
      "at the top the first entry is current although the second heading is above the line " +
      JSON.stringify(outlineState.currents));
    await showOutlineDocument();

    // Layout that changes after a jump moves the headings without a scroll
    // event, as an image or a diagram does when it finishes loading. The
    // highlight follows the new layout. Scroll anchoring is off here so the
    // browser does not answer the change with a scroll of its own.
    await client.evaluate('document.documentElement.style.overflowAnchor = "none"; true');
    outlineState = await placeHeading(30, -4);
    const beforeShift = outlineState.currents;
    // Past the settle pass below, so only the size change can catch this.
    await delay(300);
    const growAbove = (padding) => client.evaluate(`(function () {
      var link = document.querySelectorAll("#outlineList a")[30];
      var heading = document.getElementById(decodeURIComponent(link.getAttribute("href").slice(1)));
      heading.previousElementSibling.style.paddingBottom = ${JSON.stringify(padding)};
      window.__scrolled = false;
      window.addEventListener("scroll", function () { window.__scrolled = true; }, { once: true });
      return true;
    }())`);
    await growAbove("60px");
    await frames();
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    const shiftScrolled = await client.evaluate("window.__scrolled");
    check(JSON.stringify(beforeShift) === "[30]" && !shiftScrolled && outlineState.expected === 29 &&
      only(outlineState, 29),
      "content that grows above a heading after a jump moves the highlight back, with no " +
      "scroll event " + JSON.stringify({ before: beforeShift, after: outlineState.currents,
        scrolled: shiftScrolled }));
    await growAbove("");
    await frames();
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(only(outlineState, 30) && !(await client.evaluate("window.__scrolled")),
      "and forward again when it shrinks " + JSON.stringify(outlineState.currents));
    // A shift just after scrolling that leaves the document's size alone, as
    // late layout in the part that just came into view can: the current
    // section is computed once more after scrolling stops.
    await client.evaluate("window.scrollTo(0, 0); true");
    await delay(300);
    outlineState = await placeHeading(30, -4);
    const beforeSettle = outlineState.currents;
    await client.evaluate(`(function () {
      var links = document.querySelectorAll("#outlineList a");
      var heading = function (index) {
        return document.getElementById(decodeURIComponent(links[index].getAttribute("href").slice(1)));
      };
      var above = heading(30).previousElementSibling;
      var below = heading(31).previousElementSibling;
      above.style.paddingBottom = "60px";
      below.style.overflow = "hidden";
      below.style.height = (below.getBoundingClientRect().height - 60) + "px";
      return true;
    }())`);
    await delay(300);
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(JSON.stringify(beforeSettle) === "[30]" && outlineState.expected === 29 &&
      only(outlineState, 29),
      "a shift just after scrolling is picked up once scrolling stops " +
      JSON.stringify({ before: beforeSettle, after: outlineState.currents }));
    await client.evaluate(`(function () {
      document.querySelectorAll("#article p[style]").forEach(function (node) {
        node.removeAttribute("style");
      });
      document.documentElement.style.overflowAnchor = "";
      return true;
    }())`);
    await frames();

    // On a short window the line is still 48 px below the toolbar.
    await setViewport(1200, 200);
    outlineState = await placeHeading(20, -4);
    const shortAbove = outlineState.currents;
    outlineState = await placeHeading(20, 4);
    check(JSON.stringify(shortAbove) === "[20]" && only(outlineState, 19),
      "on a short window the reading line is 48 px below the toolbar " +
      JSON.stringify([shortAbove, outlineState.currents]));
    await setViewport(1200);

    // The current entry is kept in view when the outline is taller than its
    // column, a third of the way down, and the outline moves only for that.
    await client.evaluate("window.scrollTo(0, 0); true");
    await frames();
    outlineState = await placeHeading(40, -4);
    check(only(outlineState, 40) && outlineState.inView && outlineState.outlineScroll > 0 &&
      Math.abs(outlineState.offset - outlineState.boxHeight / 3) < 4,
      "an entry outside the outline's visible part is scrolled to a third of the way down " +
      JSON.stringify(outlineState));
    const keptAt = outlineState.outlineScroll;
    outlineState = await placeHeading(41, -4);
    check(only(outlineState, 41) && outlineState.outlineScroll === keptAt,
      "the next entry, already in view, leaves the outline where it is " +
      JSON.stringify(outlineState));
    await client.evaluate("window.scrollTo(0, 0); true");
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(only(outlineState, 0) && outlineState.inView && outlineState.outlineScroll === 0,
      "back at the top the first entry is current and shown again " + JSON.stringify(outlineState));

    // Real wheel input.
    for (let step = 0; step < 6; step += 1) {
      await client.send("Input.dispatchMouseEvent", {
        type: "mouseWheel", x: 600, y: 500, deltaX: 0, deltaY: 500,
      });
    }
    await delay(600);
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(outlineState.currents.length === 1 && outlineState.expected > 0 &&
      outlineState.currents[0] === outlineState.expected && outlineState.inView,
      "the wheel moves the highlight with the page " + JSON.stringify(outlineState));

    // A click in the outline keeps its entry current, even when its heading is
    // too near the end to reach the reading line, until the page moves on.
    const last = OUTLINE_SECTIONS - 1;
    await clickSelector(client, "#outlineList li:last-child a");
    await delay(150);
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(only(outlineState, last) && outlineState.expected < last && outlineState.inView,
      "clicking the last entry makes it current though its heading cannot reach the line " +
      JSON.stringify(outlineState));
    await client.evaluate("window.scrollBy(0, -100); true");
    await frames();
    check(only(await client.evaluate(OUTLINE), last),
      "a small move after the click keeps the clicked entry current");
    await client.send("Input.dispatchMouseEvent", {
      type: "mouseWheel", x: 600, y: 500, deltaX: 0, deltaY: -120,
    });
    await delay(600);
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(outlineState.currents.length === 1 && outlineState.expected < last &&
      outlineState.currents[0] === outlineState.expected,
      "the wheel lets go of the clicked entry " + JSON.stringify(outlineState));
    await clickSelector(client, "#outlineList li:last-child a");
    await delay(150);
    await frames();
    await client.evaluate("window.scrollBy(0, -(innerHeight / 2 + 40)); true");
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(outlineState.currents.length === 1 && outlineState.expected < last &&
      outlineState.currents[0] === outlineState.expected,
      "moving more than half a window after the click lets go of it " +
      JSON.stringify(outlineState));

    // Zoomed, the highlight follows the page and its entry is kept in view.
    await setViewport(1800);
    await deliver({ type: "zoom", percent: 125 });
    await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
      "the zoom indicator to fade", 5);
    await client.evaluate("window.scrollTo(0, 0); true");
    await frames();
    outlineState = await placeHeading(40, -4);
    check(outlineState.visible && only(outlineState, 40) && outlineState.inView &&
      Math.abs(outlineState.offset - outlineState.boxHeight / 3) < 5,
      "at 125% the highlight follows the page and is kept a third of the way down " +
      JSON.stringify(outlineState));
    outlineState = await placeHeading(40, 4);
    check(only(outlineState, 39), "at 125% the reading line is where it is at 100% " +
      JSON.stringify(outlineState.currents));
    await deliver({ type: "zoom", percent: 100 });
    await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
      "the zoom indicator to fade", 5);

    // A narrow window hides the outline; the current section is still tracked
    // and shown as soon as the outline returns.
    await setViewport(1000);
    outlineState = await placeHeading(60, -4);
    check(!outlineState.visible && only(outlineState, 60),
      "with the outline hidden the current section is still tracked " +
      JSON.stringify(outlineState));
    await setViewport(1800);
    await delay(100);
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(outlineState.visible && outlineState.currents.length === 1 &&
      outlineState.currents[0] === outlineState.expected && outlineState.inView,
      "when the outline returns its current entry is in view " + JSON.stringify(outlineState));
    await setViewport(1200);

    // The look in every theme. System is checked on a light and a dark system.
    // The weight stays at 400: only paint changes, so the page is not laid
    // out again when the current entry changes.
    const LOOK = {
      light: { background: "#f4f2ee", text: "#1a1917", bar: "#1d4ed8", other: "#5a554c" },
      dark: { background: "#2b2924", text: "#faf9f7", bar: "#60a5fa", other: "#d5cfc3" },
      dim: { background: "#2d3035", text: "#c8ccd2", bar: "#86aee6", other: "#9ea4ac" },
      dusk: { background: "#322c25", text: "#d4c8b4", bar: "#e0a86e", other: "#a99c87" },
    };
    const HIGHLIGHT = `(function () {
      var current = document.querySelector('#outlineList a[aria-current="location"]');
      var other = document.querySelector('#outlineList a[data-level="2"]:not([aria-current])');
      var level3 = document.querySelector('#outlineList a[data-level="3"]:not([aria-current])');
      var label = document.querySelector("#outline .outline-label");
      var a = getComputedStyle(current);
      var b = getComputedStyle(other);
      return {
        color: a.color, background: a.backgroundColor, shadow: a.boxShadow,
        weight: a.fontWeight, decoration: a.textDecorationLine,
        padding: [a.paddingTop, a.paddingRight, a.paddingBottom, a.paddingLeft].join(" "),
        radius: a.borderTopLeftRadius,
        otherColor: b.color, otherBackground: b.backgroundColor, otherShadow: b.boxShadow,
        otherWeight: b.fontWeight, otherPadding: b.paddingLeft,
        level3Padding: getComputedStyle(level3).paddingLeft,
        labelPadding: getComputedStyle(label).paddingLeft
      };
    }())`;
    const rgbOf = (hex) => "rgb(" + parseColor(hex).join(", ") + ")";
    const plainMotion = process.argv.includes("--reduced-motion")
      ? [{ name: "prefers-reduced-motion", value: "reduce" }] : [];
    outlineState = await placeHeading(1, -4);
    check(only(outlineState, 1), "entry 1 is current for the look checks");
    for (const [theme, shown, scheme] of [["light", "light", "light"], ["dark", "dark", "light"],
      ["dim", "dim", "light"], ["dusk", "dusk", "light"], ["system", "light", "light"],
      ["system", "dark", "dark"], ["dim", "dim", "dark"], ["dusk", "dusk", "dark"]]) {
      await client.send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: scheme }].concat(plainMotion),
      });
      await deliver({ type: "theme", value: theme });
      await frames();
      const look = await client.evaluate(HIGHLIGHT);
      const want = LOOK[shown];
      const label = theme + " on a " + scheme + " system";
      check(same(look.color, want.text) && same(look.background, want.background) &&
        look.shadow.indexOf(rgbOf(want.bar)) === 0 && / 2px 0px 0px 0px inset$/.test(look.shadow) &&
        Number(look.weight) === 400,
        "in " + label + " the current entry has the theme's highlight " + JSON.stringify(look));
      check(same(look.otherColor, want.other) && look.otherBackground === "rgba(0, 0, 0, 0)" &&
        look.otherShadow === "none" && Number(look.otherWeight) === 400,
        "in " + label + " the other entries keep the plain look");
      check(contrast(look.color, look.background) >= 4.5 &&
        contrast(rgbOf(want.bar), look.background) >= 3,
        "in " + label + " the highlight text is at least 4.5:1 and its bar at least 3:1 (" +
        contrast(look.color, look.background).toFixed(2) + ", " +
        contrast(rgbOf(want.bar), look.background).toFixed(2) + ")");
    }
    const geometry = await client.evaluate(HIGHLIGHT);
    check(geometry.padding === "5px 8px 5px 12px" && geometry.radius === "4px" &&
      geometry.otherPadding === "12px" && geometry.level3Padding === "28px" &&
      geometry.labelPadding === "12px",
      "outline entries leave 12 px for the bar, level 3 is indented to 28 px, and the label " +
      "lines up " + JSON.stringify(geometry));
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "forced-colors", value: "active" }].concat(plainMotion),
    });
    const forced = await client.evaluate(HIGHLIGHT);
    check(/underline/.test(forced.decoration),
      "with forced colours the current entry is underlined " + JSON.stringify(forced.decoration));
    await client.send("Emulation.setEmulatedMedia", { features: plainMotion });
    await deliver({ type: "theme", value: "system" });

    // Find moves the page, and the highlight follows it.
    await client.evaluate(
      'var input = document.getElementById("findInput"); input.focus(); ' +
      'input.value = "part 60."; input.dispatchEvent(new Event("input")); true');
    await press(client, "Enter");
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(outlineState.currents.length === 1 && outlineState.expected >= 50 &&
      outlineState.currents[0] === outlineState.expected,
      "a find result moves the highlight with the page " + JSON.stringify(outlineState.currents));
    await press(client, "Escape");

    // A newly opened document starts with its first entry current, and only one.
    await deliver({
      type: "document", tabId: 1, theme: "light", fileName: "themes.md",
      path: "/fixtures/themes.md", documentBaseUrl: "", sourceBytes: 900,
      hasMermaid: true, html: THEME_DOCUMENT_HTML,
    });
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready" && ' +
      '!!document.querySelector("#article figure.diagram svg")', "the theme document");
    await frames();
    outlineState = await client.evaluate(OUTLINE);
    check(outlineState.count === 4 && only(outlineState, 0),
      "a newly opened document starts with its first entry current " +
      JSON.stringify(outlineState));
    await deliver({ type: "theme", value: "system" });

    // A window resize into or out of the compact layout, at 100% with the
    // settings panel closed, lays the page out once more, as a resize within
    // one layout does. 0.6.0 set data-layout in the resize handler, after the
    // browser had laid the page out at the new size, so it was laid out a
    // second time (LeanMark Android saw rotation go from 137-221 ms to
    // 515-686 ms). Zoom and the open panel still pick the layout from the
    // width left for the document.
    await showOutlineDocument("/fixtures/resize.md");
    await client.send("Performance.enable");
    const layoutCount = async () => (await client.send("Performance.getMetrics"))
      .metrics.find((metric) => metric.name === "LayoutCount").value;
    const articleSize = () => client.evaluate(
      'getComputedStyle(document.getElementById("article")).fontSize');
    const layoutsFor = async (from, to) => {
      await setViewport(from);
      await frames();
      await delay(200);
      const before = await layoutCount();
      await setViewport(to);
      await frames();
      await delay(200);
      return (await layoutCount()) - before;
    };
    const withinLayout = await layoutsFor(1000, 1100);
    const intoCompact = await layoutsFor(1000, 700);
    const compactSize = await articleSize();
    const outOfCompact = await layoutsFor(700, 1000);
    const regularSize = await articleSize();
    check(intoCompact <= withinLayout && outOfCompact <= withinLayout,
      "a resize into or out of the compact layout lays the page out no more often than a " +
      "resize within one layout " + JSON.stringify({ withinLayout, intoCompact, outOfCompact }));
    check(compactSize === "17px" && regularSize === "18px",
      "the compact layout still applies at 700 px and not at 1000 px " +
      JSON.stringify([compactSize, regularSize]));
    await setViewport(1400);
    await frames();
    await deliver({ type: "zoom", percent: 200 });
    const zoomedSize = await articleSize();
    await deliver({ type: "zoom", percent: 100 });
    await setViewport(1000);
    await frames();
    await clickSelector(client, "#settingsButton");
    const panelSize = await articleSize();
    await press(client, "Escape");
    await setViewport(1300);
    await frames();
    const wideOutline = await client.evaluate(
      'getComputedStyle(document.getElementById("outline")).display');
    check(zoomedSize === "17px" && panelSize === "17px" && wideOutline === "block" &&
      await articleSize() === "18px",
      "zoom and the open panel still give the compact layout, and a wide window the outline " +
      JSON.stringify({ zoomedSize, panelSize, wideOutline }));
    await waitFor(client, 'document.getElementById("zoomIndicator").hidden',
      "the zoom indicator to fade", 5);
    await setViewport(1200);

    // Heading ids. A repeated heading text gets -2, -3, and so on, and a
    // heading whose own text ends that way never takes an id already given.
    // Finding the next free id must not walk past every earlier copy again:
    // with 2,000 copies of one heading that was about two million lookups.
    const idDocument = (html) => ({
      type: "document", tabId: 1, theme: "light", fileName: "ids.md",
      path: "/fixtures/ids.md", documentBaseUrl: "", sourceBytes: 100,
      hasMermaid: false, html,
    });
    await deliver(idDocument("<h2>Setup</h2><h2>Setup</h2><h2>Setup 2</h2><h2>Setup</h2>" +
      "<h3>Setup-2</h3><h2>Setup</h2><h2>Other</h2><h2>Other</h2>"));
    const ids = await client.evaluate(
      'Array.from(document.querySelectorAll("#article h2, #article h3")).map(function (h) { return h.id; })');
    check(JSON.stringify(ids) === JSON.stringify(
      ["setup", "setup-2", "setup-2-2", "setup-3", "setup-2-3", "setup-4", "other", "other-2"]),
      "repeated headings keep the ids they had in 0.6.0 " + JSON.stringify(ids));
    const repeated = [];
    for (let index = 0; index < 2000; index += 1) {
      repeated.push("<h2>Usage</h2>");
    }
    const lookups = await client.evaluate(`(function () {
      var count = 0;
      var has = Set.prototype.has;
      Set.prototype.has = function (value) { count += 1; return has.call(this, value); };
      try {
        window.__deliver(${JSON.stringify(idDocument(repeated.join("\n")))});
      } finally {
        Set.prototype.has = has;
      }
      var headings = document.querySelectorAll("#article h2");
      return { count: count, last: headings[headings.length - 1].id };
    }())`);
    check(lookups.last === "usage-2000" && lookups.count < 10000,
      "2,000 copies of one heading get their ids in " + lookups.count +
      " lookups, not about two million (last id " + lookups.last + ")");

    // Find lower-cases every piece of text in the document. The locale-aware
    // call is many times slower than the plain one in WebKit and differs from
    // it only in Turkish, Azerbaijani and Lithuanian, and only text that holds
    // a match needs its place in the page checked.
    const paragraphs = [];
    for (let index = 0; index < 2000; index += 1) {
      paragraphs.push("<p>Line " + index + " Istanbul</p>");
    }
    paragraphs.push("<p>\u00c9COLE and \u00e9cole, \u00cc and more</p>");
    await deliver(idDocument(paragraphs.join("\n")));
    // Runs one search and counts the calls it makes. locale stands in for a
    // system in that language.
    const find = (query, locale) => client.evaluate(`(function () {
      var calls = { lower: 0, closest: 0 };
      var lower = String.prototype.toLocaleLowerCase;
      var closest = Element.prototype.closest;
      var input = document.getElementById("findInput");
      String.prototype.toLocaleLowerCase = function () {
        calls.lower += 1;
        return lower.call(this, ${JSON.stringify(locale)});
      };
      Element.prototype.closest = function (selector) {
        calls.closest += 1;
        return closest.call(this, selector);
      };
      try {
        input.value = ${JSON.stringify(query)};
        input.dispatchEvent(new Event("input"));
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      } finally {
        String.prototype.toLocaleLowerCase = lower;
        Element.prototype.closest = closest;
      }
      calls.count = document.getElementById("findCount").textContent;
      return calls;
    }())`);
    const accented = await find("\u00c9cole", "en");
    check(accented.count === "1/2",
      "Find ignores case outside ASCII too " + JSON.stringify(accented));
    const dotless = [await find("\u0131stanbul", "tr"), await find("\u0131stanbul", "en")];
    check(dotless[0].count === "1/2000" && dotless[1].count === "0",
      "Find follows the Turkish dotless i only on a Turkish system " + JSON.stringify(dotless));
    const lithuanian = [await find("i\u0307\u0300", "lt"), await find("i\u0307\u0300", "en")];
    check(lithuanian[0].count === "1/1" && lithuanian[1].count === "0",
      "Find keeps the Lithuanian dot above only on a Lithuanian system " +
      JSON.stringify(lithuanian));
    const unmatched = await find("nowhere", "en");
    check(unmatched.count === "0" && unmatched.lower < 20 && unmatched.closest < 20,
      "a search of 2,001 paragraphs without a match makes few slow calls " +
      JSON.stringify(unmatched));
    await press(client, "Escape");

    // The diagram cap leaves diagrams past the fiftieth unrendered.
    const many = [];
    for (let index = 0; index < 51; index += 1) {
      many.push('<pre><code class="language-mermaid">flowchart LR\n  A' + index +
        " --&gt; B</code></pre>");
    }
    await deliver({
      type: "document", tabId: 1, theme: "light", fileName: "many.md",
      path: "/fixtures/many.md", documentBaseUrl: "", sourceBytes: 10,
      hasMermaid: true, html: many.join("\n"),
    });
    const capped = await client.evaluate(`(function () {
      var figures = document.querySelectorAll("#article figure.diagram");
      return {
        count: figures.length,
        lastHasSource: typeof figures[50]._leanmarkSource === "string",
        lastText: figures[50].textContent
      };
    }())`);
    check(capped.count === 51 && !capped.lastHasSource &&
      /Diagram limit reached/.test(capped.lastText),
      "the 51st diagram is not queued for rendering");

    // Interface language. A host without a language setting gets no picker;
    // the Windows host reports its saved setting and the system language.
    check(await client.evaluate('document.getElementById("languageGroup").hidden'),
      "the language choice stays hidden until the host reports a language setting");
    await deliver({ type: "host", copySource: true, tabs: true,
      language: "system", systemLanguage: "zh-CN" });
    await deliver({
      type: "document", tabId: 1, theme: "light", fileName: "viewer.md",
      path: "/fixtures/viewer.md", documentBaseUrl: "https://d1.doc.leanmark.invalid/",
      sourceBytes: 1014, hasMermaid: true, html: DOCUMENT_HTML,
    });
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
      "the document to render in Chinese");
    const READ_LANGUAGE = `(function () {
      var checked = document.querySelector('input[name="settings-language"]:checked');
      return {
        lang: document.documentElement.lang,
        settings: document.getElementById("settingsTitle").textContent,
        open: document.getElementById("openButton").textContent.trim(),
        find: document.getElementById("findInput").placeholder,
        meta: document.getElementById("fileMeta").textContent,
        theme: document.getElementById("themeLabel").textContent,
        copyTitle: document.getElementById("copyButton").title,
        section: (document.querySelector("#article .copy-section") || {}).title,
        groupHidden: document.getElementById("languageGroup").hidden,
        checked: checked ? checked.value : ""
      };
    }())`;
    let language = await client.evaluate(READ_LANGUAGE);
    check(language.lang === "zh-CN" && language.settings === "设置" &&
      language.open === "打开" && language.find === "查找" &&
      /正在监视更改/.test(language.meta) && language.theme === "浅色" &&
      /复制整个文档/.test(language.copyTitle) && /复制此章节/.test(language.section),
      "a zh-CN system shows the interface in Simplified Chinese " + JSON.stringify(language));
    check(!language.groupHidden && language.checked === "system",
      "the language choice shows System when the host follows the system");

    await deliver({ type: "status", tone: "warning",
      message: "Absolute local links are blocked for safety." });
    check(await client.evaluate('document.getElementById("statusToast").textContent') ===
      "为安全起见，已阻止绝对路径的本地链接。",
      "a status message from the host is shown in Chinese");

    await clickSelector(client, "#settingsButton");
    if (captureDirectory) {
      await fs.mkdir(resolve(captureDirectory), { recursive: true });
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(join(resolve(captureDirectory), "zh-CN-settings.png"),
        Buffer.from(shot.data, "base64"));
    }
    check(await client.evaluate(
      'Array.from(document.querySelectorAll("#shortcutList h4")).map(function (h) { return h.textContent; }).indexOf("阅读器") >= 0'),
      "the shortcut list is in Chinese");

    await clearPosted();
    await clickSelector(client, '#settingsPanel input[name="settings-language"][value="en"]');
    language = await client.evaluate(READ_LANGUAGE);
    check(JSON.stringify(await posted()) === JSON.stringify(["language|en"]),
      "choosing English asks the host to save it");
    check(language.lang === "en" && language.settings === "Settings" &&
      language.open === "Open" && language.theme === "Light" &&
      /Watching for changes/.test(language.meta) &&
      language.section === "Copy this section as Markdown",
      "choosing English switches a Chinese system back to English at once " +
      JSON.stringify(language));
    check(await client.evaluate(
      'Array.from(document.querySelectorAll("#shortcutList h4")).map(function (h) { return h.textContent; }).indexOf("Reader") >= 0'),
      "the open shortcut list follows the language change");

    await clearPosted();
    await clickSelector(client, '#settingsPanel input[name="settings-language"][value="zh-CN"]');
    language = await client.evaluate(READ_LANGUAGE);
    check(JSON.stringify(await posted()) === JSON.stringify(["language|zh-CN"]) &&
      language.settings === "设置" && language.checked === "zh-CN",
      "choosing 简体中文 switches to Chinese and asks the host to save it");
    await press(client, "Escape");

    // A saved choice wins over the system language.
    await deliver({ type: "host", copySource: true, tabs: true,
      language: "en", systemLanguage: "zh-CN" });
    language = await client.evaluate(READ_LANGUAGE);
    check(language.lang === "en" && language.settings === "Settings" && language.checked === "en",
      "a saved English setting overrides a zh-CN system");
    await deliver({ type: "host", copySource: true, tabs: true,
      language: "zh-CN", systemLanguage: "en-US" });
    language = await client.evaluate(READ_LANGUAGE);
    check(language.lang === "zh-CN" && language.settings === "设置",
      "a saved Chinese setting overrides an English system");
    if (captureDirectory) {
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(join(resolve(captureDirectory), "zh-CN-document.png"),
        Buffer.from(shot.data, "base64"));
    }

    // The Windows host names the language in the page address, so the first
    // paint is already in that language, before any host message.
    await client.send("Page.navigate", { url: origin + "/reader.html?lang=zh-CN" });
    await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
      "the reader to report ready in Chinese");
    const firstPaint = await client.evaluate(`({
      lang: document.documentElement.lang,
      title: document.getElementById("stateTitle").textContent,
      button: document.getElementById("stateOpenButton").textContent.trim()
    })`);
    check(firstPaint.lang === "zh-CN" && firstPaint.title === "无需打开编辑器即可阅读 Markdown。" &&
      firstPaint.button === "打开 Markdown 文件",
      "reader.html?lang=zh-CN starts in Chinese " + JSON.stringify(firstPaint));
    if (captureDirectory) {
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(join(resolve(captureDirectory), "zh-CN-start.png"),
        Buffer.from(shot.data, "base64"));
    }

    // Japanese: the first paint, the strings, and Japanese glyph forms. The
    // page marks itself lang="ja", so the shared Han characters are drawn by a
    // Japanese font rather than a Chinese one.
    await client.send("Page.navigate", { url: origin + "/reader.html?lang=ja" });
    await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
      "the reader to report ready in Japanese");
    const japanese = await client.evaluate(`({
      lang: document.documentElement.lang,
      title: document.getElementById("stateTitle").textContent,
      button: document.getElementById("stateOpenButton").textContent.trim()
    })`);
    check(japanese.lang === "ja" && japanese.title === "エディターを開かずに Markdown を読めます。" &&
      japanese.button === "Markdown ファイルを開く",
      "reader.html?lang=ja starts in Japanese " + JSON.stringify(japanese));
    await deliver({ type: "host", copySource: true, tabs: true,
      language: "system", systemLanguage: "ja-JP" });
    await deliver({
      type: "document", tabId: 1, theme: "light", fileName: "viewer.md",
      path: "/fixtures/viewer.md", documentBaseUrl: "https://d1.doc.leanmark.invalid/",
      sourceBytes: 1014, hasMermaid: true, html: DOCUMENT_HTML,
    });
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
      "the document to render in Japanese");
    language = await client.evaluate(READ_LANGUAGE);
    check(language.lang === "ja" && language.settings === "設定" &&
      language.open === "開く" && language.find === "検索" &&
      /変更を監視中/.test(language.meta) && language.theme === "ライト" &&
      /ドキュメント全体を.*コピー/.test(language.copyTitle) &&
      /このセクションを.*コピー/.test(language.section) && language.checked === "system",
      "a ja-JP system shows the interface in Japanese " + JSON.stringify(language));
    await deliver({ type: "status", tone: "warning",
      message: "Absolute local links are blocked for safety." });
    check(await client.evaluate('document.getElementById("statusToast").textContent') ===
      "安全のため、絶対パスのローカル リンクはブロックされます。",
      "a host message is shown in Japanese");
    await clickSelector(client, "#settingsButton");
    await clearPosted();
    await clickSelector(client, '#settingsPanel input[name="settings-language"][value="ja"]');
    language = await client.evaluate(READ_LANGUAGE);
    check(JSON.stringify(await posted()) === JSON.stringify(["language|ja"]) &&
      language.settings === "設定" && language.checked === "ja",
      "choosing 日本語 keeps Japanese and asks the host to save it");
    check(await client.evaluate(
      'Array.from(document.querySelectorAll("#shortcutList h4")).map(function (h) { return h.textContent; }).indexOf("リーダー") >= 0'),
      "the shortcut list is in Japanese");
    if (process.platform === "win32") {
      // 設定 shares its characters with Chinese; Windows has Yu Gothic and
      // Meiryo for Japanese and Microsoft YaHei for Simplified Chinese.
      const { root } = await client.send("DOM.getDocument", { depth: 0 });
      const { nodeId } = await client.send("DOM.querySelector",
        { nodeId: root.nodeId, selector: "#settingsTitle" });
      await client.send("DOM.enable");
      await client.send("CSS.enable");
      const { fonts } = await client.send("CSS.getPlatformFontsForNode", { nodeId });
      const families = fonts.map((font) => font.familyName).join(", ");
      check(/Yu Gothic|Meiryo|MS (P)?Gothic|Noto Sans JP|BIZ UD/i.test(families) &&
        !/YaHei|SimSun|DengXian/i.test(families),
        "Japanese text is drawn with a Japanese font (" + families + ")");
    }
    if (captureDirectory) {
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(join(resolve(captureDirectory), "ja-settings.png"),
        Buffer.from(shot.data, "base64"));
    }
    await press(client, "Escape");

    // Russian: the first paint, the strings, and Cyrillic drawn by a font that
    // has it (the bundled IBM Plex files are Latin only).
    await client.send("Page.navigate", { url: origin + "/reader.html?lang=ru" });
    await waitFor(client, 'window.__posted && window.__posted.indexOf("ready") >= 0',
      "the reader to report ready in Russian");
    const russian = await client.evaluate(`({
      lang: document.documentElement.lang,
      title: document.getElementById("stateTitle").textContent,
      button: document.getElementById("stateOpenButton").textContent.trim()
    })`);
    check(russian.lang === "ru" && russian.title === "Читайте Markdown без редактора." &&
      russian.button === "Открыть файл Markdown",
      "reader.html?lang=ru starts in Russian " + JSON.stringify(russian));
    await deliver({ type: "host", copySource: true, tabs: true,
      language: "system", systemLanguage: "ru-RU" });
    await deliver({
      type: "document", tabId: 1, theme: "light", fileName: "viewer.md",
      path: "/fixtures/viewer.md", documentBaseUrl: "https://d1.doc.leanmark.invalid/",
      sourceBytes: 1014, hasMermaid: true, html: DOCUMENT_HTML,
    });
    await waitFor(client, 'document.documentElement.dataset.renderState === "ready"',
      "the document to render in Russian");
    language = await client.evaluate(READ_LANGUAGE);
    check(language.lang === "ru" && language.settings === "Настройки" &&
      language.open === "Открыть" && language.find === "Найти" &&
      /Отслеживание изменений/.test(language.meta) && language.theme === "Светлая" &&
      /Копировать весь документ/.test(language.copyTitle) &&
      /Копировать этот раздел/.test(language.section) && language.checked === "system",
      "a ru-RU system shows the interface in Russian " + JSON.stringify(language));
    await deliver({ type: "status", tone: "warning",
      message: "Absolute local links are blocked for safety." });
    check(await client.evaluate('document.getElementById("statusToast").textContent') ===
      "Из соображений безопасности абсолютные локальные ссылки заблокированы.",
      "a host message is shown in Russian");
    await clickSelector(client, "#settingsButton");
    await clearPosted();
    await clickSelector(client, '#settingsPanel input[name="settings-language"][value="ru"]');
    language = await client.evaluate(READ_LANGUAGE);
    check(JSON.stringify(await posted()) === JSON.stringify(["language|ru"]) &&
      language.settings === "Настройки" && language.checked === "ru",
      "choosing Русский keeps Russian and asks the host to save it");
    check(await client.evaluate(
      'Array.from(document.querySelectorAll("#shortcutList h4")).map(function (h) { return h.textContent; }).indexOf("Просмотр") >= 0'),
      "the shortcut list is in Russian");
    check(await client.evaluate(
      'Array.from(document.querySelectorAll("#shortcutList kbd, #shortcutList span, #shortcutList dd")).some(function (n) { return n.textContent === "от Ctrl+1 до Ctrl+8"; })'),
      "the tab range is written as a phrase in Russian");
    {
      // Russian is the longest language: nothing in the settings panel or the
      // toolbar may be wider than the space it has.
      const clipped = await client.evaluate(`(function () {
        var bad = [];
        document.querySelectorAll("#settingsPanel *, .chrome button, .chrome label").forEach(function (node) {
          if (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1 &&
              getComputedStyle(node).overflow !== "visible") {
            bad.push((node.id || node.className || node.tagName) + " " + node.scrollWidth + ">" + node.clientWidth);
          }
        });
        return bad;
      }())`);
      check(clipped.length === 0, "no Russian text is clipped in the settings panel or the toolbar " +
        JSON.stringify(clipped));
      const rows = await client.evaluate(`Array.from(document.querySelectorAll(".shortcut-row")).filter(
        function (row) { return row.scrollWidth > row.clientWidth + 1; }).map(function (row) {
        return row.textContent; })`);
      check(rows.length === 0 && await client.evaluate(
        "document.getElementById('settingsPanel').scrollWidth <= document.getElementById('settingsPanel').clientWidth + 1"),
        "no Russian shortcut row is wider than the settings panel " + JSON.stringify(rows));
    }
    if (process.platform === "win32") {
      const { root } = await client.send("DOM.getDocument", { depth: 0 });
      const { nodeId } = await client.send("DOM.querySelector",
        { nodeId: root.nodeId, selector: "#settingsTitle" });
      await client.send("DOM.enable");
      await client.send("CSS.enable");
      const { fonts } = await client.send("CSS.getPlatformFontsForNode", { nodeId });
      const families = fonts.map((font) => font.familyName).join(", ");
      check(/Segoe UI|Arial|Tahoma|Calibri/i.test(families) && !/IBM Plex/i.test(families),
        "Russian text is drawn with a system font that has Cyrillic (" + families + ")");
    }
    if (captureDirectory) {
      const shot = await client.send("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(join(resolve(captureDirectory), "ru-settings.png"),
        Buffer.from(shot.data, "base64"));
    }
    await press(client, "Escape");

    await checkCallouts(client, origin);
    await checkFootnotes(client, origin);
    await checkCodeColours(client, origin);
    await checkCodeCopy(client, origin);
    await checkFileDrop(client, origin);
    await checkUpdateCheck(client, origin);
    await checkPlaces(client, origin);

    check(consoleErrors.length === 0,
      "the page threw no exceptions" +
      (consoleErrors.length ? ": " + consoleErrors.join("; ") : ""));
  } finally {
    if (client) {
      client.close();
    }
    browser.kill();
    server.close();
    await delay(200);
    await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

run().then(() => {
  console.log("LeanMark reader browser checks passed.");
  process.exit(0);
}, (error) => {
  console.error("FAIL " + error.message);
  process.exit(1);
});
