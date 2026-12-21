#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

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
      "Usage: node scripts/launch-codex.mjs [options]",
      "",
      "Launch OpenAI Codex Desktop with loopback CDP enabled (127.0.0.1) and start Suzhe Graphite.",
      "",
      "Options:",
      "  --port <num>      Loopback CDP port (default: config.json or 9335)",
      "  --restart         Close any running non-CDP Codex process before launching",
      "  --force-restart   Always restart running Codex (even if CDP is active) and re-inject",
      "  --dry-run         Print resolved executable, arguments, and proxy env as JSON without launching",
      "  --exe <path>      Override path to the Codex Desktop binary",
      "  --home <dir>      Override home directory",
      "  -h, --help        Show this help message"
    ].join("\n")
  );
  process.exit(0);
}

const homeOpt = readOption("--home");
if (homeOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --home.");
  process.exit(1);
}
const portOpt = readOption("--port");
if (portOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --port.");
  process.exit(1);
}
const exeOpt = readOption("--exe");
if (exeOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --exe.");
  process.exit(1);
}

const forceRestart = flag("--force-restart");
const wantRestart = flag("--restart") || forceRestart;
const dryRun = flag("--dry-run");
const explicitHome = homeOpt.present;
const home = path.resolve(homeOpt.value || os.homedir());
const runtimeDir = path.join(home, ".codex", "suzhe-graphite");
const daemonPath = path.join(runtimeDir, "daemon.mjs");
const daemonSilentVbs = path.join(runtimeDir, "daemon-silent.vbs");
const daemonVbs = path.join(
  process.env.APPDATA || path.join(home, "AppData", "Roaming"),
  "Microsoft",
  "Windows",
  "Start Menu",
  "Programs",
  "Startup",
  "SuzheCodexGraphiteDaemon.vbs"
);

