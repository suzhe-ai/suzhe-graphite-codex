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
      "  --port <num>    Loopback CDP port (default: config.json or 9335)",
      "  --restart       Close any running non-CDP Codex process before launching",
      "  --exe <path>    Override path to the Codex Desktop binary",
      "  --home <dir>    Override home directory",
      "  -h, --help      Show this help message"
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

const wantRestart = flag("--restart");
const home = path.resolve(homeOpt.value || os.homedir());
const runtimeDir = path.join(home, ".codex", "suzhe-graphite");
const daemonPath = path.join(runtimeDir, "daemon.mjs");
const daemonVbs = path.join(
  process.env.APPDATA || path.join(home, "AppData", "Roaming"),
  "Microsoft",
  "Windows",
  "Start Menu",
  "Programs",
  "Startup",
  "SuzheCodexGraphiteDaemon.vbs"
);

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
      const cmd = fs.existsSync(daemonVbs)
        ? `wscript.exe "${daemonVbs}"`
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

ensureDaemonRunning();

const existing = await probeCdp(cdpPort);
if (Array.isArray(existing)) {
  if (existing.some(isCodexPage)) {
    await bringExistingToFront(existing);
    if (fs.existsSync(daemonPath)) {
      try {
        execFileSync(process.execPath, [daemonPath, "--once", "--port", String(cdpPort), "--quiet"], { stdio: "ignore", timeout: 6000 });
      } catch {}
    }
    process.exit(0);
  }
  console.error(
    `[suzhe-graphite-codex] Port 127.0.0.1:${cdpPort} is already occupied by a non-Codex CDP service. Reinstall or launch with a free port via --port <num>.`
  );
  process.exit(1);
}

if (process.platform === "win32") {
  const exe = findCodexExeWin();
  if (!exe) {
    console.error("[suzhe-graphite-codex] OpenAI Codex Desktop was not found. Pass --exe <path> or set CODEX_GRAPHITE_EXE.");
    process.exit(1);
  }
  if (wantRestart && isNonCdpCodexRunningWin(exe)) {
    await stopNonCdpCodexWin(exe);
  }
  const roaming = !homeOpt.present && process.env.APPDATA ? process.env.APPDATA : path.join(home, "AppData", "Roaming");
  const officialUserDataDir = path.join(roaming, "Codex", "web", "Codex");
  const launchArgs = [
    `--user-data-dir=${officialUserDataDir}`,
    `--remote-debugging-port=${cdpPort}`,
    "--remote-debugging-address=127.0.0.1"
  ];
  const launchArgsStr = `--user-data-dir="${officialUserDataDir}" --remote-debugging-port=${cdpPort} --remote-debugging-address=127.0.0.1`;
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
          env: { ...process.env, CDX_ALIAS: aliasExe, CDX_ARGS: launchArgsStr },
          stdio: "ignore"
        }
      );
      launchedViaAlias = true;
    } catch {}
  }
  if (!launchedViaAlias) {
    const cmd = `"${exe}" ${launchArgsStr}`;
    try {
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:CDX_LAUNCH } | Out-Null"
        ],
        { env: { ...process.env, CDX_LAUNCH: cmd }, stdio: "ignore" }
      );
    } catch {
      const child = spawn(exe, launchArgs, { detached: true, stdio: "ignore" });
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
    ["-a", appPath, "--args", `--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1"],
    { detached: true, stdio: "ignore" }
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
  let spawnErr = null;
  const child = spawn(bin, [`--remote-debugging-port=${cdpPort}`, "--remote-debugging-address=127.0.0.1"], {
    detached: true,
    stdio: "ignore"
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
