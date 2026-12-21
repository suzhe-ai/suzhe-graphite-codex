#!/usr/bin/env node
import { execFile, execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import vm from "node:vm";

const execFileAsync = promisify(execFile);

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (!Number.isFinite(nodeMajor) || nodeMajor < 22) {
  console.error(`[suzhe-graphite-codex] Node.js 22 or newer is required (detected ${process.versions.node}).`);
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const readOption = (name) => {
  const idx = args.indexOf(name);
  if (idx < 0) return { present: false, missing: false, value: undefined };
  const next = args[idx + 1];
  if (next === undefined || next.startsWith("-")) {
    return { present: true, missing: true, value: undefined };
  }
  return { present: true, missing: false, value: next };
};

if (flag("--help") || flag("-h")) {
  console.log(
    [
      "Usage: node scripts/daemon.mjs [options]",
      "",
      "Standalone zero-dependency loopback CDP hot-injector for suzhe-graphite-codex.",
      "",
      "Options:",
      "  --keep-alive       Watch Codex CDP port & theme files continuously (default)",
      "  --once             Inject once into running Codex windows and exit",
      "  --cleanup          Unload Graphite CSS/JS from running Codex windows and exit",
      "  --port <num>       Codex CDP loopback port (default: config.json or 9335)",
      "  --no-auto-adopt    Disable automatic CDP handoff when stock Codex launches",
      "  --home <dir>       Override home directory (sandbox testing)",
      "  --user-dir <dir>   Override theme directory (default: ~/.codex/suzhe-graphite/user)",
      "  --quiet            Suppress informational logs",
      "  -h, --help         Show this help message"
    ].join("\n")
  );
  process.exit(0);
}

const homeOpt = readOption("--home");
if (homeOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --home.");
  process.exit(1);
}
const userDirOpt = readOption("--user-dir");
if (userDirOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --user-dir.");
  process.exit(1);
}
const portOpt = readOption("--port");
if (portOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --port.");
  process.exit(1);
}

const quiet = flag("--quiet");
const onceMode = flag("--once");
const cleanupMode = flag("--cleanup");
const allowAutoAdopt =
  !homeOpt.present &&
  !onceMode &&
  !cleanupMode &&
  !flag("--no-auto-adopt") &&
  process.env.CODEX_GRAPHITE_NO_AUTO_ADOPT !== "1";
const home = path.resolve(homeOpt.value || os.homedir());
const codexDir = path.join(home, ".codex");
const runtimeDir = path.join(codexDir, "suzhe-graphite");
const userDir = path.resolve(userDirOpt.value || path.join(runtimeDir, "user"));
const pidFile = path.join(runtimeDir, "daemon.pid");

const readConfiguredPort = () => {
  for (const p of [path.join(userDir, "config.json"), path.join(runtimeDir, "installed.json")]) {
    try {
      if (!fs.existsSync(p)) continue;
      const obj = JSON.parse(fs.readFileSync(p, "utf8")) || {};
      const n = Number(obj.cdpPort);
      if (Number.isInteger(n) && n >= 1024 && n <= 65535) return n;
    } catch {}
  }
  return 9335;
};

const rawPort = portOpt.present ? portOpt.value : process.env.CODEX_GRAPHITE_CDP_PORT || readConfiguredPort();
const cdpPort = Number(rawPort);
if (!Number.isInteger(cdpPort) || cdpPort < 1024 || cdpPort > 65535) {
  console.error(`[suzhe-graphite-codex] Invalid --port value: ${rawPort}`);
  process.exit(1);
}

const log = (msg) => {
  if (!quiet) console.log(`[suzhe-graphite-codex] ${msg}`);
};

const isCodexPageUrl = (rawUrl) => {
  const u = String(rawUrl || "");
  if (!u || /^devtools:\/\//i.test(u)) return false;
  if (/detached-window\.html/i.test(u)) return false;
  return /^app:\/\/-\/index\.html(?:[?#]|$)/i.test(u);
};

let lastBundleStatSig = "";
let cachedBundle = null;

const statSigOf = (p) => {
  try {
    const st = fs.statSync(p);
    return `${st.size}:${Math.trunc(st.mtimeMs)}`;
  } catch {
    return "missing";
  }
};

const readUserBundle = (forceRead = false) => {
  const cfgPath = path.join(userDir, "config.json");
  const cssPath = path.join(userDir, "custom.css");
  const jsPath = path.join(userDir, "custom.js");
  const statSig = `${statSigOf(cfgPath)}|${statSigOf(cssPath)}|${statSigOf(jsPath)}`;
  if (!forceRead && cachedBundle && statSig === lastBundleStatSig) {
    return cachedBundle;
  }
  lastBundleStatSig = statSig;

  let config = {};
  try {
    if (fs.existsSync(cfgPath)) config = JSON.parse(fs.readFileSync(cfgPath, "utf8")) || {};
  } catch {}
  if (config && config.enabled === false) {
    cachedBundle = { enabled: false, css: "", js: "", config, rev: "disabled" };
    return cachedBundle;
  }
  const modules = (config && typeof config.modules === "object" && config.modules) || {};
  const cssEnabled = modules.customCss !== false;
  const jsEnabled = modules.customJs !== false;
  let css = "";
  let js = "";
  try {
    if (cssEnabled && fs.existsSync(cssPath)) css = fs.readFileSync(cssPath, "utf8");
  } catch {}
  try {
    if (jsEnabled && fs.existsSync(jsPath)) {
      const candidate = fs.readFileSync(jsPath, "utf8");
      new vm.Script(candidate, { filename: "custom.js" });
      js = candidate;
    }
  } catch (err) {
    log(`Skipped invalid custom.js syntax: ${err.message}`);
  }
  const rev = crypto
    .createHash("sha256")
    .update(css)
    .update("\0")
    .update(js)
    .update("\0")
    .update(JSON.stringify(config))
    .digest("hex")
    .slice(0, 16);
  cachedBundle = { enabled: true, css, js, config, rev };
  return cachedBundle;
};

const buildCleanupExpression = () => `(() => {
  if (typeof window.__cdxSelfClean === "function") {
    try { window.__cdxSelfClean(); } catch {}
  }
  if (typeof window.__cdxPrebootClean === "function") {
    try { window.__cdxPrebootClean(); } catch {}
  }
  if (Array.isArray(window.__suzheCodexGraphiteCleanups)) {
    while (window.__suzheCodexGraphiteCleanups.length) {
      const fn = window.__suzheCodexGraphiteCleanups.pop();
      try { fn(); } catch {}
    }
  }
  window.__suzheCodexGraphiteCssRev = "";
  window.__suzheCodexGraphiteJsRev = "";
  const styleEl = document.getElementById("suzhe-codex-graphite-style");
  if (styleEl) styleEl.remove();
  const root = document.documentElement;
  if (root) {
    const attrs = [
      "data-cd-os",
      "data-cd-theme",
      "data-cd-input",
      "data-cd-odd-w",
      "data-cd-rail",
      "data-cd-rail-pad",
      "data-cd-singlebar",
      "data-cd-home-page",
      "data-cd-settings-page",
      "data-app-shell-sidebar-closed",
      "data-cd-window-hidden",
      "data-cd-win-unfocused",
      "data-cd-scrolling",
      "data-cd-codex-graphite"
    ];
    for (let i = 0; i < attrs.length; i++) root.removeAttribute(attrs[i]);
  }
  document.querySelectorAll('[data-cd-scrolling="1"]').forEach((el) => el.removeAttribute("data-cd-scrolling"));
  document.querySelectorAll('[data-app-shell-main-pane="true"]').forEach((mp) => mp.style.removeProperty("--cd-sidebar-w"));
  return { cleaned: true };
})()`;

const buildInjectExpression = (bundle) => {
  if (!bundle.enabled) return buildCleanupExpression();
  const cssLit = JSON.stringify(bundle.css);
  const cfgLit = JSON.stringify(bundle.config || {});
  const revLit = JSON.stringify(bundle.rev);
  const hasJs = Boolean(bundle.js && bundle.js.trim());
  const jsRunner = hasJs
    ? `const runJs = () => {
    if (window.__suzheCodexGraphiteJsRev === REV) return;
    window.__suzheCodexGraphiteJsRev = REV;
    const ctx = {
      config: CFG,
      modules: (CFG && CFG.modules) || {},
      onCleanup: (fn) => {
        if (typeof fn === "function") window.__suzheCodexGraphiteCleanups.push(fn);
      }
    };
    try {
      (function (ctx) {
${bundle.js}
      })(ctx);
    } catch (err) {
      console.error("[suzhe-graphite-codex] runtime error:", err);
    }
  };
  if (document.body) {
    runJs();
  } else {
    document.addEventListener("DOMContentLoaded", runJs, { once: true });
  }`
    : `window.__suzheCodexGraphiteJsRev = REV;`;

  const prebootRunner = hasJs
    ? `if (!window.__cdxPrebootActive && document.readyState === "loading") {
    const _pbRawAdd = EventTarget.prototype.addEventListener;
    const _pbRawRem = EventTarget.prototype.removeEventListener;
    const _pbMap = new WeakMap();
    let _pbLastEv = null;
    let _pbLastRes = false;
    const _pbUnwrap = (fn) => {
      let cur = fn;
      for (let i = 0; i < 4 && typeof cur === "function" && typeof cur.__sentry_original__ === "function" && cur.__sentry_original__ !== cur; i++) {
        cur = cur.__sentry_original__;
      }
      return cur;
    };
    const _pbDefaultPlain = (ev) => {
      if (!ev) return false;
      if (ev === _pbLastEv) return _pbLastRes;
      let res = false;
      if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const t = ev.target;
        if (t && t.closest && t.closest(".ProseMirror[contenteditable='true']")) {
          const k = ev.key || "";
          const c = ev.code || "";
          if (
            k !== "Escape" &&
            k !== "Tab" &&
            k !== "Enter" &&
            k !== "/" &&
            k !== "@" &&
            k !== "$" &&
            k !== ">" &&
            k !== ":" &&
            !k.startsWith("Arrow") &&
            c !== "Enter" &&
            c !== "NumpadEnter" &&
            c !== "Escape" &&
            c !== "Tab" &&
            !c.startsWith("Arrow")
          ) {
            res = k.length === 1 || k === "Backspace" || k === "Delete" || k === "Process" || Boolean(ev.isComposing);
          }
        }
      }
      _pbLastEv = ev;
      _pbLastRes = res;
      return res;
    };
    const _pbParseOpts = (opts) => {
      if (opts == null || typeof opts === "boolean") return { capture: Boolean(opts), once: false, simple: true };
      if (typeof opts === "object") {
        if (opts.signal || opts.passive) return { capture: Boolean(opts.capture), once: Boolean(opts.once), simple: false };
        return { capture: Boolean(opts.capture), once: Boolean(opts.once), simple: true };
      }
      return { capture: false, once: false, simple: true };
    };
    const _pbMakeBucket = (target, capture) => {
      const b = { target, capture, list: [], installed: false, dispatch: null };
      b.dispatch = function (ev) {
        if (window.__cdxPrebootActive) {
          const check = typeof window.__cdxIsPlainKey === "function" ? window.__cdxIsPlainKey : _pbDefaultPlain;
          if (check(ev)) {
            if (window.__cdxPerfStats) window.__cdxPerfStats.typingListenersGated += b.list.length;
            return;
          }
        }
        const snap = b.list.slice();
        if (!snap.length) return;
        let stoppedImm = false;
        const origStopImm = ev.stopImmediatePropagation;
        const hadOwnStopImm = Object.prototype.hasOwnProperty.call(ev, "stopImmediatePropagation");
        ev.stopImmediatePropagation = function () {
          stoppedImm = true;
          return origStopImm.call(this);
        };
        try {
          for (let i = 0; i < snap.length; i++) {
            if (stoppedImm) break;
            const it = snap[i];
            const idx = b.list.indexOf(it);
            if (idx < 0) continue;
            if (it.once) b.list.splice(idx, 1);
            try {
              it.raw.call(b.target, ev);
            } catch (err) {
              if (typeof reportError === "function") reportError(err);
            }
          }
        } finally {
          if (hadOwnStopImm) ev.stopImmediatePropagation = origStopImm;
          else delete ev.stopImmediatePropagation;
        }
      };
      b.dispatch.__cdxInternal = true;
      return b;
    };
    const _pbBuckets = [
      _pbMakeBucket(window, true),
      _pbMakeBucket(window, false),
      _pbMakeBucket(document, true),
      _pbMakeBucket(document, false)
    ];
    const _pbPick = (target, cap) => {
      if (target === window) return cap ? _pbBuckets[0] : _pbBuckets[1];
      if (target === document) return cap ? _pbBuckets[2] : _pbBuckets[3];
      return null;
    };
    const _pbMuxAdd = (target, origFn, rawFn, opts) => {
      const p = _pbParseOpts(opts);
      if (!p.simple) return false;
      const b = _pbPick(target, p.capture);
      if (!b) return false;
      for (let i = 0; i < b.list.length; i++) {
        if (b.list[i].raw === rawFn || b.list[i].orig === origFn) return true;
      }
      b.list.push({ orig: origFn, raw: rawFn, once: p.once });
      if (!b.installed) {
        b.installed = true;
        _pbRawAdd.call(b.target, "keydown", b.dispatch, b.capture);
      }
      return true;
    };
    const _pbMuxRem = (target, origFn, rawFn, opts) => {
      const cap = typeof opts === "boolean" ? opts : Boolean(opts && opts.capture);
      const b = _pbPick(target, cap);
      if (!b) return false;
      let removed = false;
      for (let i = b.list.length - 1; i >= 0; i--) {
        if (b.list[i].orig === origFn || b.list[i].raw === rawFn) {
          b.list.splice(i, 1);
          removed = true;
        }
      }
      return removed;
    };
    window.__cdxPrebootActive = true;
    window.__cdxRawETAdd = _pbRawAdd;
    window.__cdxRawETRem = _pbRawRem;
    window.__cdxPrebootMuxAdd = _pbMuxAdd;
    window.__cdxPrebootMuxRem = _pbMuxRem;
    const _pbAdd = function (type, fn, opts) {
      if (!window.__cdxPrebootActive) return _pbRawAdd.call(this, type, fn, opts);
      const rawFn = _pbUnwrap(fn);
      if (type === "keydown" && typeof rawFn === "function" && !rawFn.__cdxInternal && (this === window || this === document)) {
        if (_pbMuxAdd(this, fn, rawFn, opts)) return;
        let w = _pbMap.get(rawFn);
        if (!w) {
          w = function (ev) {
            if (window.__cdxPrebootActive) {
              const check = typeof window.__cdxIsPlainKey === "function" ? window.__cdxIsPlainKey : _pbDefaultPlain;
              if (check(ev)) {
                if (window.__cdxPerfStats) window.__cdxPerfStats.typingListenersGated++;
                return;
              }
            }
            return rawFn.call(this, ev);
          };
          _pbMap.set(rawFn, w);
        }
        return _pbRawAdd.call(this, type, w, opts);
      }
      return _pbRawAdd.call(this, type, rawFn, opts);
    };
    const _pbRem = function (type, fn, opts) {
      const rawFn = _pbUnwrap(fn);
      if (type === "keydown" && (this === window || this === document)) {
        _pbMuxRem(this, fn, rawFn, opts);
      }
      const w = typeof rawFn === "function" ? _pbMap.get(rawFn) : null;
      if (w) _pbRawRem.call(this, type, w, opts);
      if (rawFn !== fn) _pbRawRem.call(this, type, rawFn, opts);
      return _pbRawRem.call(this, type, fn, opts);
    };
    EventTarget.prototype.addEventListener = _pbAdd;
    EventTarget.prototype.removeEventListener = _pbRem;
    window.__cdxPrebootClean = () => {
      window.__cdxPrebootActive = false;
      _pbLastEv = null;
      try {
        if (EventTarget.prototype.addEventListener === _pbAdd) EventTarget.prototype.addEventListener = _pbRawAdd;
        if (EventTarget.prototype.removeEventListener === _pbRem) EventTarget.prototype.removeEventListener = _pbRawRem;
        for (let i = 0; i < _pbBuckets.length; i++) {
          const b = _pbBuckets[i];
          if (b.installed) {
            _pbRawRem.call(b.target, "keydown", b.dispatch, b.capture);
            b.installed = false;
          }
          for (let j = 0; j < b.list.length; j++) {
            const it = b.list[j];
            _pbRawAdd.call(b.target, "keydown", it.raw, it.once ? { capture: b.capture, once: true } : b.capture);
          }
          b.list.length = 0;
        }
      } catch {}
      delete window.__cdxPrebootActive;
      delete window.__cdxRawETAdd;
      delete window.__cdxRawETRem;
      delete window.__cdxPrebootMuxAdd;
      delete window.__cdxPrebootMuxRem;
      delete window.__cdxPrebootClean;
    };
  }`
    : "";

  return `(() => {
  ${prebootRunner}
  const REV = ${revLit};
  const CSS_TEXT = ${cssLit};
  const CFG = ${cfgLit};
  const STYLE_ID = "suzhe-codex-graphite-style";
  const applyMount = () => {
    const mountTarget = document.head || document.documentElement;
    if (!mountTarget) return { ok: false, reason: "no-root" };
    if (
      window.__suzheCodexGraphiteCssRev === REV &&
      window.__suzheCodexGraphiteJsRev === REV &&
      (!CSS_TEXT || document.getElementById(STYLE_ID))
    ) {
      return { ok: true, rev: REV, cached: true };
    }
    if (typeof window.__cdxSelfClean === "function") {
      try { window.__cdxSelfClean(); } catch {}
    }
    if (Array.isArray(window.__suzheCodexGraphiteCleanups)) {
      while (window.__suzheCodexGraphiteCleanups.length) {
        const fn = window.__suzheCodexGraphiteCleanups.pop();
        try { fn(); } catch {}
      }
    }
    window.__suzheCodexGraphiteCleanups = [];
    let styleEl = document.getElementById(STYLE_ID);
    if (CSS_TEXT) {
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = STYLE_ID;
        mountTarget.appendChild(styleEl);
      }
      if (styleEl.textContent !== CSS_TEXT) styleEl.textContent = CSS_TEXT;
    } else if (styleEl) {
      styleEl.remove();
    }
    window.__suzheCodexGraphiteCssRev = REV;
    ${jsRunner}
    return { ok: true, rev: REV, cached: false };
  };
  if (document.head || document.documentElement) {
    return applyMount();
  }
  const onReady = () => {
    if (document.head || document.documentElement) {
      document.removeEventListener("readystatechange", onReady);
      applyMount();
    }
  };
  document.addEventListener("readystatechange", onReady);
  document.addEventListener("DOMContentLoaded", onReady, { once: true });
  return { ok: true, rev: REV, deferred: true };
})()`;
};

const fetchLoopbackJson = (port, pathname) =>
  new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port, path: pathname, timeout: 2500 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });

const openCdpSocket = (wsUrl, timeoutMs = 3000) =>
  new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(wsUrl);
    } catch (err) {
      reject(err);
      return;
    }
    if (u.protocol !== "ws:" || u.hostname !== "127.0.0.1") {
      reject(new Error(`Blocked non-loopback CDP URL: ${wsUrl}`));
      return;
    }
    const ws = new WebSocket(wsUrl);
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        ws.close();
      } catch {}
      reject(new Error("CDP WebSocket connect timeout"));
    }, timeoutMs);
    ws.addEventListener("open", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ws);
    });
    ws.addEventListener("error", (ev) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(ev && ev.error ? ev.error : new Error("CDP WebSocket error"));
    });
  });

