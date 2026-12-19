#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (!Number.isFinite(nodeMajor) || nodeMajor < 22) {
  console.error(`[suzhe-graphite-codex] Node.js 22 or newer is required (detected ${process.versions.node}).`);
  process.exit(1);
}

const REPO_SLUG = "suzhe-ai/suzhe-graphite-codex";
const DEFAULT_API_URL = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const TAG_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const HASH_ROW_RE = /^\|\s*`([^`]+)`[^|]*\|[^|]*\|\s*`([0-9a-f]{12,64})`\s*\|/gim;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const readOption = (name) => {
  const index = args.indexOf(name);
  if (index < 0) return { present: false, missing: false, value: undefined };
  const next = args[index + 1];
  if (next === undefined || next.startsWith("-")) {
    return { present: true, missing: true, value: undefined };
  }
  return { present: true, missing: false, value: next };
};

const cliLangOpt = readOption("--lang");
const rawCliLang = (cliLangOpt.value || "en").toLowerCase();
if (cliLangOpt.missing || !["en", "zh", "zh-cn"].includes(rawCliLang)) {
  console.error("\n[suzhe-graphite-codex] Invalid or missing value for --lang (expected: en | zh).\n");
  process.exit(1);
}
const isZh = rawCliLang.startsWith("zh");

const MSG = isZh
  ? {
      help: [
        "用法: node scripts/update.mjs [选项]",
        "",
        "手动触发的 GitHub Releases 更新检查与 SHA-256 校验升级器（皮肤运行时 100% 本地离线）。",
        "",
        "选项:",
        "  --check             仅检查是否有新版本，不下载、不写入任何文件",
        "  --json              搭配 --check 输出机器可读 JSON",
        "  --force             即使已是最新版本也重新下载校验并覆盖安装",
        "  --dry-run           下载并校验 SHA-256 后以演练模式调用安装器（零写入）",
        "  --port <num>          透传给安装器的本机 CDP 端口",
        "  --with-prompt         升级时同步更新配套 ~/.codex/AGENTS.md（先自动备份）",
        "  --prompt-lang <zh|en> 选择配套提示词语言（默认: zh）",
        "  --skip-prompt         显式跳过 AGENTS.md 更新（默认行为）",
        "  --no-shortcuts        升级时跳过创建桌面 / 开始菜单快捷方式",
        "  --no-autostart      升级时跳过注册开机自启",
        "  --lang <en|zh>      命令行输出语言（默认: en）",
        "  --home <dir>        指定自定义用户主目录（用于沙箱测试）",
        "  --api-url <url>     仅允许 api.github.com 或本机 127.0.0.1（用于测试）",
        "  -h, --help          显示此帮助信息"
      ].join("\n"),
      badOpt: (n) => `缺少或无效的 ${n} 参数值。`,
      badApiHost: "出于安全策略，--api-url 仅允许 https://api.github.com 或本机回环地址。",
      badTag: (t) => `远端 Release 标签格式异常，已中止: ${t}`,
      badZipUrl: "远端压缩包地址未通过白名单校验，已中止。",
      checking: "[suzhe-graphite-codex] 正在查询 GitHub 最新 Release...",
      fetchFail: (m) => `无法获取最新版本信息: ${m}`,
      notInstalled: "未安装",
      summary: (cur, lat, url) => `[suzhe-graphite-codex] 当前已安装: ${cur} | 最新版本: ${lat}\n[suzhe-graphite-codex] 发布页: ${url}`,
      upToDate: "[suzhe-graphite-codex] 已是最新版本，无需更新（如需重装请追加 --force）。",
      avail: (lat) => `[suzhe-graphite-codex] 发现新版本 ${lat}。去掉 --check 运行即可自动备份并升级。`,
      downloading: (url) => `[suzhe-graphite-codex] 正在下载发布包: ${url}`,
      extracting: "[suzhe-graphite-codex] 正在解压并校验产物完整性...",
      checksumOk: (n) => `[suzhe-graphite-codex] 已通过 ${n} 份产物的 SHA-256 完整性校验。`,
      checksumNone: "[suzhe-graphite-codex] 提示: 该版本发布说明未附 SHA-256 校验表，跳过哈希比对。",
      checksumMissing: (f) => `完整性校验失败：压缩包缺少文件 ${f}`,
      checksumMismatch: (f, exp, act) => `完整性校验失败：${f} 哈希不匹配（期望前缀 ${exp}，实际 ${act}）。`,
      unsafePath: (p) => `检测到不安全的压缩包路径，已中止: ${p}`,
      noInstaller: "解压后的发布包中未找到 scripts/install.mjs。",
      runningInstall: "[suzhe-graphite-codex] 校验通过，正在调用新版安装器（自动备份旧文件）..."
    }
  : {
      help: [
        "Usage: node scripts/update.mjs [options]",
        "",
        "Manual, user-initiated release checker & SHA-256 verified updater (runtime remains 100% offline).",
        "",
        "Options:",
        "  --check             Check for updates only (no download, zero disk writes)",
        "  --json              Print machine-readable JSON when paired with --check",
        "  --force             Re-download, verify, and reinstall even if up to date",
        "  --dry-run           Download & verify SHA-256, then run installer with --dry-run",
        "  --port <num>          Forward loopback CDP port to installer",
        "  --with-prompt         Opt-in: also install/update companion ~/.codex/AGENTS.md",
        "  --prompt-lang <zh|en> Companion prompt language (default: zh)",
        "  --skip-prompt         Explicitly skip AGENTS.md installation (default)",
        "  --no-shortcuts        Skip Desktop / Start Menu shortcuts during install",
        "  --no-autostart      Skip autostart registration during install",
        "  --lang <en|zh>      CLI output language (default: en)",
        "  --home <dir>        Target a custom home directory (sandbox testing)",
        "  --api-url <url>     Override Releases API URL (api.github.com or loopback only)",
        "  -h, --help          Show this help message"
      ].join("\n"),
      badOpt: (n) => `Missing or invalid value for ${n}.`,
      badApiHost: "Security policy: --api-url must target https://api.github.com or a loopback address.",
      badTag: (t) => `Unexpected release tag format, aborting: ${t}`,
      badZipUrl: "Release archive URL failed host allowlist check, aborting.",
      checking: "[suzhe-graphite-codex] Checking latest GitHub Release...",
      fetchFail: (m) => `Failed to fetch release metadata: ${m}`,
      notInstalled: "not installed",
      summary: (cur, lat, url) => `[suzhe-graphite-codex] Installed: ${cur} | Latest: ${lat}\n[suzhe-graphite-codex] Release: ${url}`,
      upToDate: "[suzhe-graphite-codex] Already up to date (pass --force to reinstall).",
      avail: (lat) => `[suzhe-graphite-codex] Update available: ${lat}. Re-run without --check to back up and upgrade.`,
      downloading: (url) => `[suzhe-graphite-codex] Downloading release archive: ${url}`,
      extracting: "[suzhe-graphite-codex] Extracting and verifying archive integrity...",
      checksumOk: (n) => `[suzhe-graphite-codex] Verified SHA-256 checksums for ${n} artifact(s).`,
      checksumNone: "[suzhe-graphite-codex] Note: release notes do not include a SHA-256 table; skipping hash check.",
      checksumMissing: (f) => `Checksum verification failed: missing ${f} in archive.`,
      checksumMismatch: (f, exp, act) => `Checksum mismatch for ${f} (expected prefix ${exp}, got ${act}).`,
      unsafePath: (p) => `Unsafe path detected inside archive, aborting: ${p}`,
      noInstaller: "scripts/install.mjs was not found inside the extracted release archive.",
      runningInstall: "[suzhe-graphite-codex] Integrity verified. Running installer (auto-backup enabled)..."
    };

class CodexGraphiteAbort extends Error {}
const fail = (message) => {
  throw new CodexGraphiteAbort(message);
};

try {
  if (flag("--help") || flag("-h")) {
    console.log(MSG.help);
    process.exit(0);
  }

  const homeOpt = readOption("--home");
  if (homeOpt.missing) fail(MSG.badOpt("--home"));

  const portOpt = readOption("--port");
  if (portOpt.missing) fail(MSG.badOpt("--port"));
  if (portOpt.present) {
    const p = Number(portOpt.value);
    if (!Number.isInteger(p) || p < 1024 || p > 65535) fail(MSG.badOpt("--port"));
  }
  const noShortcuts = flag("--no-shortcuts");
  const noAutostart = flag("--no-autostart");
  const withPrompt = flag("--with-prompt");
  const skipPrompt = flag("--skip-prompt");
  const promptLangOpt = readOption("--prompt-lang");
  if (promptLangOpt.missing || (promptLangOpt.present && !["zh", "zh-cn", "en"].includes(promptLangOpt.value.toLowerCase()))) {
    fail(MSG.badOpt("--prompt-lang"));
  }

  const apiUrlOpt = readOption("--api-url");
  if (apiUrlOpt.missing) fail(MSG.badOpt("--api-url"));
  const apiUrl = apiUrlOpt.value || DEFAULT_API_URL;

  const isLoopbackUrl = (u) => u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
  let parsedApi;
  try {
    parsedApi = new URL(apiUrl);
  } catch {
    fail(MSG.badOpt("--api-url"));
  }
  const loopbackMode = isLoopbackUrl(parsedApi);
  if (!loopbackMode && !(parsedApi.protocol === "https:" && parsedApi.hostname === "api.github.com")) {
    fail(MSG.badApiHost);
  }

  const checkOnly = flag("--check");
  const jsonOut = flag("--json");
  const force = flag("--force");
  const dryRun = flag("--dry-run");

  const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const localPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  const userAgent = `suzhe-graphite-codex-updater/${localPkg.version}`;

  const home = path.resolve(homeOpt.value || os.homedir());
  const markerFile = path.join(home, ".codex", "suzhe-graphite", "installed.json");

  const readInstalledVersion = () => {
    try {
      const raw = JSON.parse(fs.readFileSync(markerFile, "utf8"));
      return typeof raw.version === "string" && raw.version.trim() ? raw.version.trim() : null;
    } catch {
      return null;
    }
  };

  const parseSemver = (raw) => {
    const m = String(raw || "").trim().match(TAG_RE);
    if (!m) return null;
    return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] || "" };
  };

  const compareSemver = (aRaw, bRaw) => {
    const a = parseSemver(aRaw);
    const b = parseSemver(bRaw);
    if (!a || !b) return 0;
    for (const k of ["major", "minor", "patch"]) {
      if (a[k] !== b[k]) return a[k] > b[k] ? 1 : -1;
    }
    if (!a.pre && b.pre) return 1;
    if (a.pre && !b.pre) return -1;
    return a.pre === b.pre ? 0 : a.pre > b.pre ? 1 : -1;
  };

  const curlBin = () => (process.platform === "win32" ? "curl.exe" : "curl");

  const fetchJson = async (urlStr) => {
    if (!loopbackMode) {
      try {
        const out = execFileSync(
          curlBin(),
          ["-fsSL", "--max-time", "25", "-H", `User-Agent: ${userAgent}`, "-H", "Accept: application/vnd.github+json", urlStr],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
        );
        return JSON.parse(out);
      } catch (err) {
        if (err.code !== "ENOENT") {
          const stderr = (err.stderr || "").toString().trim();
          throw new Error(stderr || err.message);
        }
      }
    }
    const res = await fetch(urlStr, {
      headers: { "User-Agent": userAgent, Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(25000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return await res.json();
  };

  const downloadFile = async (urlStr, destPath) => {
    if (!loopbackMode) {
      try {
        execFileSync(
          curlBin(),
          ["-fsSL", "--max-time", "60", "-H", `User-Agent: ${userAgent}`, "-o", destPath, urlStr],
          { stdio: ["ignore", "pipe", "pipe"] }
        );
        return;
      } catch (err) {
        if (err.code !== "ENOENT") {
          const stderr = (err.stderr || "").toString().trim();
          throw new Error(stderr || err.message);
        }
      }
    }
    const res = await fetch(urlStr, {
      headers: { "User-Agent": userAgent },
      signal: AbortSignal.timeout(60000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    fs.writeFileSync(destPath, Buffer.from(await res.arrayBuffer()));
  };

  const extractZip = (zipPath, destDir) => {
    fs.mkdirSync(destDir, { recursive: true });
    const realZip = fs.realpathSync(zipPath);
    const realDest = fs.realpathSync(destDir);
    const attempts =
      process.platform === "win32"
        ? [
            ["tar.exe", ["-xf", realZip, "-C", realDest]],
            [
              "powershell.exe",
              [
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory($env:CDX_ZIP, $env:CDX_DEST)"
              ]
            ],
            [
              "powershell.exe",
              [
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "Expand-Archive -LiteralPath $env:CDX_ZIP -DestinationPath $env:CDX_DEST -Force"
              ]
            ]
          ]
        : process.platform === "darwin"
        ? [
            ["ditto", ["-xk", realZip, realDest]],
            ["unzip", ["-q", "-o", realZip, "-d", realDest]],
            ["tar", ["-xf", realZip, "-C", realDest]]
          ]
        : [
            ["unzip", ["-q", "-o", realZip, "-d", realDest]],
            ["tar", ["-xf", realZip, "-C", realDest]],
            [
              "python3",
              [
                "-c",
                "import os, sys, zipfile; z, d = sys.argv[1], os.path.realpath(sys.argv[2]); zf = zipfile.ZipFile(z)\nfor m in zf.infolist():\n  t = os.path.realpath(os.path.join(d, m.filename))\n  assert t == d or t.startswith(d + os.sep), 'zip-slip'\nzf.extractall(d)",
                realZip,
                realDest
              ]
            ]
          ];
    let lastErr = null;
    for (const [bin, argv] of attempts) {
      try {
        execFileSync(bin, argv, {
          env: { ...process.env, CDX_ZIP: realZip, CDX_DEST: realDest },
          stdio: ["ignore", "pipe", "pipe"]
        });
        if (fs.readdirSync(realDest).length > 0) return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error(`No ZIP extractor succeeded (${lastErr ? lastErr.message : "unknown error"})`);
  };

  const assertTreeSafe = (rootDir) => {
    const realRoot = fs.realpathSync(rootDir);
    const stack = [realRoot];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isSymbolicLink()) fail(MSG.unsafePath(full));
        const real = fs.realpathSync(full);
        if (real !== realRoot && !real.startsWith(realRoot + path.sep)) {
          fail(MSG.unsafePath(ent.name));
        }
        if (ent.isDirectory()) stack.push(real);
      }
    }
    return realRoot;
  };

  const parseChecksums = (body) => {
    const map = [];
    if (typeof body !== "string" || !body) return map;
    HASH_ROW_RE.lastIndex = 0;
    let m;
    while ((m = HASH_ROW_RE.exec(body)) !== null) {
      const rel = m[1].trim().replace(/\\/g, "/");
      const hash = m[2].trim().toLowerCase();
      if (!rel || rel.startsWith("/") || rel.includes("..")) continue;
      if (/^(theme|scripts|prompts)\/[A-Za-z0-9._/-]+$/.test(rel)) {
        map.push([rel, hash]);
      }
    }
    return map;
  };

  const locateArchiveRoot = (extractDir) => {
    if (fs.existsSync(path.join(extractDir, "scripts", "install.mjs"))) return extractDir;
    const entries = fs.readdirSync(extractDir, { withFileTypes: true }).filter((e) => e.isDirectory());
    for (const ent of entries) {
      const cand = path.join(extractDir, ent.name);
      if (fs.existsSync(path.join(cand, "scripts", "install.mjs"))) return cand;
    }
    return null;
  };

  if (!(checkOnly && jsonOut)) console.log(MSG.checking);

  let release;
  try {
    release = await fetchJson(apiUrl);
  } catch (err) {
    fail(MSG.fetchFail(err.message));
  }

  const tag = String(release && release.tag_name ? release.tag_name : "").trim();
  if (!TAG_RE.test(tag)) fail(MSG.badTag(tag || "(empty)"));
  const latestVer = tag.replace(/^v/, "");
  const installedVer = readInstalledVersion();
  const releaseHtmlUrl = release.html_url || `https://github.com/${REPO_SLUG}/releases/tag/${tag}`;
  const updateAvailable = !installedVer || compareSemver(latestVer, installedVer) > 0;

  if (checkOnly) {
    if (jsonOut) {
      console.log(
        JSON.stringify(
          {
            installed: installedVer,
            latest: latestVer,
            tag,
            updateAvailable,
            publishedAt: release.published_at || null,
            url: releaseHtmlUrl
          },
          null,
          2
        )
      );
    } else {
      console.log(MSG.summary(installedVer || MSG.notInstalled, latestVer, releaseHtmlUrl));
      console.log(updateAvailable ? MSG.avail(latestVer) : MSG.upToDate);
    }
    process.exit(0);
  }

  console.log(MSG.summary(installedVer || MSG.notInstalled, latestVer, releaseHtmlUrl));
  if (!updateAvailable && !force) {
    console.log(MSG.upToDate);
    process.exit(0);
  }

  let zipUrl;
  if (loopbackMode) {
    const cand = String(release.zipball_url || "");
    try {
      const parsedZip = new URL(cand);
      if (!isLoopbackUrl(parsedZip)) fail(MSG.badZipUrl);
      zipUrl = parsedZip.toString();
    } catch {
      fail(MSG.badZipUrl);
    }
  } else {
    zipUrl = `https://github.com/${REPO_SLUG}/archive/refs/tags/${encodeURIComponent(tag)}.zip`;
  }

  const tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "suzhe-codex-graphite-update-")));
  try {
    const zipPath = path.join(tmpDir, `${tag}.zip`);
    const extractDir = path.join(tmpDir, "src");
    console.log(MSG.downloading(zipUrl));
    try {
      await downloadFile(zipUrl, zipPath);
    } catch (err) {
      fail(MSG.fetchFail(err.message));
    }

    console.log(MSG.extracting);
    extractZip(zipPath, extractDir);
    const safeRoot = assertTreeSafe(extractDir);
    const archiveRoot = locateArchiveRoot(safeRoot);
    if (!archiveRoot) fail(MSG.noInstaller);

    const checksums = parseChecksums(release.body || "");
    if (checksums.length > 0) {
      for (const [rel, expectedPrefix] of checksums) {
        const target = path.resolve(archiveRoot, rel);
        if (!target.startsWith(archiveRoot + path.sep) || !fs.existsSync(target)) {
          fail(MSG.checksumMissing(rel));
        }
        const actual = crypto.createHash("sha256").update(fs.readFileSync(target)).digest("hex");
        if (!actual.startsWith(expectedPrefix)) {
          fail(MSG.checksumMismatch(rel, expectedPrefix, actual.slice(0, expectedPrefix.length)));
        }
      }
      console.log(MSG.checksumOk(checksums.length));
    } else {
      console.log(MSG.checksumNone);
    }

    const fwd = [];
    if (homeOpt.present) fwd.push("--home", home);
    if (portOpt.present) fwd.push("--port", portOpt.value);
    if (noShortcuts) fwd.push("--no-shortcuts");
    if (noAutostart) fwd.push("--no-autostart");
    if (withPrompt) fwd.push("--with-prompt");
    if (skipPrompt) fwd.push("--skip-prompt");
    if (promptLangOpt.present) fwd.push("--prompt-lang", promptLangOpt.value.toLowerCase() === "en" ? "en" : "zh");
    if (cliLangOpt.present) fwd.push("--lang", isZh ? "zh" : "en");
    if (dryRun) fwd.push("--dry-run");

    console.log(MSG.runningInstall);
    execFileSync(process.execPath, [path.join(archiveRoot, "scripts", "install.mjs"), ...fwd], {
      stdio: "inherit"
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
} catch (err) {
  console.error(`\n[suzhe-graphite-codex] ${err && err.message ? err.message : String(err)}\n`);
  process.exitCode = 1;
}