const SAFE_PROXY_RE = /^--(?:proxy-server|proxy-bypass-list|proxy-pac-url|no-proxy-server|proxy-auto-detect)(?:=[^\s"]+|="[^"]*")?$/i;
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

const ensureLoopbackBypass = (raw) => {
  const merged = normalizeNoProxyList([raw || "", "localhost", "127.0.0.1", "::1"].filter(Boolean).join(","));
  return merged || "localhost,127.0.0.1,::1";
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
    const bypass = ensureLoopbackBypass(out.NO_PROXY || out.no_proxy || "");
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

const sanitizeProxyArgs = (arr) => {
  if (!Array.isArray(arr)) return [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    if (typeof item !== "string") continue;
    const unquoted = item.trim().replace(/="([^"]*)"/, "=$1");
    if (!SAFE_PROXY_RE.test(unquoted)) continue;
    const key = unquoted.split("=")[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(unquoted);
  }
  return out;
};

const deriveProxyEnvFromArgs = (proxyArgs) => {
  const raw = {};
  for (const arg of proxyArgs) {
    const eq = arg.indexOf("=");
    if (eq < 0) {
      if (arg.toLowerCase() === "--no-proxy-server") return {};
      continue;
    }
    const flagKey = arg.slice(0, eq).toLowerCase();
    const val = arg.slice(eq + 1).trim();
    if (flagKey === "--proxy-server" && val) {
      if (val.includes("=")) {
        for (const seg of val.split(";")) {
          const kv = seg.split("=");
          if (kv.length !== 2) continue;
          const scheme = kv[0].trim().toLowerCase();
          const url = normalizeProxyEndpointUrl(kv[1]);
          if (!url) continue;
          if (scheme === "http") raw.HTTP_PROXY = url;
          else if (scheme === "https") raw.HTTPS_PROXY = url;
          else if (scheme === "socks" || scheme === "all") raw.ALL_PROXY = url;
        }
      } else {
        const url = normalizeProxyEndpointUrl(val);
        if (url) {
          raw.HTTP_PROXY = url;
          raw.HTTPS_PROXY = url;
          raw.ALL_PROXY = url;
        }
      }
    } else if (flagKey === "--proxy-bypass-list" && val) {
      const np = normalizeNoProxyList(val);
      if (np) raw.NO_PROXY = np;
    }
  }
  return sanitizeProxyEnvMap(raw);
};

const discoverWinInetProxyEnv = () => {
  if (process.platform !== "win32" || explicitHome) return {};
  try {
    const ps = [
      "$k = Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' -ErrorAction SilentlyContinue",
      "if ($k -and $k.ProxyEnable -eq 1 -and $k.ProxyServer) {",
      "  ConvertTo-Json -InputObject @{ server = [string]$k.ProxyServer; bypass = [string]$k.ProxyOverride } -Compress",
      "}"
    ].join("\n");
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 3500
    }).trim();
    if (!out) return {};
    const parsed = JSON.parse(out);
    const serverStr = String((parsed && parsed.server) || "").trim();
    if (!serverStr) return {};
    const bypassRaw = String((parsed && parsed.bypass) || "localhost;127.0.0.1;<local>").replace(/\s+/g, "");
    return deriveProxyEnvFromArgs([`--proxy-server=${serverStr}`, `--proxy-bypass-list=${bypassRaw}`]);
  } catch {
    return {};
  }
};

const readUserConfig = () => {
  try {
    const p = path.join(runtimeDir, "user", "config.json");
    if (!fs.existsSync(p)) return {};
    return JSON.parse(fs.readFileSync(p, "utf8")) || {};
  } catch {
    return {};
  }
};

const resolveCodexProxyProfile = () => {
  const cfg = readUserConfig();
  const proxyArgs = sanitizeProxyArgs(cfg.proxyArgs);
  const fromArgs = deriveProxyEnvFromArgs(proxyArgs);
  const fromProc = explicitHome ? {} : sanitizeProxyEnvMap(process.env);
  const hasAny = Object.keys(fromProc).length > 0 || Object.keys(fromArgs).length > 0;
  const fromWinInet = hasAny ? {} : discoverWinInetProxyEnv();
  const proxyEnv = sanitizeProxyEnvMap({ ...fromWinInet, ...fromArgs, ...fromProc });
  return { proxyArgs, proxyEnv };
};

const readConfiguredPort = () => {
  for (const p of [path.join(runtimeDir, "user", "config.json"), path.join(runtimeDir, "installed.json")]) {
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
if (exeOpt.present && !fs.existsSync(exeOpt.value)) {
  console.error(`[suzhe-graphite-codex] Custom --exe path does not exist: ${exeOpt.value}`);
  process.exit(1);
}

const isCodexPage = (t) => t && t.type === "page" && /^app:\/\/-\/index\.html(?:[?#]|$)/i.test(String(t.url || ""));

const probeCdp = (port) =>
  new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: "/json/list", timeout: 1200 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(null);
        return;
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch {
          resolve(null);
        }
      });
    });
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
    req.on("error", () => resolve(null));
  });

