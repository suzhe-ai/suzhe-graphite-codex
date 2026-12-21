#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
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

const langOpt = readOption("--lang");
const rawLang = (langOpt.value || "en").toLowerCase();
if (langOpt.missing || !["en", "zh", "zh-cn"].includes(rawLang)) {
  console.error("[suzhe-graphite-codex] Invalid or missing value for --lang (expected: en | zh).");
  process.exit(1);
}
const isZh = rawLang.startsWith("zh");

if (flag("--help") || flag("-h")) {
  console.log(
    (isZh
      ? [
          "用法: node scripts/uninstall.mjs [选项]",
          "",
          "无损卸载 Suzhe Graphite 皮肤，停止本机守护进程并恢复最近一次备份。",
          "",
          "选项:",
          "  --backup <dir>    指定要恢复的备份目录",
          "  --port <num>      指定本机 CDP 回环端口（默认: 读取已安装配置或 9335）",
          "  --home <dir>      指定自定义用户主目录（用于沙箱测试，不触碰宿主进程与自启）",
          "  --lang <en|zh>    命令行输出语言（默认: en）",
          "  -h, --help        显示此帮助信息"
        ]
      : [
          "Usage: node scripts/uninstall.mjs [options]",
          "",
          "Cleanly uninstall Suzhe Graphite, stop the local daemon, and restore backup files.",
          "",
          "Options:",
          "  --backup <dir>    Restore from a specific backup directory",
          "  --port <num>      Loopback CDP port (default: installed config or 9335)",
          "  --home <dir>      Target a custom home directory (isolated sandbox; host untouched)",
          "  --lang <en|zh>    CLI output language (default: en)",
          "  -h, --help        Show this help message"
        ]
    ).join("\n")
  );
  process.exit(0);
}

const homeOpt = readOption("--home");
if (homeOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --home.");
  process.exit(1);
}
const backupOpt = readOption("--backup");
if (backupOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --backup.");
  process.exit(1);
}
const portOpt = readOption("--port");
if (portOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --port.");
  process.exit(1);
}

const explicitHome = homeOpt.value;
const home = path.resolve(explicitHome || os.homedir());
const runtimeDir = path.join(home, ".codex", "suzhe-graphite");
const userDir = path.join(runtimeDir, "user");
const daemonTarget = path.join(runtimeDir, "daemon.mjs");
const pidFile = path.join(runtimeDir, "daemon.pid");
const markerFile = path.join(runtimeDir, "installed.json");
const promptTarget = path.join(home, ".codex", "AGENTS.md");

const readInstalledPort = () => {
  for (const p of [markerFile, path.join(userDir, "config.json")]) {
    try {
      if (!fs.existsSync(p)) continue;
      const obj = JSON.parse(fs.readFileSync(p, "utf8")) || {};
      const n = Number(obj.cdpPort);
      if (Number.isInteger(n) && n >= 1024 && n <= 65535) return n;
    } catch {}
  }
  return 9335;
};

const rawPort = portOpt.present ? portOpt.value : process.env.CODEX_GRAPHITE_CDP_PORT || readInstalledPort();
const cdpPort = Number(rawPort);
if (!Number.isInteger(cdpPort) || cdpPort < 1024 || cdpPort > 65535) {
  console.error(`[suzhe-graphite-codex] Invalid --port value: ${rawPort}`);
  process.exit(1);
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

const hasAnything = fs.existsSync(markerFile) || fs.existsSync(daemonTarget) || fs.existsSync(pidFile) || fs.existsSync(userDir);
if (!hasAnything && !backupOpt.present) {
  console.log(
    isZh
      ? `[suzhe-graphite-codex] 未在 ${runtimeDir} 检测到已安装的皮肤。`
      : `[suzhe-graphite-codex] No suzhe-graphite-codex installation found under ${runtimeDir}.`
  );
  process.exit(0);
}

let marker = {};
if (fs.existsSync(markerFile)) {
  try {
    marker = JSON.parse(fs.readFileSync(markerFile, "utf8")) || {};
  } catch {}
}

if (!explicitHome) {
  if (process.platform === "darwin") {
    const plist = marker.startupEntry || path.join(home, "Library", "LaunchAgents", "ai.suzhe.codex-graphite.plist");
    if (plist) {
      const uid = typeof process.getuid === "function" ? process.getuid() : null;
      try {
        if (uid !== null) execFileSync("launchctl", ["bootout", `gui/${uid}`, plist], { stdio: "ignore" });
      } catch {}
      try {
        execFileSync("launchctl", ["unload", "-w", plist], { stdio: "ignore" });
      } catch {}
      if (fs.existsSync(plist)) fs.rmSync(plist, { force: true });
    }
  } else if (process.platform === "win32") {
    const defaultStartupVbs = path.join(
      process.env.APPDATA || path.join(home, "AppData", "Roaming"),
      "Microsoft",
      "Windows",
      "Start Menu",
      "Programs",
      "Startup",
      "SuzheCodexGraphiteDaemon.vbs"
    );
    for (const p of [marker.startupEntry, defaultStartupVbs]) {
      if (p && fs.existsSync(p)) fs.rmSync(p, { force: true });
    }
  } else {
    const defaultDesktop = path.join(
      process.env.XDG_CONFIG_HOME || path.join(home, ".config"),
      "autostart",
      "suzhe-graphite-codex.desktop"
    );
    for (const p of [marker.startupEntry, defaultDesktop]) {
      if (p && fs.existsSync(p)) fs.rmSync(p, { force: true });
    }
  }
}

if (fs.existsSync(pidFile)) {
  if (!explicitHome) {
    try {
      const info = JSON.parse(fs.readFileSync(pidFile, "utf8"));
      const pid = Number(info && info.pid);
      if (isOwnDaemonPid(pid)) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {}
      }
    } catch {}
  }
  fs.rmSync(pidFile, { force: true });
}

