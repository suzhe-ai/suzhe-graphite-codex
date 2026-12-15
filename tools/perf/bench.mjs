#!/usr/bin/env node
import http from "node:http";

const port = Number(process.env.CODEX_GRAPHITE_CDP_PORT || 9335);

const getJson = (p) =>
  new Promise((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port, path: p, timeout: 3000 }, (res) => {
        let d = "";
        res.on("data", (c) => (d += c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(d));
          } catch (err) {
            reject(err);
          }
        });
      })
      .on("error", reject);
  });

const list = await getJson("/json/list");
const page = list.find((t) => t.type === "page" && /^app:\/\/-\/index\.html/i.test(t.url));
if (!page) {
  console.error("[bench] Main Codex page not found on 127.0.0.1:" + port);
  process.exit(1);
}

const u = new URL(page.webSocketDebuggerUrl);
const ws = new WebSocket(`ws://127.0.0.1:${port}${u.pathname}${u.search}`);
let id = 0;
const pending = new Map();
const traceEvents = [];
let traceDone = null;

ws.addEventListener("message", (event) => {
  const msg = JSON.parse(typeof event.data === "string" ? event.data : Buffer.from(event.data).toString("utf8"));
  if (msg.id && pending.has(msg.id)) {
    const entry = pending.get(msg.id);
    pending.delete(msg.id);
    clearTimeout(entry.timer);
    entry.resolve(msg);
  }
  if (msg.method === "Tracing.dataCollected" && msg.params && Array.isArray(msg.params.value)) {
    traceEvents.push(...msg.params.value);
  }
  if (msg.method === "Tracing.tracingComplete" && traceDone) {
    traceDone();
  }
});

await new Promise((resolve, reject) => {
  ws.addEventListener("open", resolve, { once: true });
  ws.addEventListener("error", reject, { once: true });
});

const send = (method, params = {}, timeoutMs = 10000) =>
  new Promise((resolve, reject) => {
    const i = ++id;
    const timer = setTimeout(() => {
      pending.delete(i);
      reject(new Error(`CDP timeout: ${method}`));
    }, timeoutMs);
    pending.set(i, { resolve, reject, timer });
    ws.send(JSON.stringify({ id: i, method, params }));
  });

const evaluate = async (expression) => {
  const res = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  return res && res.result && res.result.result ? res.result.result.value : null;
};

const wasHidden = await evaluate(`document.visibilityState === "hidden"`);
if (wasHidden) {
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
}

const insertionMs = await evaluate(`(() => {
  const isVis = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 100 && r.height > 40;
  };
  const pickVis = (root, sel) => {
    const list = root.querySelectorAll(sel);
    for (const el of list) {
      if (isVis(el)) return el;
    }
    return list[0] || null;
  };
  const activePage = pickVis(document, '[data-app-shell-active-page="true"]') || pickVis(document, '[data-app-shell-main-pane="true"]') || document;
  const run = (parent) => {
    if (!parent) return null;
    const samples = [];
    for (let i = 0; i < 7; i++) {
      const node = document.createElement("div");
      node.setAttribute("data-cdx-bench", "1");
      const start = performance.now();
      parent.appendChild(node);
      void getComputedStyle(node).color;
      samples.push(performance.now() - start);
      node.remove();
      void getComputedStyle(document.body).color;
    }
    samples.sort((a, b) => a - b);
    return Number(samples[3].toFixed(2));
  };
  const mds = Array.from(activePage.querySelectorAll(".MarkdownRoot-rZKhxa")).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 80 && r.height > 0;
  });
  const tl =
    pickVis(activePage, "[data-turn-transcript]") ||
    pickVis(activePage, "[data-rail-chat-transcript]") ||
    pickVis(activePage, "[data-app-action-timeline-scroll], .thread-scroll-container");
  return {
    body: run(document.body),
    sidebar: run(document.querySelector("[data-sidebar-navigation-root]") || document.querySelector("aside.app-shell-left-panel")),
    mainPane: run(pickVis(document, '[data-app-shell-main-pane="true"]')),
    timeline: run(tl),
    markdown: run(mds.length ? mds[mds.length - 1] : null),
    composer: run(pickVis(activePage, "[data-composer-body]"))
  };
})()`);