const ensureDaemonRunning = () => {
  const pidFile = path.join(runtimeDir, "daemon.pid");
  if (fs.existsSync(pidFile)) {
    try {
      const info = JSON.parse(fs.readFileSync(pidFile, "utf8"));
      const pid = Number(info && info.pid);
      if (Number.isInteger(pid) && pid > 0) {
        process.kill(pid, 0);
        return;
      }
    } catch {}
  }
  if (!fs.existsSync(daemonPath)) return;
  if (process.platform === "win32") {
    try {
      const vbs = fs.existsSync(daemonSilentVbs) ? daemonSilentVbs : fs.existsSync(daemonVbs) ? daemonVbs : "";
      const cmd = vbs
        ? `wscript.exe "${vbs}"`
        : `"${process.execPath}" "${daemonPath}" --keep-alive --quiet --port ${cdpPort}`;
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:CDX_CMD } | Out-Null"
        ],
        { env: { ...process.env, CDX_CMD: cmd }, stdio: "ignore" }
      );
      return;
    } catch {}
  }
  try {
    const child = spawn(process.execPath, [daemonPath, "--keep-alive", "--quiet", "--port", String(cdpPort)], {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.on("error", () => {});
    child.unref();
  } catch {}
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
  if (exeOpt.value || process.env.CODEX_GRAPHITE_EXE) return "";
  const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  const winApps = path.join(localAppData, "Microsoft", "WindowsApps");
  const candidates = [path.join(winApps, "chatgpt-desktop.exe")];
  try {
    const pfn = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$p = Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1; if ($p) { $p.PackageFamilyName }"
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
    if (pfn) candidates.push(path.join(winApps, pfn, "chatgpt-desktop.exe"));
  } catch {}
  for (const cand of candidates) {
    if (winAliasExists(cand)) return cand;
  }
  return "";
};

const findCodexExeWin = () => {
  const override = exeOpt.value || process.env.CODEX_GRAPHITE_EXE || "";
  if (override && fs.existsSync(override)) return override;
  try {
    const installLoc = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$p = Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1; if ($p) { $p.InstallLocation }"
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
    if (installLoc) {
      for (const rel of ["app\\ChatGPT.exe", "app\\Codex.exe"]) {
        const cand = path.join(installLoc, rel);
        if (fs.existsSync(cand)) return cand;
      }
    }
  } catch {}
  const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  for (const cand of [
    path.join(localAppData, "Programs", "Codex", "Codex.exe"),
    path.join(localAppData, "Programs", "OpenAI Codex", "Codex.exe")
  ]) {
    if (fs.existsSync(cand)) return cand;
  }
  return "";
};

const isNonCdpCodexRunningWin = (exePath) => {
  try {
    const base = path.basename(exePath).replace(/\.exe$/i, "");
    const out = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `$p = Get-CimInstance Win32_Process -Filter "Name='${base}.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -eq $env:CDX_EXE }; if ($p) { 'running' }`
      ],
      { encoding: "utf8", env: { ...process.env, CDX_EXE: exePath }, stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
    return out === "running";
  } catch {
    return false;
  }
};

const stopNonCdpCodexWin = async (exePath) => {
  try {
    const base = path.basename(exePath).replace(/\.exe$/i, "");
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Get-CimInstance Win32_Process -Filter "Name='${base}.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -eq $env:CDX_EXE } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
      ],
      { env: { ...process.env, CDX_EXE: exePath }, stdio: "ignore" }
    );
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 250));
      if (!isNonCdpCodexRunningWin(exePath)) break;
    }
  } catch {}
};

const bringExistingToFront = async (list) => {
  const page = Array.isArray(list) ? list.find((t) => isCodexPage(t) && t.webSocketDebuggerUrl) : null;
  if (!page) return;
  try {
    const u = new URL(page.webSocketDebuggerUrl);
    const ws = new WebSocket(`ws://127.0.0.1:${cdpPort}${u.pathname}${u.search}`);
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timeout")), 2000);
      ws.addEventListener("open", () => {
        clearTimeout(t);
        resolve();
      });
      ws.addEventListener("error", reject);
    });
    ws.send(JSON.stringify({ id: 1, method: "Page.bringToFront", params: {} }));
    await new Promise((r) => setTimeout(r, 150));
    ws.close();
  } catch {}
};

const waitAndInject = async () => {
  for (let i = 0; i < 85; i++) {
    await new Promise((r) => setTimeout(r, 80));
    const ready = await probeCdp(cdpPort);
    if (Array.isArray(ready) && ready.some(isCodexPage)) {
      if (fs.existsSync(daemonPath)) {
        try {
          execFileSync(process.execPath, [daemonPath, "--once", "--port", String(cdpPort), "--quiet"], { stdio: "ignore", timeout: 6000 });
        } catch {}
      }
      return true;
    }
  }
  return false;
};

