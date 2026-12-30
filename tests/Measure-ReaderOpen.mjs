#!/usr/bin/env node

// Times the shared reader page opening a document, for one or more builds of
// the reader assets, in one headless Chrome or Edge. Builds take turns and the
// order flips every round. Each sample is a new page, so nothing is reused
// but the browser process.
//
// Usage: node tests/Measure-ReaderOpen.mjs
//          --build <label>=<staged assets dir> [--build ...]
//          --document <label>=<message.json> [--document ...]
//          [--rounds 10] [--throttle 1] [--place <v1;...>|middle] [--browser <exe>]
//          [--output <report.json>] [--summary <report.md>]
//
// With --place middle, the last build first opens each document, scrolls to
// its middle and says what it would save; every sample then opens with that
// remembered place. A build that knows no places ignores it.
//
// A message file holds the "html", "hasMermaid" and "sourceBytes" fields a
// native host sends, as tests/RenderMessage.cpp writes them.
//
// Per sample, from the moment the host's document message reaches the page:
//   script    until the page has handled the message
//   shown     until the frame with the document has been produced
//   complete  until diagrams, math and code colours are done and drawn
// and from the browser's own counters over the same time: layouts, style
// passes, and the milliseconds of layout, style and script. Counts do not
// depend on the machine's load; times do.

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

function values(name) {
  const found = [];
  process.argv.forEach((entry, index) => {
    if (entry === name) {
      if (!process.argv[index + 1]) {
        throw new Error(name + " requires a value.");
      }
      found.push(process.argv[index + 1]);
    }
  });
  return found;
}

function pairs(name) {
  return values(name).map((entry) => {
    const at = entry.indexOf("=");
    if (at < 1) {
      throw new Error("Use label=path for " + name + ": " + entry);
    }
    return { label: entry.slice(0, at), path: resolve(entry.slice(at + 1)) };
  });
}

async function findBrowser() {
  const candidates = values("--browser").concat([
    "/usr/bin/google-chrome",
    "/usr/bin/microsoft-edge",
    "/usr/bin/chromium",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ]);
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try the next known browser location.
    }
  }
  throw new Error("No supported browser was found.");
}

