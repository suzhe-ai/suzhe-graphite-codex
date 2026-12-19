#!/usr/bin/env node
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const SCROLLBAR_AUDIT_EXPR = `(() => {
  const isVis = (el, minH = 40) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 100 && r.height >= minH;
  };
  const pickVis = (root, sel, minH = 40) => {
    const list = root.querySelectorAll(sel);
    for (const el of list) {
      if (isVis(el, minH)) return el;
    }
    return null;
  };
  const isPaintedColor = (c) => {
    if (!c || c === "transparent" || c === "none") return false;
    const m = c.match(/rgba?\\(\\s*[\\d.]+\\s*,\\s*[\\d.]+\\s*,\\s*[\\d.]+(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i);
    if (m) return m[1] === undefined ? true : parseFloat(m[1]) > 0.01;
    const m2 = c.match(/\\/\\s*([\\d.]+)(%?)\\s*\\)/);
    if (m2) return (m2[2] === "%" ? parseFloat(m2[1]) / 100 : parseFloat(m2[1])) > 0.01;
    return true;
  };
  const firstCssToken = (s) => {
    const str = String(s || "").trim();
    let depth = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "(") depth++;
      else if (ch === ")" && depth > 0) depth--;
      else if (/\\s/.test(ch) && depth === 0) return str.slice(0, i);
    }
    return str;
  };
  const parseBgWidthPx = (bgSize, boxW) => {
    const tok = firstCssToken(bgSize);
    if (!tok || /^(auto|cover|contain)$/i.test(tok)) return boxW;
    const calcM = tok.match(/^calc\\(\\s*([\\d.]+)%\\s*([+-])\\s*([\\d.]+)px\\s*\\)$/i);
    if (calcM) {
      const base = boxW * (parseFloat(calcM[1]) / 100);
      const delta = parseFloat(calcM[3]);
      return calcM[2] === "-" ? base - delta : base + delta;
    }
    const pctM = tok.match(/^([\\d.]+)%$/);
    if (pctM) return boxW * (parseFloat(pctM[1]) / 100);
    const pxM = tok.match(/^([\\d.]+)px$/i);
    if (pxM) return parseFloat(pxM[1]);
    return boxW;
  };
  const isBgAnchoredAwayFromTrack = (bgPos, isRtl) => {
    const xTok = firstCssToken(bgPos).toLowerCase();
    if (!isRtl) return xTok === "0px" || xTok === "0%" || xTok === "0" || xTok === "left";
    return xTok === "100%" || xTok === "right";
  };
  const describeEl = (el) => {
    const tag = (el.tagName || "el").toLowerCase();
    if (el.hasAttribute && el.hasAttribute("data-thread-scroll-footer")) return "[data-thread-scroll-footer]";
    if (el.hasAttribute && el.hasAttribute("data-app-shell-fade")) return '[data-app-shell-fade="true"]';
    const cls = typeof el.className === "string" ? el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "";
    return cls ? tag + "." + cls : tag;
  };

  const activePage =
    pickVis(document, '[data-app-shell-active-page="true"]') ||
    pickVis(document, '[data-app-shell-main-pane="true"]') ||
    document;
  const sc = pickVis(activePage, "[data-app-action-timeline-scroll], .thread-scroll-container");
  if (!sc) {
    return {
      present: false,
      skippedReason: "no-visible-timeline-scroll",
      issues: []
    };
  }

  const scRect = sc.getBoundingClientRect();
  const scStyle = getComputedStyle(sc);
  const dir = scStyle.direction || getComputedStyle(document.documentElement).direction || "ltr";
  const isRtl = dir === "rtl";
  const gutterBoth = /both-edges/i.test(scStyle.scrollbarGutter || "");
  const rawDelta = Math.max(0, (sc.offsetWidth || 0) - (sc.clientWidth || 0));
  const trackWidth = gutterBoth ? Math.round(rawDelta / 2) : rawDelta;
  const minClearance = Math.max(trackWidth, 10);
  const issues = [];

  const trackGapOf = (r) => (isRtl ? r.left - scRect.left : scRect.right - r.right);

  const checkElementPaint = (el, label) => {
    if (!el || !el.isConnected) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    if (r.bottom <= scRect.top + 1 || r.top >= scRect.bottom - 1) return null;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) <= 0.01) return null;
    const boxGap = trackGapOf(r);
    if (boxGap >= minClearance - 0.5) {
      return { label, boxGap: Number(boxGap.toFixed(1)), effectiveClearance: Number(boxGap.toFixed(1)), occluded: false };
    }
    const solidBg = isPaintedColor(cs.backgroundColor);
    const hasBgImg = Boolean(cs.backgroundImage && cs.backgroundImage !== "none");
    if (!solidBg && !hasBgImg) {
      return { label, boxGap: Number(boxGap.toFixed(1)), effectiveClearance: null, transparent: true, occluded: false };
    }
    if (solidBg) {
      issues.push(label + " paints solid backgroundColor (" + cs.backgroundColor + ") across scrollbar track (gap=" + boxGap.toFixed(1) + "px < " + minClearance + "px)");
      return { label, boxGap: Number(boxGap.toFixed(1)), effectiveClearance: Number(boxGap.toFixed(1)), occluded: true };
    }
    const repeat = (cs.backgroundRepeat || "").toLowerCase();
    const repeatsX = repeat === "repeat" || repeat === "repeat-x" || repeat.startsWith("repeat ");
    const bgW = parseBgWidthPx(cs.backgroundSize, r.width);
    const anchoredOk = isBgAnchoredAwayFromTrack(cs.backgroundPosition, isRtl);
    const effective = !repeatsX && anchoredOk ? boxGap + Math.max(0, r.width - bgW) : boxGap;
    const occluded = effective < minClearance - 0.5;
    if (occluded) {
      issues.push(label + " backgroundImage intrudes into scrollbar track (clearance=" + effective.toFixed(1) + "px < " + minClearance + "px, size=" + cs.backgroundSize + ", pos=" + cs.backgroundPosition + ")");
    }
    return { label, boxGap: Number(boxGap.toFixed(1)), effectiveClearance: Number(effective.toFixed(1)), occluded };
  };

  const checkPseudo = (el, pseudo, label) => {
    if (!el || !el.isConnected) return null;
    const ps = getComputedStyle(el, pseudo);
    if (!ps || !ps.content || ps.content === "none" || ps.content === "normal") return null;
    if (ps.display === "none" || ps.visibility === "hidden" || parseFloat(ps.opacity) <= 0.01) return null;
    const h = parseFloat(ps.height);
    if (Number.isFinite(h) && h <= 0) return null;
    const painted = isPaintedColor(ps.backgroundColor) || Boolean(ps.backgroundImage && ps.backgroundImage !== "none");
    if (!painted) return null;
    const er = el.getBoundingClientRect();
    const boxGap = trackGapOf(er);
    let edgeInset = 0;
    const trackSideProp = isRtl ? ps.left : ps.right;
    const oppSideProp = isRtl ? ps.right : ps.left;
    const parsedEdge = parseFloat(trackSideProp);
    if (trackSideProp && trackSideProp !== "auto" && Number.isFinite(parsedEdge)) {
      edgeInset = parsedEdge;
    } else {
      const opp = parseFloat(oppSideProp);
      const pw = parseFloat(ps.width);
      if (Number.isFinite(opp) && Number.isFinite(pw)) {
        edgeInset = er.width - (opp + pw);
      }
    }
    const clearance = boxGap + edgeInset;
    const occluded = clearance < minClearance - 0.5;
    if (occluded) {
      issues.push(label + " intrudes into scrollbar track (clearance=" + clearance.toFixed(1) + "px < " + minClearance + "px)");
    }
    return { label, clearance: Number(clearance.toFixed(1)), occluded };
  };

  const footer = pickVis(sc, "[data-thread-scroll-footer]", 20) || pickVis(activePage, "[data-thread-scroll-footer]", 20);
  const footerWrap =
    footer && footer.parentElement && footer.parentElement !== sc && footer.parentElement !== sc.parentElement
      ? footer.parentElement
      : null;
  const topFade = pickVis(activePage, '[data-app-shell-fade="true"]', 4);

  const checked = new Set();
  const footerWrapResult = footerWrap ? (checked.add(footerWrap), checkElementPaint(footerWrap, "footerWrap(" + describeEl(footerWrap) + ")")) : null;
  const footerResult = footer ? (checked.add(footer), checkElementPaint(footer, "[data-thread-scroll-footer]")) : null;
  const footerBeforeResult = footer ? checkPseudo(footer, "::before", "[data-thread-scroll-footer]::before") : null;
  const footerAfterResult = footer ? checkPseudo(footer, "::after", "[data-thread-scroll-footer]::after") : null;
  const composerBox = footer
    ? pickVis(footer, "[data-composer-layout]", 20) || pickVis(footer, '[data-composer-placement="thread"]', 20)
    : null;
  const composerResult = composerBox ? (checked.add(composerBox), checkElementPaint(composerBox, "composer(" + describeEl(composerBox) + ")")) : null;
  const topFadeResult = topFade ? (checked.add(topFade), checkElementPaint(topFade, '[data-app-shell-fade="true"]')) : null;

  let extraOverlaysChecked = 0;
  const scanRoots = [sc];
  if (sc.parentElement && sc.parentElement !== document.body && sc.parentElement !== document.documentElement) {
    scanRoots.push(sc.parentElement);
  }
  const seen = new Set();
  for (const root of scanRoots) {
    for (const el of root.querySelectorAll("*")) {
      if (el === sc || checked.has(el) || seen.has(el)) continue;
      seen.add(el);
      const isDescendant = sc.contains(el);
      const isFollowingSibling = !isDescendant && Boolean(sc.compareDocumentPosition(el) & 4);
      if (!isDescendant && !isFollowingSibling) continue;
      const cs = getComputedStyle(el);
      if (cs.position !== "absolute" && cs.position !== "fixed" && cs.position !== "sticky") continue;
      const z = parseInt(cs.zIndex, 10);
      if (Number.isFinite(z) && z < 0) continue;
      extraOverlaysChecked++;
      checkElementPaint(el, "overlay(" + describeEl(el) + ")");
    }
  }

  return {
    present: true,
    dir,
    trackWidth,
    gutterBoth,
    minClearance,
    footerWrap: footerWrapResult,
    footer: footerResult,
    footerBefore: footerBeforeResult,
    footerAfter: footerAfterResult,
    composer: composerResult,
    topFade: topFadeResult,
    extraOverlaysChecked,
    issues
  };
})()`;

