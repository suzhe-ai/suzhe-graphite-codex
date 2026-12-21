#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (!Number.isFinite(nodeMajor) || nodeMajor < 22) {
  console.error(`[suzhe-graphite-codex] Node.js 22 or newer is required (detected ${process.versions.node}).`);
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));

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
          "用法: node scripts/install.mjs [选项]",
          "",
          "为本机 OpenAI Codex Desktop 无损安装 Suzhe Graphite 皮肤（零修改 app.asar，自动备份）。",
          "",
          "选项:",
          "  --with-prompt           可选：同步安装配套全局工程协作规则至 ~/.codex/AGENTS.md（先自动备份原文件）",
          "  --prompt-lang <zh|en>   选择配套规则语言：zh = prompts/AGENTS.md（默认），en = prompts/AGENTS.en.md",
          "  --skip-prompt           显式跳过 AGENTS.md 安装（默认行为，不改动现有 AGENTS.md）",
          "  --dry-run               仅演练，不写入任何文件",
          "  --port <num>            指定本机 CDP 回环端口（默认: 保留已有配置或 9335）",
          "  --no-shortcuts          跳过创建桌面 / 开始菜单快捷方式",
          "  --no-autostart          跳过注册用户级开机自启守护进程",
          "  --home <dir>            指定自定义用户主目录（用于沙箱测试）",
          "  --lang <en|zh>          命令行输出语言（默认: en）",
          "  -h, --help              显示此帮助信息"
        ]
      : [
          "Usage: node scripts/install.mjs [options]",
          "",
          "Install Suzhe Graphite for OpenAI Codex Desktop (zero app.asar edits, manifest-backed backup).",
          "",
          "Options:",
          "  --with-prompt           Opt-in: also install companion cadence rules to ~/.codex/AGENTS.md (backs up existing file)",
          "  --prompt-lang <zh|en>   Companion prompt language: zh = prompts/AGENTS.md (default), en = prompts/AGENTS.en.md",
          "  --skip-prompt           Explicitly skip AGENTS.md installation (default behaviour; existing file untouched)",
          "  --dry-run               Preview actions without writing to disk",
          "  --port <num>            Loopback CDP port (default: keep existing config or 9335)",
          "  --no-shortcuts          Skip Desktop / Start Menu shortcut creation",
          "  --no-autostart          Skip user-level autostart registration",
          "  --home <dir>            Target a custom home directory (sandbox testing)",
          "  --lang <en|zh>          CLI output language (default: en)",
          "  -h, --help              Show this help message"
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
const portOpt = readOption("--port");
if (portOpt.missing) {
  console.error("[suzhe-graphite-codex] Missing value for --port.");
  process.exit(1);
}
const promptLangOpt = readOption("--prompt-lang");
const rawPromptLang = (promptLangOpt.value || "zh").toLowerCase();
if (promptLangOpt.missing || !["zh", "zh-cn", "en"].includes(rawPromptLang)) {
  console.error("[suzhe-graphite-codex] Invalid or missing value for --prompt-lang (expected: zh | en).");
  process.exit(1);
}
const promptLang = rawPromptLang === "en" ? "en" : "zh";
const promptRel = promptLang === "en" ? "prompts/AGENTS.en.md" : "prompts/AGENTS.md";

const dryRun = flag("--dry-run");
const noShortcuts = flag("--no-shortcuts");
const noAutostart = flag("--no-autostart");
const installPrompt = flag("--with-prompt") && !flag("--skip-prompt");
const explicitHome = homeOpt.value;
const home = path.resolve(explicitHome || os.homedir());
const codexRootDir = path.join(home, ".codex");
const promptSource = path.join(repoRoot, promptRel);
const promptTarget = path.join(codexRootDir, "AGENTS.md");

if (installPrompt && !fs.existsSync(promptSource)) {
  console.error(`[suzhe-graphite-codex] Missing companion prompt file: ${promptRel}`);
  process.exit(1);
}

const runtimeDir = path.join(home, ".codex", "suzhe-graphite");
const userDir = path.join(runtimeDir, "user");
const currentConfigPath = path.join(userDir, "config.json");

let prevConfig = {};
if (fs.existsSync(currentConfigPath)) {
  try {
    prevConfig = JSON.parse(fs.readFileSync(currentConfigPath, "utf8")) || {};
  } catch {}
}

const prevPort = Number(prevConfig.cdpPort);
const validPrevPort = Number.isInteger(prevPort) && prevPort >= 1024 && prevPort <= 65535 ? prevPort : 9335;
const rawPort = portOpt.present ? portOpt.value : process.env.CODEX_GRAPHITE_CDP_PORT || validPrevPort;
const cdpPort = Number(rawPort);
if (!Number.isInteger(cdpPort) || cdpPort < 1024 || cdpPort > 65535) {
  console.error(`[suzhe-graphite-codex] Invalid --port value: ${rawPort}`);
  process.exit(1);
}

const backupRoot = path.join(runtimeDir, "backups");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const backupDir = path.join(backupRoot, stamp);
const markerFile = path.join(runtimeDir, "installed.json");

let prevMarker = null;
if (fs.existsSync(markerFile)) {
  try {
    prevMarker = JSON.parse(fs.readFileSync(markerFile, "utf8")) || null;
  } catch {}
}
const initialBackup = (prevMarker && (prevMarker.initialBackup || prevMarker.backup)) || backupDir;

const daemonSrc = path.join(repoRoot, "scripts", "daemon.mjs");
const launcherSrc = path.join(repoRoot, "scripts", "launch-codex.mjs");
const daemonTarget = path.join(runtimeDir, "daemon.mjs");
const launcherTarget = path.join(runtimeDir, "launch-codex.mjs");
const launchVbsTarget = path.join(runtimeDir, "launch-codex-silent.vbs");
const daemonVbsTarget = path.join(runtimeDir, "daemon-silent.vbs");
const iconTarget = path.join(runtimeDir, "codex.ico");
const cssSrc = path.join(repoRoot, "theme", "custom.css");
const jsSrc = path.join(repoRoot, "theme", "custom.js");

if (!fs.existsSync(cssSrc) || !fs.existsSync(jsSrc)) {
  console.error("[suzhe-graphite-codex] Missing theme/custom.css or theme/custom.js. Run `node scripts/build.mjs` first.");
  process.exit(1);
}

const defaultConfig = {
  enabled: true,
  autoAdopt: true,
  cdpPort,
  modules: {
    customCss: true,
    customJs: true
  }
};

const nextConfig = {
  ...defaultConfig,
  ...prevConfig,
  cdpPort,
  modules: { ...defaultConfig.modules, ...((prevConfig && prevConfig.modules) || {}) }
};

const writeUtf16LeBom = (filePath, text) => {
  const bom = Buffer.from([0xff, 0xfe]);
  const body = Buffer.from(text, "utf16le");
  fs.writeFileSync(filePath, Buffer.concat([bom, body]));
};

if (dryRun) {
  const promptNote = installPrompt ? ` + ${promptTarget} (${promptRel})` : "";
  console.log(
    isZh
      ? `[suzhe-graphite-codex] [dry-run] 将安装 v${pkg.version} 到 ${runtimeDir}（端口 127.0.0.1:${cdpPort}${promptNote}）`
      : `[suzhe-graphite-codex] [dry-run] Would install v${pkg.version} into ${runtimeDir} (port 127.0.0.1:${cdpPort}${promptNote})`
  );
  process.exit(0);
}

fs.mkdirSync(userDir, { recursive: true });
fs.mkdirSync(backupDir, { recursive: true });

const backedUp = [];
for (const fname of ["custom.css", "custom.js", "config.json"]) {
  const cur = path.join(userDir, fname);
  if (fs.existsSync(cur)) {
    fs.copyFileSync(cur, path.join(backupDir, fname));
    backedUp.push(fname);
  }
}

const prevPromptInstalled = Boolean(prevMarker && prevMarker.promptInstalled === true);
const existedPromptNow = fs.existsSync(promptTarget);
let promptInstalled = prevPromptInstalled;
let hadPrompt = prevPromptInstalled && typeof prevMarker.hadPrompt === "boolean" ? prevMarker.hadPrompt : false;
let promptBackup = prevPromptInstalled && prevMarker.promptBackup ? prevMarker.promptBackup : "";

if (installPrompt) {
  if (!prevPromptInstalled) {
    hadPrompt = existedPromptNow;
    promptBackup = backupDir;
    if (existedPromptNow) {
      fs.copyFileSync(promptTarget, path.join(backupDir, "AGENTS.md"));
      if (initialBackup !== backupDir && fs.existsSync(initialBackup) && !fs.existsSync(path.join(initialBackup, "AGENTS.md"))) {
        try {
          fs.copyFileSync(promptTarget, path.join(initialBackup, "AGENTS.md"));
        } catch {}
      }
    }
  } else if (existedPromptNow) {
    fs.copyFileSync(promptTarget, path.join(backupDir, "AGENTS.md"));
  }
  fs.mkdirSync(codexRootDir, { recursive: true });
  fs.copyFileSync(promptSource, promptTarget);
  promptInstalled = true;
}

fs.copyFileSync(cssSrc, path.join(userDir, "custom.css"));
fs.copyFileSync(jsSrc, path.join(userDir, "custom.js"));
fs.writeFileSync(currentConfigPath, JSON.stringify(nextConfig, null, 2) + "\n", "utf8");
fs.copyFileSync(daemonSrc, daemonTarget);
if (fs.existsSync(launcherSrc)) fs.copyFileSync(launcherSrc, launcherTarget);

const createdShortcuts = [];
let startupEntry = "";
let liveInjected = false;

if (process.platform === "win32") {
  const launchVbsBody = [
    'Set sh = CreateObject("WScript.Shell")',
    `sh.Run """${process.execPath}"" ""${launcherTarget}"" --port ${cdpPort} --restart", 0, False`,
    ""
  ].join("\r\n");
  writeUtf16LeBom(launchVbsTarget, launchVbsBody);
  const daemonVbsBody = [
    'Set sh = CreateObject("WScript.Shell")',
    `sh.Run """${process.execPath}"" ""${daemonTarget}"" --keep-alive --quiet --port ${cdpPort}", 0, False`,
    ""
  ].join("\r\n");
  writeUtf16LeBom(daemonVbsTarget, daemonVbsBody);
}

if (!explicitHome) {
  if (process.platform === "win32") {
    try {
      const iconSrc = execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "$p = Get-AppxPackage -Name 'OpenAI.Codex' -ErrorAction SilentlyContinue | Sort-Object Version -Descending | Select-Object -First 1; if ($p) { Join-Path $p.InstallLocation 'app\\resources\\chatgpt-app-dark.ico' }"
        ],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
      ).trim();
      if (iconSrc && fs.existsSync(iconSrc)) {
        fs.copyFileSync(iconSrc, iconTarget);
      }
    } catch {}

    if (!noAutostart) {
      const roaming = process.env.APPDATA || path.join(home, "AppData", "Roaming");
      const startupDir = path.join(roaming, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
      startupEntry = path.join(startupDir, "SuzheCodexGraphiteDaemon.vbs");
      try {
        fs.mkdirSync(startupDir, { recursive: true });
        const vbsBody = [
          'Set sh = CreateObject("WScript.Shell")',
          `sh.Run """${process.execPath}"" ""${daemonTarget}"" --keep-alive --quiet --port ${cdpPort}", 0, False`,
          ""
        ].join("\r\n");
        writeUtf16LeBom(startupEntry, vbsBody);
      } catch {
        startupEntry = "";
      }
    } else if (prevMarker && prevMarker.startupEntry && fs.existsSync(prevMarker.startupEntry)) {
      startupEntry = prevMarker.startupEntry;
    }

    if (!noShortcuts) {
      try {
        const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
        const roamingDir = process.env.APPDATA || path.join(home, "AppData", "Roaming");
        const officialUserDataDir = path.join(roamingDir, "Codex", "web", "Codex");
        const directAlias = path.join(localAppData, "Microsoft", "WindowsApps", "chatgpt-desktop.exe");
        let useDirectAlias = false;
        try {
          fs.lstatSync(directAlias);
          useDirectAlias = true;
        } catch {
          try {
            const dir = path.dirname(directAlias);
            useDirectAlias = fs.readdirSync(dir).some((n) => n.toLowerCase() === "chatgpt-desktop.exe");
          } catch {}
        }
        const psScript = [
          "$sh = New-Object -ComObject WScript.Shell",
          "$targets = @(",
          "  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Codex (Graphite).lnk'),",
          "  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Codex (Graphite).lnk')",
          ")",
          "$created = @()",
          "foreach ($lnk in $targets) {",
          "  $s = $sh.CreateShortcut($lnk)",
          "  if ($env:CDX_DIRECT) {",
          "    $s.TargetPath = $env:CDX_DIRECT",
          "    $s.Arguments = $env:CDX_DIRECT_ARGS",
          "  } else {",
          "    $s.TargetPath = 'wscript.exe'",
          "    $s.Arguments = '\"' + $env:CDX_VBS + '\"'",
          "  }",
          "  $s.WorkingDirectory = $env:CDX_DIR",
          "  $s.Description = 'OpenAI Codex Desktop with Suzhe Graphite Skin'",
          "  if (Test-Path -LiteralPath $env:CDX_ICO) { $s.IconLocation = $env:CDX_ICO + ',0' }",
          "  $s.Save()",
          "  $created += $lnk",
          "}",
          "ConvertTo-Json -InputObject @($created) -Compress"
        ].join("\n");
        const rawOut = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psScript], {
          encoding: "utf8",
          env: {
            ...process.env,
            CDX_VBS: launchVbsTarget,
            CDX_DIR: runtimeDir,
            CDX_ICO: iconTarget,
            CDX_DIRECT: useDirectAlias ? directAlias : "",
            CDX_DIRECT_ARGS: `--user-data-dir="${officialUserDataDir}" --remote-debugging-port=${cdpPort} --remote-debugging-address=127.0.0.1`
          },
          stdio: ["ignore", "pipe", "ignore"]
        }).trim();
        if (rawOut) {
          const arr = JSON.parse(rawOut);
          if (Array.isArray(arr)) createdShortcuts.push(...arr.filter((x) => typeof x === "string"));
        }
      } catch {}
    }

    try {
      const vbsToRun = startupEntry && fs.existsSync(startupEntry) ? startupEntry : daemonVbsTarget;
      const startCmd = fs.existsSync(vbsToRun)
        ? `wscript.exe "${vbsToRun}"`
        : `"${process.execPath}" "${daemonTarget}" --keep-alive --quiet --port ${cdpPort}`;
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          "Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:CDX_START } | Out-Null"
        ],
        { env: { ...process.env, CDX_START: startCmd }, stdio: "ignore" }
      );
    } catch {
      const child = spawn(process.execPath, [daemonTarget, "--keep-alive", "--quiet", "--port", String(cdpPort)], {
        detached: true,
        stdio: "ignore",
        windowsHide: true
      });
      child.unref();
    }
  } else if (process.platform === "darwin") {
    let loadedViaLaunchctl = false;
    if (!noAutostart) {
      try {
        const laDir = path.join(home, "Library", "LaunchAgents");
        fs.mkdirSync(laDir, { recursive: true });
        startupEntry = path.join(laDir, "ai.suzhe.codex-graphite.plist");
        const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const plist = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
          '<plist version="1.0"><dict>',
          "  <key>Label</key><string>ai.suzhe.codex-graphite</string>",
          "  <key>ProgramArguments</key><array>",
          `    <string>${xmlEsc(process.execPath)}</string>`,
          `    <string>${xmlEsc(daemonTarget)}</string>`,
          "    <string>--keep-alive</string><string>--quiet</string>",
          `    <string>--port</string><string>${cdpPort}</string>`,
          "  </array>",
          "  <key>RunAtLoad</key><true/>",
          "  <key>KeepAlive</key><true/>",
          "</dict></plist>",
          ""
        ].join("\n");
        const uid = typeof process.getuid === "function" ? process.getuid() : null;
        try {
          if (uid !== null) execFileSync("launchctl", ["bootout", `gui/${uid}`, startupEntry], { stdio: "ignore" });
        } catch {}
        try {
          execFileSync("launchctl", ["unload", startupEntry], { stdio: "ignore" });
        } catch {}
        fs.writeFileSync(startupEntry, plist, "utf8");
        try {
          if (uid !== null) {
            execFileSync("launchctl", ["bootstrap", `gui/${uid}`, startupEntry], { stdio: "ignore" });
          } else {
            execFileSync("launchctl", ["load", "-w", startupEntry], { stdio: "ignore" });
          }
          loadedViaLaunchctl = true;
        } catch {
          try {
            execFileSync("launchctl", ["load", "-w", startupEntry], { stdio: "ignore" });
            loadedViaLaunchctl = true;
          } catch {}
        }
      } catch {
        startupEntry = "";
      }
    }
    if (!loadedViaLaunchctl) {
      try {
        const child = spawn(process.execPath, [daemonTarget, "--keep-alive", "--quiet", "--port", String(cdpPort)], {
          detached: true,
          stdio: "ignore"
        });
        child.unref();
      } catch {}
    }
  } else {
    if (!noAutostart) {
      try {
        const autostartDir = path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "autostart");
        fs.mkdirSync(autostartDir, { recursive: true });
        startupEntry = path.join(autostartDir, "suzhe-graphite-codex.desktop");
        const q = (s) => `"${String(s).replace(/(["\\])/g, "\\$1")}"`;
        const desktop = [
          "[Desktop Entry]",
          "Type=Application",
          "Name=Suzhe Graphite for Codex",
          "Comment=Loopback CDP hot-injector for OpenAI Codex Desktop",
          `Exec=${q(process.execPath)} ${q(daemonTarget)} --keep-alive --quiet --port ${cdpPort}`,
          "Terminal=false",
          "NoDisplay=true",
          "X-GNOME-Autostart-enabled=true",
          ""
        ].join("\n");
        fs.writeFileSync(startupEntry, desktop, "utf8");
      } catch {
        startupEntry = "";
      }
    }
    try {
      const child = spawn(process.execPath, [daemonTarget, "--keep-alive", "--quiet", "--port", String(cdpPort)], {
        detached: true,
        stdio: "ignore"
      });
      child.unref();
    } catch {}
  }

  try {
    const out = execFileSync(process.execPath, [daemonTarget, "--once", "--port", String(cdpPort)], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 8000
    });
    liveInjected = /connected=true,\s*pages=[1-9]/.test(out);
  } catch {}
}