const audit = await evaluate(`(() => {
  const perf = window.__cdxPerfStats || {};
  let activeBlurs = 0;
  for (const el of document.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const bf = getComputedStyle(el).backdropFilter;
    if (bf && bf !== "none") activeBlurs++;
  }
  const rail = document.querySelector(".cd-rail");
  return {
    rev: window.__suzheCodexGraphiteJsRev || "",
    elements: document.getElementsByTagName("*").length,
    styleSheets: document.styleSheets.length,
    hasSelfClean: typeof window.__cdxSelfClean === "function",
    singlebar: document.documentElement.getAttribute("data-cd-singlebar"),
    inputMode: document.documentElement.getAttribute("data-cd-input"),
    focusRulesParked: perf.focusRulesParked || 0,
    globalInvalidatorsParked: perf.globalInvalidatorsParked || 0,
    rtlRulesParked: perf.rtlRulesParked || 0,
    animTimelineParked: perf.animTimelineParked || 0,
    backdropBlurStripped: perf.backdropBlurStripped || 0,
    isRulesOptimized: perf.isRulesOptimized || 0,
    sheetsScanned: perf.sheetsScanned || 0,
    asyncImagesMarked: perf.asyncImagesMarked || 0,
    spriteSheetsLoaded: window.__cdDots ? window.__cdDots.sheets() : 0,
    activeBlurs,
    cdInlineVarsOnBody: [...document.body.style].filter((p) => p.startsWith("--cd-")).length,
    cdInlineVarsOnRoot: [...document.documentElement.style].filter((p) => p.startsWith("--cd-")).length,
    railAbsent: !rail,
    officialQuotaBtn: Boolean(document.querySelector('.app-shell-left-panel button[aria-label="Usage"]')),
    visibility: document.visibilityState
  };
})()`);

await send("Performance.enable").catch(() => {});
const perfMetricsRes = await send("Performance.getMetrics").catch(() => null);
const metricsMap = {};
for (const m of (perfMetricsRes && perfMetricsRes.result && perfMetricsRes.result.metrics) || []) {
  metricsMap[m.name] = m.value;
}
const memory = {
  jsHeapUsedMB: Number(((metricsMap.JSHeapUsedSize || 0) / 1048576).toFixed(2)),
  jsHeapTotalMB: Number(((metricsMap.JSHeapTotalSize || 0) / 1048576).toFixed(2)),
  nodes: metricsMap.Nodes || 0,
  jsEventListeners: metricsMap.JSEventListeners || 0,
  documents: metricsMap.Documents || 0
};

const traceDurationMs = 2500;
const finished = new Promise((resolve) => {
  traceDone = resolve;
});
await send("Tracing.start", {
  transferMode: "ReportEvents",
  traceConfig: { includedCategories: ["toplevel", "devtools.timeline"] }
});
await new Promise((r) => setTimeout(r, traceDurationMs));
await send("Tracing.end");
await finished;

const recalcs = traceEvents.filter((e) => e.name === "UpdateLayoutTree" && e.ph === "X");
const idle = {
  windowMs: traceDurationMs,
  recalcCount: recalcs.length,
  recalcTotalMs: Number((recalcs.reduce((a, e) => a + (e.dur || 0), 0) / 1000).toFixed(1)),
  largestRecalcElements: Math.max(0, ...recalcs.map((e) => (e.args && e.args.elementCount) || 0))
};

const report = { capturedAt: new Date().toISOString(), insertionMs, audit, memory, idle };
console.log(JSON.stringify(report, null, 2));

const warnings = [];
if (!audit || !audit.hasSelfClean) warnings.push("window.__cdxSelfClean missing");
if (audit.activeBlurs > 0) warnings.push(`${audit.activeBlurs} active backdrop-filter: blur() elements`);
if (audit.cdInlineVarsOnBody > 0 || audit.cdInlineVarsOnRoot > 0) {
  warnings.push(`theme wrote inline --cd-* variables to body/html`);
}
if (audit.focusRulesParked < 10) warnings.push(`only ${audit.focusRulesParked} focus-visible :has() rules parked`);
if (audit.spriteSheetsLoaded > 0) {
  warnings.push(`expected 0 custom sprite sheets (native status machine), got ${audit.spriteSheetsLoaded}`);
}
for (const [where, ms] of Object.entries(insertionMs || {})) {
  if (ms !== null && ms > 8) warnings.push(`insertion into ${where} took ${ms}ms (budget 8ms)`);
}
if (idle.largestRecalcElements > 500) warnings.push(`idle recalc touched ${idle.largestRecalcElements} elements (budget 500)`);

if (wasHidden) {
  await send("Emulation.setFocusEmulationEnabled", { enabled: false }).catch(() => {});
}
ws.close();
if (warnings.length) {
  console.error("\n[bench] FAIL:\n- " + warnings.join("\n- "));
  process.exit(1);
}
console.log("\n[bench] PASS — all listed-company performance budgets met.");