if (!explicitHome && fs.existsSync(daemonTarget)) {
  try {
    execFileSync(process.execPath, [daemonTarget, "--cleanup", "--port", String(cdpPort)], {
      stdio: "inherit",
      timeout: 8000
    });
  } catch {}
}

let backupDirToRestore = backupOpt.value ? path.resolve(backupOpt.value) : "";
if (!backupDirToRestore && marker.initialBackup && fs.existsSync(marker.initialBackup)) {
  backupDirToRestore = marker.initialBackup;
}
if (!backupDirToRestore && marker.backup) {
  backupDirToRestore = marker.backup;
}

if (!explicitHome) {
  if (Array.isArray(marker.createdShortcuts)) {
    for (const lnk of marker.createdShortcuts) {
      if (lnk && fs.existsSync(lnk)) fs.rmSync(lnk, { force: true });
    }
  }
  if (process.platform === "win32") {
    try {
      const psScript = [
        "$targets = @(",
        "  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Codex (Graphite).lnk'),",
        "  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex (Graphite).lnk')",
        ")",
        "foreach ($lnk in $targets) { if (Test-Path -LiteralPath $lnk) { Remove-Item -LiteralPath $lnk -Force -ErrorAction SilentlyContinue } }"
      ].join("\n");
      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psScript], { stdio: "ignore", timeout: 5000 });
    } catch {}
  }
}

if (fs.existsSync(markerFile)) fs.rmSync(markerFile, { force: true });

let restoredCount = 0;
let manifestForPrompt = null;
if (backupDirToRestore && fs.existsSync(path.join(backupDirToRestore, "manifest.json"))) {
  try {
    const mf = JSON.parse(fs.readFileSync(path.join(backupDirToRestore, "manifest.json"), "utf8")) || {};
    manifestForPrompt = mf;
    if (Array.isArray(mf.backedUp) && mf.backedUp.length) {
      fs.mkdirSync(userDir, { recursive: true });
      for (const f of mf.backedUp) {
        const src = path.join(backupDirToRestore, f);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(userDir, f));
          restoredCount++;
        }
      }
    } else {
      for (const f of ["custom.css", "custom.js", "config.json"]) {
        fs.rmSync(path.join(userDir, f), { force: true });
      }
    }
  } catch {}
} else {
  for (const f of ["custom.css", "custom.js", "config.json"]) {
    fs.rmSync(path.join(userDir, f), { force: true });
  }
}

const wasPromptInstalled =
  marker.promptInstalled === true || Boolean(manifestForPrompt && manifestForPrompt.promptInstalled === true);
if (wasPromptInstalled) {
  const promptBakDir =
    (backupOpt.present && backupDirToRestore) ||
    (marker.promptBackup && fs.existsSync(marker.promptBackup) ? marker.promptBackup : backupDirToRestore);
  const savedPrompt = promptBakDir ? path.join(promptBakDir, "AGENTS.md") : "";
  const hadPromptBefore =
    typeof marker.hadPrompt === "boolean"
      ? marker.hadPrompt
      : Boolean(manifestForPrompt && manifestForPrompt.hadPrompt === true);
  if (savedPrompt && fs.existsSync(savedPrompt)) {
    fs.mkdirSync(path.dirname(promptTarget), { recursive: true });
    fs.copyFileSync(savedPrompt, promptTarget);
    restoredCount++;
  } else if (!hadPromptBefore && fs.existsSync(promptTarget)) {
    fs.rmSync(promptTarget, { force: true });
  }
}

for (const leftover of ["daemon.mjs", "daemon-silent.vbs", "launch-codex.mjs", "launch-codex-silent.vbs", "codex.ico"]) {
  fs.rmSync(path.join(runtimeDir, leftover), { force: true });
}

console.log(
  isZh
    ? `[suzhe-graphite-codex] 已无损卸载 Suzhe Graphite 并清理运行文件（已恢复备份文件=${restoredCount}）。`
    : `[suzhe-graphite-codex] Restored Codex Desktop cleanly and stopped Suzhe Graphite daemon (restored=${restoredCount}).`
);