class CdpRpc {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.eventHandlers = new Set();
    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        const raw = typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8");
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg && msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) entry.reject(new Error(msg.error.message || "CDP RPC error"));
        else entry.resolve(msg.result || {});
        return;
      }
      if (msg && msg.method) {
        for (const fn of this.eventHandlers) {
          try {
            fn(msg);
          } catch {}
        }
      }
    });
    const failAll = () => {
      for (const [, entry] of this.pending) {
        clearTimeout(entry.timer);
        entry.reject(new Error("CDP socket closed"));
      }
      this.pending.clear();
    };
    ws.addEventListener("close", failAll);
    ws.addEventListener("error", failAll);
  }

  call(method, params = {}, sessionId = undefined, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      if (this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error("CDP socket not open"));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      this.ws.send(JSON.stringify(payload));
    });
  }

  onEvent(fn) {
    this.eventHandlers.add(fn);
    return () => this.eventHandlers.delete(fn);
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

const isOwnDaemonPid = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    if (process.platform === "win32") {
      const cmd = execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `(Get-CimInstance Win32_Process -Filter "ProcessId=${pid}" -ErrorAction SilentlyContinue).CommandLine`
        ],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }
      ).trim();
      return /daemon\.mjs/i.test(cmd);
    }
    if (process.platform === "linux" && fs.existsSync(`/proc/${pid}/cmdline`)) {
      const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0/g, " ");
      return /daemon\.mjs/i.test(cmd);
    }
    const cmd = execFileSync("ps", ["-p", String(pid), "-o", "command="], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 3000
    }).trim();
    return /daemon\.mjs/i.test(cmd);
  } catch {
    return false;
  }
};