const { proxyArgs, proxyEnv } = resolveCodexProxyProfile();
const launchEnv = { ...process.env, ...proxyEnv };

if (dryRun) {
  let resolvedExe = exeOpt.value || process.env.CODEX_GRAPHITE_EXE || "";
  let resolvedAlias = "";
  let previewArgs = [`--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1", ...proxyArgs];
  if (process.platform === "win32") {
    const roaming = !homeOpt.present && process.env.APPDATA ? process.env.APPDATA : path.join(home, "AppData", "Roaming");
    const officialUserDataDir = path.join(roaming, "Codex", "web", "Codex");
    resolvedExe = findCodexExeWin();
    resolvedAlias = findCodexAliasWin();
    previewArgs = [`--user-data-dir=${officialUserDataDir}`, ...previewArgs];
  } else if (process.platform === "darwin") {
    const candidates = [resolvedExe, path.join(home, "Applications", "Codex.app"), "/Applications/Codex.app"].filter(Boolean);
    resolvedExe = candidates.find((p) => fs.existsSync(p)) || resolvedExe;
  } else {
    const candidates = [resolvedExe, "/opt/Codex/codex", path.join(home, ".local", "bin", "codex"), "codex"].filter(Boolean);
    resolvedExe = candidates.find((c) => c === "codex" || fs.existsSync(c)) || "codex";
  }
  console.log(
    JSON.stringify(
      {
        platform: process.platform,
        cdpPort,
        exe: resolvedExe,
        aliasExe: resolvedAlias,
        args: previewArgs,
        proxyEnv
      },
      null,
      2
    )
  );
  process.exit(0);
}

ensureDaemonRunning();

const existing = await probeCdp(cdpPort);
if (Array.isArray(existing)) {
  if (existing.some(isCodexPage)) {
    if (!forceRestart) {
      await bringExistingToFront(existing);
      if (fs.existsSync(daemonPath)) {
        try {
          execFileSync(process.execPath, [daemonPath, "--once", "--port", String(cdpPort), "--quiet"], { stdio: "ignore", timeout: 6000 });
        } catch {}
      }
      process.exit(0);
    }
  } else {
    console.error(
      `[suzhe-graphite-codex] Port 127.0.0.1:${cdpPort} is already occupied by a non-Codex CDP service. Reinstall or launch with a free port via --port <num>.`
    );
    process.exit(1);
  }
}

if (process.platform === "win32") {
  const exe = findCodexExeWin();
  if (!exe) {
    console.error("[suzhe-graphite-codex] OpenAI Codex Desktop was not found. Pass --exe <path> or set CODEX_GRAPHITE_EXE.");
    process.exit(1);
  }
  if (forceRestart || (wantRestart && isNonCdpCodexRunningWin(exe))) {
    await stopNonCdpCodexWin(exe);
  }
  const roaming = !homeOpt.present && process.env.APPDATA ? process.env.APPDATA : path.join(home, "AppData", "Roaming");
  const officialUserDataDir = path.join(roaming, "Codex", "web", "Codex");
  const launchArgs = [
    `--user-data-dir=${officialUserDataDir}`,
    `--remote-debugging-port=${cdpPort}`,
    "--remote-debugging-address=127.0.0.1",
    ...proxyArgs
  ];
  const launchArgsStr = [`--user-data-dir="${officialUserDataDir}"`, `--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1", ...proxyArgs].join(" ");
  const aliasExe = findCodexAliasWin();
  let launchedViaAlias = false;
  if (aliasExe) {
    try {
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Start-Process -FilePath $env:CDX_ALIAS -ArgumentList $env:CDX_ARGS"
        ],
        {
          env: { ...launchEnv, CDX_ALIAS: aliasExe, CDX_ARGS: launchArgsStr },
          stdio: "ignore"
        }
      );
      launchedViaAlias = true;
    } catch {}
  }
  if (!launchedViaAlias) {
    let startedDirect = false;
    try {
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Start-Process -FilePath $env:CDX_EXE -ArgumentList $env:CDX_ARGS"
        ],
        { env: { ...launchEnv, CDX_EXE: exe, CDX_ARGS: launchArgsStr }, stdio: "ignore" }
      );
      startedDirect = true;
    } catch {}
    if (!startedDirect) {
      const child = spawn(exe, launchArgs, { detached: true, stdio: "ignore", env: launchEnv });
      child.on("error", () => {});
      child.unref();
    }
  }
  const ok = await waitAndInject();
  if (!ok) {
    const msg = `Codex did not expose CDP port ${cdpPort}. If stock Codex is already running (or in the system tray), quit it completely and launch Codex (Graphite) again, or run with --restart.`;
    console.error(`[suzhe-graphite-codex] ${msg}`);
    if (!process.stdout.isTTY && isNonCdpCodexRunningWin(exe)) {
      try {
        execFileSync(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "(New-Object -ComObject WScript.Shell).Popup($env:CDX_MSG, 15, 'Suzhe Graphite for Codex', 48) | Out-Null"
          ],
          { env: { ...process.env, CDX_MSG: msg }, stdio: "ignore", timeout: 18000 }
        );
      } catch {}
    }
    process.exit(1);
  }
} else if (process.platform === "darwin") {
  const override = exeOpt.value || process.env.CODEX_GRAPHITE_EXE || "";
  const candidates = [override, path.join(home, "Applications", "Codex.app"), "/Applications/Codex.app"].filter(Boolean);
  const appPath = candidates.find((p) => fs.existsSync(p));
  if (!appPath) {
    console.error("[suzhe-graphite-codex] Codex.app not found in ~/Applications or /Applications. Pass --exe <path>.");
    process.exit(1);
  }
  if (wantRestart) {
    try {
      execFileSync("osascript", ["-e", 'tell application "Codex" to quit'], { stdio: "ignore" });
      await new Promise((r) => setTimeout(r, 1200));
    } catch {}
  }
  const child = spawn(
    "open",
    ["-a", appPath, "--args", `--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1", ...proxyArgs],
    { detached: true, stdio: "ignore", env: launchEnv }
  );
  child.on("error", () => {});
  child.unref();
  const ok = await waitAndInject();
  if (!ok) {
    console.error(
      `[suzhe-graphite-codex] Codex.app did not expose CDP port ${cdpPort}. Quit any running Codex instance (Cmd+Q) or re-run with --restart.`
    );
    process.exit(1);
  }
} else {
  const override = exeOpt.value || process.env.CODEX_GRAPHITE_EXE || "";
  const candidates = [override, "/opt/Codex/codex", path.join(home, ".local", "bin", "codex"), "codex"].filter(Boolean);
  const bin = candidates.find((c) => c === "codex" || fs.existsSync(c)) || "codex";
  if (wantRestart) {
    try {
      execFileSync("pkill", ["-f", bin], { stdio: "ignore" });
      await new Promise((r) => setTimeout(r, 500));
    } catch {}
  }
  let spawnErr = null;
  const child = spawn(bin, [`--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1", ...proxyArgs], {
    detached: true,
    stdio: "ignore",
    env: launchEnv
  });
  child.on("error", (err) => {
    spawnErr = err;
  });
  child.unref();
  await new Promise((r) => setTimeout(r, 150));
  if (spawnErr) {
    console.error(`[suzhe-graphite-codex] Failed to launch "${bin}": ${spawnErr.message}. Pass --exe <path> or set CODEX_GRAPHITE_EXE.`);
    process.exit(1);
  }
  const ok = await waitAndInject();
  if (!ok) {
    console.error(
      `[suzhe-graphite-codex] Codex did not expose CDP port ${cdpPort}. Quit any running Codex instance first and relaunch.`
    );
    process.exit(1);
  }
}