fs.writeFileSync(
  path.join(backupDir, "manifest.json"),
  JSON.stringify(
    {
      tool: "suzhe-graphite-codex",
      version: pkg.version,
      cdpPort,
      createdAt: new Date().toISOString(),
      backedUp,
      promptInstalled: installPrompt,
      hadPrompt,
      promptRel: installPrompt ? promptRel : null,
      startupEntry,
      createdShortcuts
    },
    null,
    2
  ) + "\n",
  "utf8"
);

fs.writeFileSync(
  markerFile,
  JSON.stringify(
    {
      version: pkg.version,
      cdpPort,
      installedAt: new Date().toISOString(),
      backup: backupDir,
      initialBackup,
      promptInstalled,
      hadPrompt,
      promptBackup: promptBackup || null,
      promptRel: installPrompt ? promptRel : (prevMarker && prevMarker.promptRel) || null,
      startupEntry,
      createdShortcuts
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log(
  isZh
    ? `[suzhe-graphite-codex] 已安装 v${pkg.version} -> ${runtimeDir}（端口=${cdpPort}，实时注入=${liveInjected}，自启=${Boolean(startupEntry)}，快捷方式=${createdShortcuts.length}，提示词=${installPrompt ? promptRel : "未改动"}）`
    : `[suzhe-graphite-codex] Installed v${pkg.version} -> ${runtimeDir} (port=${cdpPort}, liveInjected=${liveInjected}, autostart=${Boolean(startupEntry)}, shortcuts=${createdShortcuts.length}, prompt=${installPrompt ? promptRel : "untouched"})`
);

if (!explicitHome && !liveInjected) {
  console.log(
    isZh
      ? `\n[suzhe-graphite-codex] 首次启动指引：当前未检测到已开启 CDP 端口 ${cdpPort} 的 Codex 窗口。\n  1) 若原版 Codex 正在运行或缩在系统托盘，请先彻底退出，或直接运行：node scripts/launch-codex.mjs --restart --port ${cdpPort}\n  2) Windows 强烈推荐：右键桌面「Codex (Graphite)」快捷方式 →「固定到任务栏」（替代旧的官方固定图标）。此后每次点击任务栏即零闪烁首帧直出皮肤、与官方纯白 GPT 图标自动合一且商店更新永不失效；后台 autoAdopt 自动接管亦已默认开启作为兜底。`
      : `\n[suzhe-graphite-codex] First-launch note: no Codex window is currently listening on loopback CDP port ${cdpPort}.\n  1) If stock Codex is already running (or in the system tray), quit it completely or run: node scripts/launch-codex.mjs --restart --port ${cdpPort}\n  2) Windows tip (zero-flash daily launch): right-click the "Codex (Graphite)" shortcut → "Pin to taskbar" to replace the unflagged taskbar pin. Every launch opens directly into Graphite on the first frame, merges onto the official white GPT taskbar icon, and survives Microsoft Store updates. Background autoAdopt is also enabled by default as a safety net.`
  );
} else if (!explicitHome && process.platform === "win32" && createdShortcuts.length > 0) {
  console.log(
    isZh
      ? `[suzhe-graphite-codex] 提示：可将桌面「Codex (Graphite)」直连快捷方式右键「固定到任务栏」以获得每次零闪烁直开体验；后台 autoAdopt 自动接管已默认开启作为偶发原版重启兜底。`
      : `[suzhe-graphite-codex] Tip: pin the direct "Codex (Graphite)" shortcut to your Windows taskbar for zero-flash first-frame launches; background autoAdopt is also enabled as a fallback safety net.`
  );
}