const runOneShot = async (mode) => {
  const expression = mode === "cleanup" ? buildCleanupExpression() : buildInjectExpression(readUserBundle(true));
  let touched = 0;
  try {
    const list = await fetchLoopbackJson(cdpPort, "/json/list");
    const pages = Array.isArray(list)
      ? list.filter((t) => t && t.type === "page" && isCodexPageUrl(t.url) && t.webSocketDebuggerUrl)
      : [];
    for (const page of pages) {
      let rpc = null;
      try {
        const u = new URL(page.webSocketDebuggerUrl);
        const safeWs = `ws://127.0.0.1:${cdpPort}${u.pathname}${u.search}`;
        const ws = await openCdpSocket(safeWs);
        rpc = new CdpRpc(ws);
        await rpc.call("Runtime.evaluate", { expression, returnByValue: true });
        touched++;
      } catch {
      } finally {
        if (rpc) rpc.close();
      }
    }
    return { connected: true, touched };
  } catch {
    return { connected: false, touched: 0 };
  }
};

if (onceMode || cleanupMode) {
  const res = await runOneShot(cleanupMode ? "cleanup" : "inject");
  if (!quiet) {
    log(`${cleanupMode ? "Cleanup" : "One-shot inject"} complete (connected=${res.connected}, pages=${res.touched}).`);
  }
  process.exit(0);
}