export const collectBenchWarnings = ({ insertionMs, audit, idle, scrollbarLane }) => {
  const warnings = [];
  if (!audit || !audit.hasSelfClean) warnings.push("window.__cdxSelfClean missing");
  if (audit && audit.activeBlurs > 0) warnings.push(`${audit.activeBlurs} active backdrop-filter: blur() elements`);
  if (audit && (audit.cdInlineVarsOnBody > 0 || audit.cdInlineVarsOnRoot > 0)) {
    warnings.push(`theme wrote inline --cd-* variables to body/html`);
  }
  if (audit && audit.focusRulesParked < 10) warnings.push(`only ${audit.focusRulesParked} focus-visible :has() rules parked`);
  if (audit && audit.spriteSheetsLoaded > 0) {
    warnings.push(`expected 0 custom sprite sheets (native status machine), got ${audit.spriteSheetsLoaded}`);
  }
  for (const [where, ms] of Object.entries(insertionMs || {})) {
    if (ms !== null && ms > 8) warnings.push(`insertion into ${where} took ${ms}ms (budget 8ms)`);
  }
  if (idle && idle.largestRecalcElements > 500) {
    warnings.push(`idle recalc touched ${idle.largestRecalcElements} elements (budget 500)`);
  }
  if (scrollbarLane && scrollbarLane.present) {
    for (const issue of scrollbarLane.issues || []) {
      warnings.push(`scrollbar lane occlusion: ${issue}`);
    }
  }
  return warnings;
};

const runCli = async () => {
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

const scrollbarLane = await evaluate(SCROLLBAR_AUDIT_EXPR);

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

const report = { capturedAt: new Date().toISOString(), insertionMs, audit, scrollbarLane, memory, idle };
console.log(JSON.stringify(report, null, 2));

const warnings = collectBenchWarnings(report);

if (wasHidden) {
  await send("Emulation.setFocusEmulationEnabled", { enabled: false }).catch(() => {});
}
ws.close();
if (warnings.length) {
  console.error("\n[bench] FAIL:\n- " + warnings.join("\n- "));
  process.exit(1);
}
console.log("\n[bench] PASS — all listed-company performance budgets met.");
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await runCli();
}