// Every build and document is read once and served from memory.
async function serve(builds, documents) {
  const files = new Map();
  for (const document of documents) {
    files.set("/document/" + document.label, {
      // A script, because the page's policy lets it load nothing else.
      type: MIME_TYPES.get(".js"),
      body: "window.__message = " + await fs.readFile(document.path, "utf8") + ";",
    });
  }
  const roots = new Map(builds.map((build) => [build.host, build.path]));
  const server = createServer(async (request, response) => {
    const url = new URL(request.url || "/", "http://127.0.0.1/");
    const host = String(request.headers.host || "").split(":")[0];
    const key = host + url.pathname;
    try {
      let file = files.get(url.pathname) || files.get(key);
      if (!file) {
        const root = roots.get(host);
        const candidate = resolve(root, "." + decodeURIComponent(url.pathname));
        if (!candidate.startsWith(root + sep)) {
          throw new Error("outside the assets");
        }
        file = {
          type: MIME_TYPES.get(extname(candidate)) || "application/octet-stream",
          body: await fs.readFile(candidate),
        };
        files.set(key, file);
      }
      response.writeHead(200, { "Cache-Control": "no-store", "Content-Type": file.type });
      response.end(file.body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

class Cdp {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      const pending = this.pending.get(message.id);
      if (pending) {
        this.pending.delete(message.id);
        if (message.error) {
          pending.reject(new Error(JSON.stringify(message.error)));
        } else {
          pending.resolve(message.result);
        }
      }
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((open, failed) => {
      socket.addEventListener("open", open, { once: true });
      socket.addEventListener("error", () =>
        failed(new Error("DevTools connection failed.")), { once: true });
    });
    return new Cdp(socket);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveResult, reject) => {
      this.pending.set(id, { resolve: resolveResult, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise: true,
    });
    if (result.exceptionDetails) {
      throw new Error("Page expression failed: " + JSON.stringify(result.exceptionDetails));
    }
    return result.result.value;
  }

  async metrics() {
    const { metrics } = await this.send("Performance.getMetrics");
    return Object.fromEntries(metrics.map((entry) => [entry.name, entry.value]));
  }
}

const OPEN = (label, place) => `(async function () {
  await new Promise(function (loaded, failed) {
    var script = document.createElement("script");
    script.src = "/document/${label}";
    script.onload = loaded;
    script.onerror = failed;
    document.head.append(script);
  });
  var message = window.__message;
  message.type = "document";
  message.path = "/measured/${label}.md";
  message.fileName = "${label}.md";
  message.theme = "light";
  message.placeKey = "00000000000000aa";
  message.place = ${JSON.stringify(place)};
  await document.fonts.ready;
  window.__open = function () {
    return new Promise(function (resolve) {
      var root = document.documentElement;
      var start = performance.now();
      window.LeanMarkHost.receive(message);
      var script = performance.now() - start;
      var shown = 0;
      function done() {
        return root.dataset.renderState === "ready" &&
          root.dataset.codeState !== "loading" && root.dataset.mathState !== "loading";
      }
      function frame() {
        requestAnimationFrame(function () {
          var channel = new MessageChannel();
          channel.port1.onmessage = function () {
            if (!shown) {
              shown = performance.now() - start;
            }
            if (!done()) {
              frame();
              return;
            }
            // One more frame, so what finished last is drawn too.
            requestAnimationFrame(function () {
              channel.port1.onmessage = function () {
                resolve({ script: script, shown: shown, complete: performance.now() - start });
              };
              channel.port2.postMessage(0);
            });
          };
          channel.port2.postMessage(0);
        });
      }
      frame();
    });
  };
  return true;
}())`;

async function sample(browser, port, build, document, throttle, place, record = false) {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
  const page = await Cdp.connect(browser.endpoint.replace(/\/browser\/.*$/, "/page/" + targetId));
  try {
    await page.send("Emulation.setDeviceMetricsOverride", {
      width: 1120, height: 780, deviceScaleFactor: 1, mobile: false,
    });
    await page.send("Page.enable");
    await page.send("Performance.enable", { timeDomain: "timeTicks" });
    if (throttle > 1) {
      await page.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    }
    await page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "window.chrome = window.chrome || {}; window.chrome.webview = " +
        "{ postMessage: function (text) { (window.__posts = window.__posts || []).push(text); }, addEventListener: function () {} };",
    });
    await page.send("Page.navigate", { url: `http://${build.host}:${port}/reader.html` });
    for (let waited = 0; ; waited += 1) {
      if (await page.evaluate("document.readyState === 'complete' && !!window.LeanMarkHost")) {
        break;
      }
      if (waited > 400) {
        throw new Error("The reader page did not load for " + build.label);
      }
      await delay(20);
    }
    await page.evaluate("window.LeanMarkHost.receive({ type: 'host', copySource: true, " +
      "copyText: true, tabs: false, zoom: 100, width: 'narrow', version: '1.0.0' })");
    await page.evaluate(OPEN(document.label, place));
    await page.send("HeapProfiler.collectGarbage");
    const before = await page.metrics();
    const times = await page.evaluate("window.__open()");
    const after = await page.metrics();
    const position = await page.evaluate("Math.round(window.scrollY)");
    await page.send("HeapProfiler.collectGarbage");
    if (record) {
      await page.evaluate("window.scrollTo(0, document.documentElement.scrollHeight / 2)");
      await delay(1500);
      const saved = await page.evaluate("(window.__posts || []).filter(function (text) " +
        "{ return String(text).startsWith('place|'); }).pop() || ''");
      return saved.split("|")[2] || "";
    }
    const settled = await page.metrics();
    const span = (name) => after[name] - before[name];
    return {
      build: build.label,
      document: document.label,
      ...times,
      layouts: span("LayoutCount"),
      styles: span("RecalcStyleCount"),
      layoutMs: span("LayoutDuration") * 1000,
      styleMs: span("RecalcStyleDuration") * 1000,
      scriptMs: span("ScriptDuration") * 1000,
      taskMs: span("TaskDuration") * 1000,
      nodes: settled.Nodes,
      heapKiB: settled.JSHeapUsedSize / 1024,
      position,
    };
  } finally {
    page.socket.close();
    await browser.send("Target.closeTarget", { targetId });
  }
}

function median(numbers) {
  const sorted = numbers.slice().sort((left, right) => left - right);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

async function main() {
  const builds = pairs("--build").map((build, index) =>
    ({ ...build, host: "b" + index + ".localhost" }));
  const documents = pairs("--document");
  if (!builds.length || !documents.length) {
    throw new Error("Give at least one --build and one --document.");
  }
  const rounds = Number(values("--rounds")[0] || 10);
  const throttle = Number(values("--throttle")[0] || 1);
  const place = values("--place")[0] || "";
  const server = await serve(builds, documents);
  const profile = await fs.mkdtemp(join(tmpdir(), "leanmark-measure-"));
  const child = spawn(await findBrowser(), [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
    "--disable-background-networking", "--disable-component-update", "--disable-sync",
    "--disable-extensions", "--js-flags=--expose-gc", "--remote-debugging-port=0",
    "--disable-features=IsolateOrigins,LocalNetworkAccessChecks",
    "--user-data-dir=" + profile, "about:blank",
  ], { stdio: "ignore" });
  const samples = [];
  try {
    let lines = null;
    for (let waited = 0; !lines; waited += 1) {
      try {
        const text = await fs.readFile(join(profile, "DevToolsActivePort"), "utf8");
        lines = text.includes("/devtools/") ? text.split(/\r?\n/) : null;
      } catch {
        // The browser has not written its port yet.
      }
      if (!lines) {
        if (waited > 300) {
          throw new Error("The browser did not start.");
        }
        await delay(100);
      }
    }
    const endpoint = "ws://127.0.0.1:" + lines[0] + lines[1];
    const browser = await Cdp.connect(endpoint);
    browser.endpoint = endpoint;
    const placeIn = {};
    for (const document of documents) {
      placeIn[document.label] = place !== "middle" ? place
        : await sample(browser, server.address().port, builds[builds.length - 1], document, 1, "", true);
      if (place === "middle" && !placeIn[document.label]) {
        throw new Error("The last build saved no place for " + document.label);
      }
    }
    for (let round = 0; round <= rounds; round += 1) {
      const order = round % 2 ? builds.slice().reverse() : builds;
      for (const document of documents) {
        for (const build of order) {
          const result = await sample(browser, server.address().port, build, document, throttle,
            placeIn[document.label]);
          // Round 0 warms the browser up and is not counted.
          if (round > 0) {
            samples.push({ round, ...result });
          }
        }
      }
    }
    browser.socket.close();
  } finally {
    child.kill();
    server.close();
    await delay(500);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }

  const columns = [
    ["script", 1], ["shown", 1], ["complete", 1], ["layouts", 0], ["styles", 0],
    ["layoutMs", 1], ["styleMs", 1], ["scriptMs", 1], ["taskMs", 1], ["nodes", 0],
    ["heapKiB", 0], ["position", 0],
  ];
  const lines = [];
  for (const document of documents) {
    lines.push(`### ${document.label}: median of ${rounds} opens` +
      (throttle > 1 ? `, CPU slowed ${throttle} times` : "") + " (range)", "");
    lines.push("| Build | " + columns.map(([name]) => name).join(" | ") + " |");
    lines.push("| --- |" + columns.map(() => " ---: |").join(""));
    for (const build of builds) {
      const own = samples.filter((entry) =>
        entry.build === build.label && entry.document === document.label);
      lines.push(`| ${build.label} | ` + columns.map(([name, digits]) => {
        const numbers = own.map((entry) => entry[name]);
        const low = Math.min(...numbers).toFixed(digits);
        const high = Math.max(...numbers).toFixed(digits);
        const middle = median(numbers).toFixed(digits);
        return low === high ? middle : `${middle} (${low} to ${high})`;
      }).join(" | ") + " |");
    }
    lines.push("");
  }
  console.log(lines.join("\n"));
  for (const [name, text] of [["--output", JSON.stringify({ rounds, throttle, samples }, null, 1)],
    ["--summary", lines.join("\n") + "\n"]]) {
    if (values(name)[0]) {
      await fs.writeFile(values(name)[0], text, { flag: name === "--summary" ? "a" : "w" });
    }
  }
}

main().catch((error) => {
  console.error(error.stack || String(error));
  process.exitCode = 1;
});