const claimPidLock = () => {
  try {
    fs.mkdirSync(runtimeDir, { recursive: true });
    if (fs.existsSync(pidFile)) {
      const prev = JSON.parse(fs.readFileSync(pidFile, "utf8"));
      const oldPid = Number(prev && prev.pid);
      if (isOwnDaemonPid(oldPid)) {
        try {
          process.kill(oldPid, "SIGTERM");
        } catch {}
      }
    }
    fs.writeFileSync(pidFile, JSON.stringify({ pid: process.pid, port: cdpPort, startedAt: new Date().toISOString() }, null, 2) + "\n");
  } catch {}
};

const releasePidLock = () => {
  try {
    if (fs.existsSync(pidFile)) {
      const cur = JSON.parse(fs.readFileSync(pidFile, "utf8"));
      if (Number(cur && cur.pid) === process.pid) fs.rmSync(pidFile, { force: true });
    }
  } catch {}
};

claimPidLock();
process.on("exit", releasePidLock);
process.on("SIGINT", () => {
  releasePidLock();
  process.exit(0);
});
process.on("SIGTERM", () => {
  releasePidLock();
  process.exit(0);
});

let activeRpc = null;
let connecting = false;
let adopting = false;
let polling = false;
const sessionsByTarget = new Map();
let currentBundle = readUserBundle(true);
let currentExpr = buildInjectExpression(currentBundle);

process.on("uncaughtException", (err) => {
  connecting = false;
  adopting = false;
  polling = false;
  log(`Recovered from uncaughtException: ${err && err.message ? err.message : String(err)}`);
});
process.on("unhandledRejection", (reason) => {
  connecting = false;
  adopting = false;
  polling = false;
  log(`Recovered from unhandledRejection: ${reason && reason.message ? reason.message : String(reason)}`);
});

const dropActiveRpc = () => {
  const old = activeRpc;
  activeRpc = null;
  sessionsByTarget.clear();
  if (old) old.close();
};

const syncSession = async (rpc, targetId, sessionEntry) => {
  if (!rpc || !sessionEntry || !sessionEntry.sessionId) return;
  const sid = sessionEntry.sessionId;
  try {
    if (sessionEntry.docScriptId && sessionEntry.rev !== currentBundle.rev) {
      await rpc.call("Page.removeScriptToEvaluateOnNewDocument", { identifier: sessionEntry.docScriptId }, sid).catch(() => {});
      sessionEntry.docScriptId = "";
    }
    if (!sessionEntry.pageEnabled) {
      await rpc.call("Page.enable", {}, sid).catch(() => {});
      sessionEntry.pageEnabled = true;
    }
    if (!sessionEntry.docScriptId && currentBundle.enabled) {
      const added = await rpc
        .call("Page.addScriptToEvaluateOnNewDocument", { source: currentExpr }, sid)
        .catch(() => null);
      if (added && added.identifier) sessionEntry.docScriptId = added.identifier;
    }
    await rpc.call("Runtime.evaluate", { expression: currentExpr, returnByValue: true }, sid);
    sessionEntry.rev = currentBundle.rev;
  } catch {
    sessionsByTarget.delete(targetId);
  }
};

const attachPageTarget = async (rpc, targetInfo) => {
  if (!rpc || !targetInfo || targetInfo.type !== "page" || !isCodexPageUrl(targetInfo.url)) return;
  const tid = targetInfo.targetId;
  if (!tid) return;
  let entry = sessionsByTarget.get(tid);
  if (!entry) {
    entry = { sessionId: "", docScriptId: "", pageEnabled: false, rev: "", attaching: true };
    sessionsByTarget.set(tid, entry);
    try {
      const { sessionId } = await rpc.call("Target.attachToTarget", { targetId: tid, flatten: true });
      entry.sessionId = sessionId;
      entry.attaching = false;
    } catch {
      sessionsByTarget.delete(tid);
      return;
    }
  } else if (entry.attaching) {
    return;
  }
  await syncSession(rpc, tid, entry);
};

const connectBrowserSession = async () => {
  if (connecting || (activeRpc && activeRpc.ws.readyState === WebSocket.OPEN)) return;
  connecting = true;
  try {
    let versionInfo;
    try {
      versionInfo = await fetchLoopbackJson(cdpPort, "/json/version");
    } catch {
      return;
    }
    const wsUrl = versionInfo && versionInfo.webSocketDebuggerUrl;
    if (!wsUrl) {
      await runOneShot("inject");
      return;
    }
    let ws;
    try {
      const u = new URL(wsUrl);
      ws = await openCdpSocket(`ws://127.0.0.1:${cdpPort}${u.pathname}${u.search}`);
    } catch {
      return;
    }
    const rpc = new CdpRpc(ws);
    activeRpc = rpc;
    sessionsByTarget.clear();
    circuitBreakerUntil = 0;
    adoptTimestamps.length = 0;
    log(`Connected to Codex CDP (127.0.0.1:${cdpPort}).`);

    ws.addEventListener("close", () => {
      if (activeRpc === rpc) {
        activeRpc = null;
        sessionsByTarget.clear();
        fastPollUntil = Math.max(fastPollUntil, Date.now() + 12000);
        scheduleAdoptCheck("disconnect", 1100);
      }
    });

    const handleAutoAttached = async (sid, ti, waiting) => {
      let stillWaiting = Boolean(waiting);
      const matched = Boolean(ti && ti.type === "page" && isCodexPageUrl(ti.url) && ti.targetId && sid);
      try {
        if (matched) {
          let entry = sessionsByTarget.get(ti.targetId);
          if (!entry) {
            entry = { sessionId: sid, docScriptId: "", pageEnabled: false, rev: "", attaching: false };
            sessionsByTarget.set(ti.targetId, entry);
          } else {
            entry.sessionId = sid;
            entry.attaching = false;
          }
          if (!entry.pageEnabled) {
            await rpc.call("Page.enable", {}, sid).catch(() => {});
            entry.pageEnabled = true;
          }
          if (!entry.docScriptId && currentBundle.enabled) {
            const added = await rpc
              .call("Page.addScriptToEvaluateOnNewDocument", { source: currentExpr }, sid)
              .catch(() => null);
            if (added && added.identifier) entry.docScriptId = added.identifier;
          }
          if (stillWaiting) {
            await rpc.call("Runtime.runIfWaitingForDebugger", {}, sid).catch(() => {});
            stillWaiting = false;
          } else if (entry.rev !== currentBundle.rev) {
            await rpc.call("Runtime.evaluate", { expression: currentExpr, returnByValue: true }, sid).catch(() => {});
            entry.rev = currentBundle.rev;
          }
        }
      } finally {
        if (stillWaiting && sid) {
          await rpc.call("Runtime.runIfWaitingForDebugger", {}, sid).catch(() => {});
        }
        if (!matched && sid) {
          await rpc.call("Target.detachFromTarget", { sessionId: sid }).catch(() => {});
        }
      }
    };

    rpc.onEvent((msg) => {
      if (msg.method === "Target.attachedToTarget") {
        const p = msg.params || {};
        void handleAutoAttached(p.sessionId, p.targetInfo, p.waitingForDebugger);
      } else if (msg.method === "Target.targetCreated" || msg.method === "Target.targetInfoChanged") {
        const ti = msg.params && msg.params.targetInfo;
        if (ti && ti.type === "page" && isCodexPageUrl(ti.url)) {
          void attachPageTarget(rpc, ti);
        }
      } else if (msg.method === "Target.targetDestroyed") {
        const tid = msg.params && msg.params.targetId;
        if (tid) sessionsByTarget.delete(tid);
      } else if (msg.method === "Target.detachedFromTarget") {
        const sid = msg.params && msg.params.sessionId;
        if (sid) {
          for (const [tid, ent] of sessionsByTarget) {
            if (ent.sessionId === sid) sessionsByTarget.delete(tid);
          }
        }
      } else if (
        (msg.method === "Page.frameNavigated" || msg.method === "Page.domContentEventFired" || msg.method === "Page.loadEventFired") &&
        msg.sessionId
      ) {
        const frame = msg.params && msg.params.frame;
        if (!frame || (!frame.parentId && isCodexPageUrl(frame.url))) {
          for (const [tid, ent] of sessionsByTarget) {
            if (ent.sessionId === msg.sessionId) void syncSession(rpc, tid, ent);
          }
        }
      }
    });

    try {
      await rpc
        .call("Target.setAutoAttach", {
          autoAttach: true,
          waitForDebuggerOnStart: true,
          flatten: true,
          filter: [{ type: "page", exclude: false }]
        })
        .catch(() =>
          rpc.call("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }).catch(() => {})
        );
      await rpc.call("Target.setDiscoverTargets", { discover: true });
      const { targetInfos = [] } = await rpc.call("Target.getTargets", {});
      for (const ti of targetInfos) {
        await attachPageTarget(rpc, ti);
      }
    } catch {
      dropActiveRpc();
    }
  } finally {
    connecting = false;
  }
};

const reloadUserBundleAndPush = async () => {
  const next = readUserBundle(false);
  if (next.rev === currentBundle.rev) return;
  currentBundle = next;
  currentExpr = buildInjectExpression(currentBundle);
  ensureCodexLaunchWatchers();
  log(`Hot-reloading Codex Graphite bundle (rev=${currentBundle.rev}).`);
  if (activeRpc) {
    for (const [tid, ent] of [...sessionsByTarget.entries()]) {
      await syncSession(activeRpc, tid, ent);
    }
  } else {
    await runOneShot("inject");
  }
};

let watchDebounce = null;
let dirWatcher = null;
const ensureUserWatcher = () => {
  if (dirWatcher || !fs.existsSync(userDir)) return;
  try {
    dirWatcher = fs.watch(userDir, (_eventType, filename) => {
      const f = String(filename || "");
      if (f && !/^(custom\.css|custom\.js|config\.json)$/i.test(f)) return;
      if (watchDebounce) clearTimeout(watchDebounce);
      watchDebounce = setTimeout(() => {
        watchDebounce = null;
        void reloadUserBundleAndPush();
      }, 120);
    });
    dirWatcher.on("error", () => {
      try {
        dirWatcher.close();
      } catch {}
      dirWatcher = null;
    });
  } catch {}
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const daemonStartedAt = Date.now();
let fastPollUntil = daemonStartedAt + 15000;

const isAutoAdoptActive = () =>
  allowAutoAdopt &&
  Boolean(currentBundle && currentBundle.enabled !== false) &&
  !(currentBundle && currentBundle.config && currentBundle.config.autoAdopt === false);

const SAFE_PROXY_URL_RE = /^(?:https?|socks4a?|socks5h?):\/\/[^\s"'`;]+$/i;
const SAFE_NO_PROXY_VAL_RE = /^[A-Za-z0-9.*,:\-_[\]/]+$/;
const PROXY_URL_KEYS = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"];
const PROXY_BYPASS_KEYS = ["NO_PROXY", "no_proxy"];

const normalizeProxyEndpointUrl = (raw) => {
  if (typeof raw !== "string") return "";
  let v = raw.trim().replace(/^["']|["']$/g, "");
  if (!v) return "";
  if (!/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(v) && /^[A-Za-z0-9.-]+:\d+$/.test(v)) {
    v = `http://${v}`;
  }
  return SAFE_PROXY_URL_RE.test(v) ? v : "";
};

const normalizeNoProxyList = (raw) => {
  if (typeof raw !== "string") return "";
  const items = [];
  const seen = new Set();
  const push = (tok) => {
    const t = String(tok || "").trim();
    if (!t || !SAFE_NO_PROXY_VAL_RE.test(t)) return;
    const low = t.toLowerCase();
    if (seen.has(low)) return;
    seen.add(low);
    items.push(t);
  };
  for (const part of raw.split(/[;,]/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (/^<local>$/i.test(trimmed)) {
      push("localhost");
      push("127.0.0.1");
      push("::1");
      continue;
    }
    push(trimmed);
  }
  return items.join(",");
};

const sanitizeProxyEnvMap = (rawObj) => {
  const out = {};
  if (!rawObj || typeof rawObj !== "object") return out;
  for (const k of PROXY_URL_KEYS) {
    const u = normalizeProxyEndpointUrl(rawObj[k]);
    if (u) out[k] = u;
  }
  for (const k of PROXY_BYPASS_KEYS) {
    const np = normalizeNoProxyList(rawObj[k]);
    if (np) out[k] = np;
  }
  const anyUrl = out.HTTPS_PROXY || out.https_proxy || out.HTTP_PROXY || out.http_proxy || out.ALL_PROXY || out.all_proxy || "";
  if (anyUrl) {
    const httpUrl = out.HTTP_PROXY || out.http_proxy || anyUrl;
    const httpsUrl = out.HTTPS_PROXY || out.https_proxy || anyUrl;
    const allUrl = out.ALL_PROXY || out.all_proxy || httpsUrl;
    const bypass = normalizeNoProxyList([out.NO_PROXY || out.no_proxy || "", "localhost", "127.0.0.1", "::1"].filter(Boolean).join(",")) || "localhost,127.0.0.1,::1";
    out.HTTP_PROXY = httpUrl;
    out.http_proxy = httpUrl;
    out.HTTPS_PROXY = httpsUrl;
    out.https_proxy = httpsUrl;
    out.ALL_PROXY = allUrl;
    out.all_proxy = allUrl;
    out.NO_PROXY = bypass;
    out.no_proxy = bypass;
  }
  return out;
};

const buildAdoptLaunchEnv = async () => {
  const fromProc = homeOpt.present ? {} : sanitizeProxyEnvMap(process.env);
  if (Object.keys(fromProc).length > 0 || process.platform !== "win32" || homeOpt.present) {
    return { ...process.env, ...fromProc };
  }
  try {
    const ps = [
      "$k = Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' -ErrorAction SilentlyContinue",
      "if ($k -and $k.ProxyEnable -eq 1 -and $k.ProxyServer) {",
      "  ConvertTo-Json -InputObject @{ server = [string]$k.ProxyServer; bypass = [string]$k.ProxyOverride } -Compress",
      "}"
    ].join("\n");
    const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
      encoding: "utf8",
      timeout: 3000,
      windowsHide: true
    });
    const rawOut = String(stdout || "").trim();
    if (!rawOut) return { ...process.env };
    const parsed = JSON.parse(rawOut);
    const serverUrl = normalizeProxyEndpointUrl(parsed && parsed.server);
    if (!serverUrl) return { ...process.env };
    const bypass = normalizeNoProxyList(String((parsed && parsed.bypass) || "localhost;127.0.0.1;<local>").replace(/\s+/g, ""));
    return {
      ...process.env,
      ...sanitizeProxyEnvMap({
        HTTP_PROXY: serverUrl,
        HTTPS_PROXY: serverUrl,
        ALL_PROXY: serverUrl,
        NO_PROXY: bypass
      })
    };
  } catch {
    return { ...process.env };
  }
};

const getOfficialCodexUserDataDirWin = () => {
  const roaming = !homeOpt.present && process.env.APPDATA ? process.env.APPDATA : path.join(home, "AppData", "Roaming");
  return path.join(roaming, "Codex", "web", "Codex");
};

const buildWinCdpArgs = () => {
  const ud = getOfficialCodexUserDataDirWin();
  return `--user-data-dir="${ud}" --remote-debugging-port=${cdpPort} --remote-debugging-address=127.0.0.1`;
};

const winAliasExists = (fullPath) => {
  try {
    fs.lstatSync(fullPath);
    return true;
  } catch {}
  try {
    const dir = path.dirname(fullPath);
    const base = path.basename(fullPath).toLowerCase();
    return fs.readdirSync(dir).some((name) => name.toLowerCase() === base);
  } catch {
    return false;
  }
};

const findCodexAliasWin = () => {
  const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const winApps = path.join(localAppData, "Microsoft", "WindowsApps");
  const candidates = [path.join(winApps, "chatgpt-desktop.exe")];
  try {
    const pkgsDir = path.join(localAppData, "Packages");
    if (fs.existsSync(pkgsDir)) {
      for (const name of fs.readdirSync(pkgsDir)) {
        if (/^OpenAI\.Codex_/i.test(name)) {
          candidates.push(path.join(winApps, name, "chatgpt-desktop.exe"));
        }
      }
    }
  } catch {}
  for (const cand of candidates) {
    if (winAliasExists(cand)) return cand;
  }
  return "";
};

const parsePosixEtimeSec = (raw) => {
  const s = String(raw || "").trim();
  if (!s) return 9999;
  const parts = s.split("-");
  const days = parts.length === 2 ? Number(parts[0]) : 0;
  const hms = (parts.length === 2 ? parts[1] : parts[0]).split(":").map(Number);
  if (hms.some((n) => !Number.isFinite(n))) return 9999;
  const sec = hms.length === 3 ? hms[0] * 3600 + hms[1] * 60 + hms[2] : hms.length === 2 ? hms[0] * 60 + hms[1] : hms[0];
  return days * 86400 + sec;
};

const hasCodexProcessWinFast = async () => {
  try {
    const { stdout } = await execFileAsync("tasklist.exe", ["/NH", "/FO", "CSV"], {
      encoding: "utf8",
      timeout: 2500,
      windowsHide: true
    });
    return /^"(?:ChatGPT|Codex)\.exe",/im.test(String(stdout || ""));
  } catch {
    return true;
  }
};

const adoptBareCodexWinAtomic = async (maxAgeSec, skipPids) => {
  const aliasExe = findCodexAliasWin();
  const launchArgs = buildWinCdpArgs();
  const adoptEnv = await buildAdoptLaunchEnv();
  const skipList = [...skipPids].filter((n) => Number.isInteger(n) && n > 0).join(",");
  const psScript = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$procs = @(Get-CimInstance Win32_Process -Filter \"Name='ChatGPT.exe' OR Name='Codex.exe'\")",
    "$main = @($procs | Where-Object {",
    "  $_.ExecutablePath -and",
    "  ($_.ExecutablePath -match '\\\\OpenAI\\.Codex_|\\\\Codex\\\\|\\\\OpenAI Codex\\\\') -and",
    "  (-not ($_.ExecutablePath -match '\\\\resources\\\\')) -and",
    "  (-not ($_.CommandLine -match '--type='))",
    "})",
    "if ($main.Count -eq 0) { '{\"action\":\"none\"}'; exit 0 }",
    "$bareMain = @($main | Where-Object { -not ($_.CommandLine -match '--remote-debugging-port=') })",
    "if ($bareMain.Count -eq 0) { '{\"action\":\"has-cdp\"}'; exit 0 }",
    "$newest = $bareMain | Sort-Object CreationDate -Descending | Select-Object -First 1",
    "$pidVal = [int]$newest.ProcessId",
    "$skip = @($env:CDX_SKIP -split ',' | Where-Object { $_ -match '^\\d+$' } | ForEach-Object { [int]$_ })",
    "if ($skip -contains $pidVal) { ConvertTo-Json -Compress -InputObject @{ action = 'skipped'; pid = $pidVal }; exit 0 }",
    "$age = 0",
    "$startedAfterDaemon = $false",
    "if ($newest.CreationDate) {",
    "  $age = [int][Math]::Max(0, ((Get-Date) - $newest.CreationDate).TotalSeconds)",
    "  if ($env:CDX_DAEMON_START_EPOCH -match '^\\d+$') {",
    "    $procEpoch = [int64]([DateTimeOffset]$newest.CreationDate).ToUnixTimeSeconds()",
    "    if ($procEpoch -ge ([int64]$env:CDX_DAEMON_START_EPOCH - 15)) { $startedAfterDaemon = $true }",
    "  }",
    "}",
    "if ((-not $startedAfterDaemon) -and ($age -gt [int]$env:CDX_MAX_AGE)) { ConvertTo-Json -Compress -InputObject @{ action = 'too-old'; pid = $pidVal; ageSec = $age }; exit 0 }",
    "$exe = [string]$newest.ExecutablePath",
    "$base = [System.IO.Path]::GetFileNameWithoutExtension($exe)",
    "$wasVisible = $false",
    "foreach ($gp in @(Get-Process -Name $base)) { if ($gp.MainWindowHandle -ne [IntPtr]::Zero) { $wasVisible = $true } }",
    "foreach ($p in @($procs | Where-Object { $_.ExecutablePath -eq $exe })) { Stop-Process -Id $p.ProcessId -Force }",
    "for ($i = 0; $i -lt 80; $i++) {",
    "  Start-Sleep -Milliseconds 50",
    "  $rem = @(Get-Process -Name $base | Where-Object { -not $_.Path -or $_.Path -eq $exe })",
    "  if ($rem.Count -eq 0) { break }",
    "}",
    "Start-Sleep -Milliseconds 120",
    "if ($env:CDX_ALIAS) {",
    "  try {",
    "    Start-Process -FilePath $env:CDX_ALIAS -ArgumentList $env:CDX_ARGS",
    "    ConvertTo-Json -Compress -InputObject @{ action = 'adopted'; pid = $pidVal; ageSec = $age; wasVisible = $wasVisible }",
    "    exit 0",
    "  } catch {}",
    "}",
    "try {",
    "  Start-Process -FilePath $exe -ArgumentList $env:CDX_ARGS",
    "} catch {",
    "  Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ('\"' + $exe + '\" ' + $env:CDX_ARGS) } | Out-Null",
    "}",
    "ConvertTo-Json -Compress -InputObject @{ action = 'adopted'; pid = $pidVal; ageSec = $age; wasVisible = $wasVisible }"
  ].join("\n");
  try {
    const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psScript], {
      encoding: "utf8",
      env: {
        ...adoptEnv,
        CDX_ALIAS: aliasExe,
        CDX_ARGS: launchArgs,
        CDX_MAX_AGE: String(maxAgeSec),
        CDX_DAEMON_START_EPOCH: String(Math.floor(daemonStartedAt / 1000)),
        CDX_SKIP: skipList
      },
      timeout: 15000,
      windowsHide: true
    });
    const parsed = JSON.parse(String(stdout || "").trim() || '{"action":"none"}');
    return parsed && typeof parsed === "object" ? parsed : { action: "none" };
  } catch {
    return { action: "none" };
  }
};

const findBareCodexProcess = async () => {
  try {
    if (process.platform === "win32") return { status: "none" };
    const { stdout } = await execFileAsync("ps", ["-axo", "pid=,etime=,command="], {
      encoding: "utf8",
      timeout: 4000
    });
    const lines = String(stdout || "").split(/\r?\n/);
    const mainHits = [];
    for (const line of lines) {
      const m = line.trim().match(/^(\d+)\s+(\S+)\s+(.+)$/);
      if (!m) continue;
      const pid = Number(m[1]);
      const ageSec = parsePosixEtimeSec(m[2]);
      const cmd = m[3];
      if (/--type=/.test(cmd)) continue;
      const isCodex =
        process.platform === "darwin"
          ? /\/Codex\.app\/Contents\/MacOS\//i.test(cmd)
          : /(?:^|\/)(?:codex|Codex)(?:\s|$)/.test(cmd) && !/daemon\.mjs|launch-codex\.mjs/.test(cmd);
      if (!isCodex) continue;
      if (/--remote-debugging-port=/.test(cmd)) return { status: "has-cdp" };
      const exeMatch =
        process.platform === "darwin"
          ? cmd.match(/^(.+?\/Codex\.app)\/Contents\/MacOS\//i)
          : cmd.match(/^(\S+)/);
      mainHits.push({ status: "bare", pid, exe: exeMatch ? exeMatch[1] : "", ageSec });
    }
    if (!mainHits.length) return { status: "none" };
    mainHits.sort((a, b) => a.ageSec - b.ageSec);
    return mainHits[0];
  } catch {
    return { status: "none" };
  }
};

const stopAndRelaunchWithCdp = async (exePath) => {
  const launchArgs = [`--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1"];
  const adoptEnv = await buildAdoptLaunchEnv();
  if (process.platform === "darwin") {
    const appPath = exePath && fs.existsSync(exePath) ? exePath : "/Applications/Codex.app";
    await execFileAsync("osascript", ["-e", 'tell application "Codex" to quit'], { timeout: 4000 }).catch(() => {});
    for (let i = 0; i < 20; i++) {
      await sleep(150);
      const check = await findBareCodexProcess();
      if (check.status === "none") break;
    }
    const child = spawn("open", ["-a", appPath, "--args", ...launchArgs], { detached: true, stdio: "ignore", env: adoptEnv });
    child.on("error", () => {});
    child.unref();
    return;
  }

  if (exePath) {
    try {
      await execFileAsync("pkill", ["-f", exePath], { timeout: 3000 }).catch(() => {});
      await sleep(400);
      const child = spawn(exePath, launchArgs, { detached: true, stdio: "ignore", env: adoptEnv });
      child.on("error", () => {});
      child.unref();
    } catch {}
  }
};

const AUTO_ADOPT_MAX_AGE_SEC = 90;
const AUTO_ADOPT_CHECK_GAP_MS = 1000;
const AUTO_ADOPT_POLL_GAP_MS = 3000;
const AUTO_ADOPT_WINDOW_MS = 60000;
const AUTO_ADOPT_MAX_ATTEMPTS = 3;
const AUTO_ADOPT_COOLDOWN_MS = 5 * 60 * 1000;

let lastBareCheckAt = 0;
let adoptTimer = null;
let circuitBreakerUntil = 0;
const adoptTimestamps = [];
const skippedBarePids = new Set();
const codexWatchers = new Map();

const listCodexWatchDirs = () => {
  const dirs = [codexDir];
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const roaming = process.env.APPDATA || path.join(home, "AppData", "Roaming");
    const pkgsDir = path.join(localAppData, "Packages");
    try {
      if (fs.existsSync(pkgsDir)) {
        for (const name of fs.readdirSync(pkgsDir)) {
          if (!/^OpenAI\.Codex_/i.test(name)) continue;
          const base = path.join(pkgsDir, name, "LocalCache", "Roaming", "Codex", "web", "Codex");
          dirs.push(base, path.join(base, "Default"), path.join(base, "Default", "Network"), path.join(base, "sentry"), path.join(base, "codex-browser-app"));
        }
      }
    } catch {}
    const directWeb = path.join(roaming, "Codex", "web", "Codex");
    dirs.push(directWeb, path.join(directWeb, "Default"), path.join(directWeb, "Default", "Network"));
  } else if (process.platform === "darwin") {
    const base = path.join(home, "Library", "Application Support", "Codex");
    dirs.push(base, path.join(base, "web", "Codex"));
  } else {
    const cfg = process.env.XDG_CONFIG_HOME || path.join(home, ".config");
    dirs.push(path.join(cfg, "Codex"));
  }
  return [...new Set(dirs)];
};

const closeCodexWatchers = () => {
  for (const [, w] of codexWatchers) {
    try {
      w.close();
    } catch {}
  }
  codexWatchers.clear();
};

let fastAttachPromise = null;
let fastAttachDeadline = 0;
const startFastAttachLoop = (maxMs = 10000) => {
  fastAttachDeadline = Math.max(fastAttachDeadline, Date.now() + maxMs);
  if (fastAttachPromise) return fastAttachPromise;
  fastAttachPromise = (async () => {
    try {
      while (Date.now() < fastAttachDeadline) {
        if (activeRpc && activeRpc.ws.readyState === WebSocket.OPEN) return true;
        await connectBrowserSession();
        if (activeRpc && activeRpc.ws.readyState === WebSocket.OPEN) return true;
        await sleep(30);
      }
      return Boolean(activeRpc && activeRpc.ws.readyState === WebSocket.OPEN);
    } finally {
      fastAttachPromise = null;
      fastAttachDeadline = 0;
    }
  })();
  return fastAttachPromise;
};

const scheduleAdoptCheck = (trigger, delayMs = 30) => {
  if (!isAutoAdoptActive() || adopting || (activeRpc && activeRpc.ws.readyState === WebSocket.OPEN)) return;
  if (adoptTimer) clearTimeout(adoptTimer);
  adoptTimer = setTimeout(() => {
    adoptTimer = null;
    void maybeAdoptBareCodex(trigger);
  }, delayMs);
};

const ensureCodexLaunchWatchers = () => {
  if (!isAutoAdoptActive()) {
    if (codexWatchers.size > 0) closeCodexWatchers();
    return;
  }
  for (const dir of listCodexWatchDirs()) {
    if (codexWatchers.has(dir) || !fs.existsSync(dir)) continue;
    try {
      const w = fs.watch(dir, () => {
        if (activeRpc || adopting || !isAutoAdoptActive()) return;
        fastPollUntil = Math.max(fastPollUntil, Date.now() + 12000);
        void startFastAttachLoop(6000);
        scheduleAdoptCheck("fs-event", 30);
      });
      w.on("error", () => {
        try {
          w.close();
        } catch {}
        codexWatchers.delete(dir);
      });
      codexWatchers.set(dir, w);
    } catch {}
  }
};

const maybeAdoptBareCodex = async (trigger) => {
  if (!isAutoAdoptActive() || adopting || (activeRpc && activeRpc.ws.readyState === WebSocket.OPEN)) return;
  const now = Date.now();
  if (now < circuitBreakerUntil) return;
  const sinceLast = now - lastBareCheckAt;
  if (sinceLast < AUTO_ADOPT_CHECK_GAP_MS) {
    scheduleAdoptCheck(trigger, AUTO_ADOPT_CHECK_GAP_MS - sinceLast + 30);
    return;
  }
  lastBareCheckAt = now;

  try {
    await fetchLoopbackJson(cdpPort, "/json/version", 300);
    fastPollUntil = Math.max(fastPollUntil, Date.now() + 12000);
    await connectBrowserSession();
    return;
  } catch {}

  while (adoptTimestamps.length && now - adoptTimestamps[0] > AUTO_ADOPT_WINDOW_MS) {
    adoptTimestamps.shift();
  }
  if (adoptTimestamps.length >= AUTO_ADOPT_MAX_ATTEMPTS) {
    circuitBreakerUntil = now + AUTO_ADOPT_COOLDOWN_MS;
    log("Auto-adopt paused for 5m after repeated relaunch attempts.");
    return;
  }

  if (process.platform === "win32") {
    if (trigger === "poll") {
      const anyCodex = await hasCodexProcessWinFast();
      if (!anyCodex) return;
    }
    adopting = true;
    try {
      const res = await adoptBareCodexWinAtomic(AUTO_ADOPT_MAX_AGE_SEC, skippedBarePids);
      if (skippedBarePids.size > 64) skippedBarePids.clear();
      if (res.action === "has-cdp") {
        fastPollUntil = Math.max(fastPollUntil, Date.now() + 15000);
        void startFastAttachLoop(12000);
        return;
      }
      if (res.action === "too-old" && res.pid) {
        skippedBarePids.add(res.pid);
        return;
      }
      if (res.action !== "adopted") return;
      if (res.pid) skippedBarePids.add(res.pid);
      adoptTimestamps.push(now);
      log(
        `Auto-adopted stock Codex (pid=${res.pid}, age=${res.ageSec}s, visibleBeforeKill=${Boolean(res.wasVisible)}, trigger=${trigger}) -> 127.0.0.1:${cdpPort}.`
      );
      fastPollUntil = Date.now() + 15000;
      const attached = await startFastAttachLoop(12000);
      if (!attached && !(activeRpc && activeRpc.ws.readyState === WebSocket.OPEN)) {
        circuitBreakerUntil = Date.now() + AUTO_ADOPT_COOLDOWN_MS;
        log(`Auto-adopt relaunch did not expose CDP port ${cdpPort}; backing off for 5m.`);
      }
    } finally {
      adopting = false;
    }
    return;
  }

  const found = await findBareCodexProcess();
  if (found.status === "has-cdp") {
    fastPollUntil = Math.max(fastPollUntil, Date.now() + 15000);
    void startFastAttachLoop(12000);
    return;
  }
  if (found.status !== "bare" || !found.exe || !found.pid) return;
  if (skippedBarePids.has(found.pid)) return;
  if (Number(found.ageSec) > AUTO_ADOPT_MAX_AGE_SEC) {
    skippedBarePids.add(found.pid);
    return;
  }

  adopting = true;
  skippedBarePids.add(found.pid);
  adoptTimestamps.push(now);
  try {
    log(`Detected stock Codex launch (pid=${found.pid}, age=${found.ageSec}s, trigger=${trigger}); switching to loopback CDP 127.0.0.1:${cdpPort}.`);
    await stopAndRelaunchWithCdp(found.exe);
    fastPollUntil = Date.now() + 15000;
    const attached = await startFastAttachLoop(12000);
    if (!attached) {
      circuitBreakerUntil = Date.now() + AUTO_ADOPT_COOLDOWN_MS;
      log(`Auto-adopt relaunch did not expose CDP port ${cdpPort}; backing off for 5m.`);
    } else {
      log(`Auto-adopted Codex window onto loopback CDP 127.0.0.1:${cdpPort}.`);
    }
  } finally {
    adopting = false;
  }
};

let rpcFailures = 0;
let lastHealthCheckAt = 0;
const HEALTH_CHECK_INTERVAL_MS = 30000;
const pollTick = async () => {
  if (polling) return;
  polling = true;
  try {
    ensureUserWatcher();
    ensureCodexLaunchWatchers();
    if (!dirWatcher) await reloadUserBundleAndPush();
    if (!activeRpc || activeRpc.ws.readyState !== WebSocket.OPEN) {
      if (activeRpc) dropActiveRpc();
      await connectBrowserSession();
      rpcFailures = 0;
      lastHealthCheckAt = Date.now();
      if (
        (!activeRpc || activeRpc.ws.readyState !== WebSocket.OPEN) &&
        isAutoAdoptActive() &&
        !adopting &&
        Date.now() >= circuitBreakerUntil &&
        Date.now() - lastBareCheckAt >= AUTO_ADOPT_POLL_GAP_MS
      ) {
        await maybeAdoptBareCodex("poll");
      }
    } else if (sessionsByTarget.size === 0) {
      try {
        const { targetInfos = [] } = await activeRpc.call("Target.getTargets", {}, undefined, 3000);
        rpcFailures = 0;
        for (const ti of targetInfos) {
          await attachPageTarget(activeRpc, ti);
        }
        lastHealthCheckAt = Date.now();
      } catch {
        dropActiveRpc();
      }
    } else if (currentBundle.enabled && Date.now() - lastHealthCheckAt >= HEALTH_CHECK_INTERVAL_MS) {
      lastHealthCheckAt = Date.now();
      const revLit = JSON.stringify(currentBundle.rev);
      const wantCss = Boolean(currentBundle.css);
      const checkExpr = wantCss
        ? `Boolean(document.getElementById("suzhe-codex-graphite-style")) && window.__suzheCodexGraphiteCssRev === ${revLit}`
        : `window.__suzheCodexGraphiteJsRev === ${revLit}`;
      for (const [tid, ent] of [...sessionsByTarget.entries()]) {
        if (!ent.sessionId) continue;
        try {
          const check = await activeRpc.call("Runtime.evaluate", { expression: checkExpr, returnByValue: true }, ent.sessionId, 3000);
          rpcFailures = 0;
          if (!check || !check.result || !check.result.value) {
            await syncSession(activeRpc, tid, ent);
          }
        } catch (err) {
          const msg = String((err && err.message) || "");
          if (/socket|timeout/i.test(msg)) {
            rpcFailures++;
            if (rpcFailures >= 2) {
              dropActiveRpc();
              break;
            }
          } else {
            sessionsByTarget.delete(tid);
          }
        }
      }
    }
  } finally {
    polling = false;
  }
};

const nextPollDelayMs = () => (!activeRpc && Date.now() < fastPollUntil ? 80 : 3000);
const schedulePoll = () => {
  setTimeout(async () => {
    try {
      await pollTick();
    } catch {}
    schedulePoll();
  }, nextPollDelayMs());
};
await pollTick();
if (!activeRpc && isAutoAdoptActive()) {
  scheduleAdoptCheck("startup", 300);
}
schedulePoll();
