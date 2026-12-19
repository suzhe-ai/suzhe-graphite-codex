<p align="center">
  <img src="docs/banner.png" alt="suzhe-graphite-codex — Neutral graphite design layer · ClearType typography · +59% scroll FPS" width="100%">
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/suzhe-ai/suzhe-graphite-codex/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/suzhe-ai/suzhe-graphite-codex/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-0071e3"></a>
  <img alt="OpenAI Codex Desktop" src="https://img.shields.io/badge/Codex%20Desktop-Win%20%C2%B7%20macOS%20%C2%B7%20Linux-1d1d1f">
  <img alt="Version 6.2.2" src="https://img.shields.io/badge/version-6.2.2-6e6e73">
  <img alt="5 Locales" src="https://img.shields.io/badge/i18n-EN%20%C2%B7%20%E7%AE%80%20%C2%B7%20%E7%B9%81%20%C2%B7%20JA%20%C2%B7%20KO-4c8bf5">
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node-%3E%3D22-3c873a">
  <img alt="Dark & Light" src="https://img.shields.io/badge/theme-Dark%20%26%20Light-303030">
  <img alt="Zero :has(), blur(), and .5px font-size" src="https://img.shields.io/badge/CSS-0%20:has()%20%C2%B7%200%20blur()%20%C2%B7%200%20.5px%20font--size-c6613f">
</p>

<h1 align="center">suzhe-graphite-codex</h1>

<p align="center">
  <b>A neutral graphite design layer, zero-jank scroll &amp; Blink rendering engine, and ClearType typography calibration for OpenAI Codex Desktop.</b><br>
  Sister project to <a href="https://github.com/suzhe-ai/suzhe-graphite">suzhe-graphite</a> (Google Antigravity). Ships with a standalone zero-dependency loopback CDP hot-injector (<code>scripts/daemon.mjs</code>), modular <code>src/</code> build &amp; lint gates, automated installer/CDP/updater tests, 3-OS CI, and one-command lossless rollback — <b>zero modifications to Codex binaries or <code>app.asar</code></b>.
</p>

<p align="center">
  <a href="#quick-install">Quick Install</a> ·
  <a href="#option-1-hand-the-link-to-an-ai-agent-recommended">AI Agent Install</a> ·
  <a href="#why-suzhe-graphite-codex">Comparison</a> ·
  <a href="#core-engineering-details">Engineering Details</a> ·
  <a href="#platform-support">Platform Matrix</a> ·
  <a href="#architecture--safety">Architecture</a> ·
  <a href="#updating">Updating</a> ·
  <a href="#uninstall">Uninstall</a>
</p>

---

<p align="center">
  <img src="docs/compare.png" alt="Dark Graphite and Warm Paper Light parity in OpenAI Codex Desktop" width="100%">
  <br><sub>OpenAI Codex Desktop (<code>26.1215 / 26.1216</code> ready) with <code>suzhe-graphite-codex 6.2.2</code> — Left: Dark Graphite (<code>#191919</code> canvas, single-row 43px titlebar, 765px floating pill composer, compact dot timeline rail, in-place Card A step plan &amp; monochrome request cards). Right: Warm Paper Light (<code>#FAF9F6</code> canvas, full contrast &amp; border calibration across Chat, Home Work, Settings, PR Diffs, and modals).</sub>
</p>

> [!NOTE]
> **Independent Open-Source Project**: Maintained by [Suzhe AI](https://suzhe.ai). Not affiliated with OpenAI or Anthropic. Visual proportions and neutral graphite surfaces match our open-source [`suzhe-graphite`](https://github.com/suzhe-ai/suzhe-graphite) design language. **Zero third-party fonts, brand icons, outbound telemetry, SQLite polling, or private configurations are included.**

## At a Glance: Measured Numbers

Benchmarked on Windows 11 (`1920×1080`, 1× scale, 240Hz display) on a real 592-turn / 2,904-node thread; static gates enforced automatically by `npm run check`:

| Metric | Measured Value | Details |
|---|---|---|
| **Continuous wheel scroll FPS** | **`86.0 → 137.0 FPS` (`+59.3%`)** | `p95` frame time `35.5 → 18.0ms` (`-49.3%`), **`>25ms` stutters `32 → 1` (`-96.9%`)** |
| **DOM insertion & style recalc** | **`0.0 – 0.4 ms` across all 6 zones** | `body 0ms`, `sidebar 0ms`, `mainPane 0ms`, `timeline 0.3ms`, `markdown 0.4ms`, `composer 0ms` via `contain: strict` + `227` `:has()` parked (`npm run bench`) |
| **Composer typing hot path** | **`0.03 ms` recalc · `0.09 ms/key` JS CPU** | Non-overflow `scrollToSelection()` bypass + 4-bucket single-dispatcher `keydown` multiplexer (`168 → 13` listeners, `-92.3%`) + `Target.setAutoAttach` preboot |
| **Hard static CSS gates** | **`0` `:has()` · `0` `blur()` · `0` `.5px` font-size** | `7` modules in `src/css/` (`theme/custom.css`), zero `font-weight: 450`, zero comments, balanced braces, native Codex status machine intact |
| **Runtime scheduling footprint** | **`1` Observer + `1` Timer** | `8` modules in `src/js/` (`theme/custom.js`, `241 KB`) on one shared `_bus` dispatcher; pauses when hidden; `0` background SQLite/disk reads |
| **Dual-theme & multi-locale parity** | **Dark &amp; Light · 5 locales (`en` / `zh-CN` / `zh-TW` / `ja` / `ko`)** | Structural DOM selectors (`data-*`, `role`) protect non-English sidebar actions, timeline rail, `.cd-ask-rec-pill`, voice guard, and RTL (`:dir(rtl)`) |
| **Automated verification** | **50 `node:test` cases · 3-OS CI** | `build:check`, `lint` (privacy, zero-comment, L10n placeholder parity), `26.1215` hash &amp; zero-blur invariants, sandbox install/uninstall, opt-in `AGENTS.md` byte-exact rollback, proxy env inheritance, mock CDP daemon, and SHA-256 ZIP updater tests on `ubuntu-latest`, `macos-15-intel`, and `windows-latest` |

## Why suzhe-graphite-codex?

| Pain Point | Stock Codex Desktop | `suzhe-graphite-codex 6.2.2` |
|---|---|---|
| **Scroll stutter on long threads** | Global `:has()` rules, duplicate `.joined-PsQ4vh` invalidators, and scroll-driven `oklch` fade masks drop FPS to ~86 with 30+ hitches | **Blink perf engine + zoned observer**: strips global invalidators (including lazy-loaded Settings/Plugins sheets), adds CSS containment, lifts scroll to **137 FPS (`-96.9%` stutters)** |
| **Towering 640px timeline comb** | 592 wide horizontal bars span the full thread height and trigger per-marker transitions | **Antigravity compact dot rail (`224×20px`)**: crisp `4×4px` circular dots, `4×11px` bookmarked capsules, warm terracotta active dot, single-layer hover preview |
| **Double-forehead titlebar & crowded footer** | Stacked menu bar + title bar; misaligned model/permission controls &amp; slow send spinner | **Unified `43px` single-row titlebar** (Win/Linux; macOS traffic-lights preserved), **`0.0px`-aligned** white+gray model &amp; `Full access` footer, `0ms` squircle Stop button |
| **Blurry 1080p Windows text** | Fractional sizes, translucent backdrops, and Codex `font-synthesis: none` soften bold weights | **100% Antigravity ClearType calibration**: opaque backing, integer sizes, `font-synthesis: weight style`, exact dark ink tokens, plus native `:lang(ja)` / `:lang(ko)` CJK stacks |
| **Expanded composer & right split-pane bugs** | Fixed pill CSS breaks fullscreen `⤢` expand or overflows `512px` split panes | **Live geometry controller**: cleanly exits Pill mode on `⤢` fullscreen expand or narrow split panes (`< 620px`), keeping text and controls crisp |
| **Long paste & messy Queued Messages** | Raw multi-thousand-line pastes flood the editor; queued cards look heavy | **Lossless `.txt` paste tray &amp; preview modal** (never drops text, never triggers Voice across locales) + sleek Graphite Queued Messages card &amp; `[TIP]` banner |
| **Patching `app.asar` breaks updates** | Binary edits break signatures and vanish after every Codex auto-update | **Zero-touch loopback CDP daemon** (`127.0.0.1:9335`): survives updates, auto-heals reloads &amp; sleep/resume, never touches `127.0.0.1` dev pages |

## Quick Install

**Prerequisites**: [Node.js 22+](https://nodejs.org/) (uses built-in `WebSocket` and `fetch`; **zero `npm install` dependencies required**).

### Option 1: Hand the link to an AI Agent (Recommended)

Paste this directly into Codex, Antigravity, Claude Code, or Cursor:

```text
Install https://github.com/suzhe-ai/suzhe-graphite-codex for my OpenAI Codex Desktop:
1. Clone or download the repository and run `node scripts/install.mjs` (use `--lang zh` if my environment is Chinese).
2. If stock Codex Desktop is already running without CDP port 9335, let me know to quit Codex completely (including the system tray), then launch it via `node scripts/launch-codex.mjs --restart` (or the "Codex (Graphite)" shortcut).
3. Never modify Codex binaries or app.asar.
```

### Option 2: Terminal / One-Click Scripts

```sh
git clone https://github.com/suzhe-ai/suzhe-graphite-codex.git
cd suzhe-graphite-codex
```

- **Windows**: Double-click `install.bat`, or run `node scripts/install.mjs` (`--lang zh` for Chinese).
- **macOS / Linux**: Run `./install.sh` or `node scripts/install.mjs`.

> [!IMPORTANT]
> **Zero-Flash Persistent Launch (Windows / macOS / Linux)**:
> Unlike Antigravity (which natively opens `DevToolsActivePort` on every launch), OpenAI Codex Desktop's signed MSIX build locks down `app.asar` integrity & `NODE_OPTIONS` fuses and does not expose loopback CDP unless started with `--remote-debugging-port=9335`. `v6.1.0` solves this with a **two-layer persistence model**:
> 1. **Daily Zero-Flash Path (Recommended on Windows)**: The installer creates **`Codex (Graphite)`** pointing **directly** to Windows' version-independent MSIX alias with Codex's exact official profile directory (`%LOCALAPPDATA%\Microsoft\WindowsApps\chatgpt-desktop.exe --user-data-dir="%APPDATA%\Codex\web\Codex" --remote-debugging-port=9335 --remote-debugging-address=127.0.0.1` — zero `wscript.exe` hop and zero split profile). Right-click **`Codex (Graphite)` → Pin to taskbar** once to replace your old unflagged taskbar icon: every launch binds CDP in **`~139ms`**, opens straight into Graphite on the very first frame with zero double-window flash, merges onto the official white GPT taskbar icon (and even wakes the Graphite tray instance directly if you click the stock Start Menu entry), and survives every Microsoft Store update.
> 2. **Automatic Fallback (`autoAdopt: true` by default)**: If you accidentally click the old Start Menu entry, a folder context menu, or Codex's built-in "Restart to Update", the idle zero-CPU `fs.watch` daemon automatically adopts freshly launched (`<= 90s`) stock Codex processes onto loopback CDP `127.0.0.1:9335` (with a 3-in-60s / 5-minute circuit breaker; disable anytime via `"autoAdopt": false` in `~/.codex/suzhe-graphite/user/config.json` or `--no-auto-adopt`).
> 3. **First launch when Codex is already running**: Run `node scripts/launch-codex.mjs --restart` (or quit stock Codex completely from the tray and click **`Codex (Graphite)`**).

### Useful Installer & Launcher Options

| Command | Description |
|---|---|
| `node scripts/install.mjs --dry-run` | Preview target directory and port with **zero disk writes** |
| `node scripts/install.mjs --with-prompt` | Opt-in: also install Chinese `prompts/AGENTS.md` to `~/.codex/AGENTS.md` (byte-exact backup &amp; rollback; untouched by default) |
| `node scripts/install.mjs --with-prompt --prompt-lang en` | Opt-in: also install English `prompts/AGENTS.en.md` to `~/.codex/AGENTS.md` (`npm run install-full:en`) |
| `node scripts/install.mjs --port 9444` | Use a custom loopback CDP port (persisted across upgrades) |
| `node scripts/install.mjs --no-shortcuts --no-autostart` | Install theme &amp; daemon without Desktop shortcuts or OS autostart |
| `node scripts/install.mjs --lang zh` | Chinese CLI output (supported on all scripts) |
| `node scripts/daemon.mjs --no-auto-adopt` | Run daemon without automatic bare-launch adoption (or set `"autoAdopt": false` in `config.json`) |
| `node scripts/launch-codex.mjs --restart` | Cleanly restart a non-CDP Codex process with loopback CDP &amp; inherited proxy env |
| `node scripts/launch-codex.mjs --force-restart` | Force-restart running Codex and re-inject Graphite |
| `node scripts/launch-codex.mjs --dry-run` | Print resolved executable, arguments, and synthesized proxy env as JSON without launching |
| `node scripts/launch-codex.mjs --exe "<path>"` | Point to a custom Codex Desktop binary path (or set `CODEX_GRAPHITE_EXE`) |

## Core Engineering Details

- **Architecture &amp; CDP Safety**: See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full daemon lifecycle, `app://-/index.html`-only target filtering, `mtime+size` bundle cache, sleep/resume socket recovery, and modular `src/manifest.json` map.
- **Design System &amp; ClearType Calibration**: See [docs/DESIGN.md](docs/DESIGN.md) for Dark Graphite (`#191919`) &amp; Warm Paper Light (`#FAF9F6`) token tables, `733px / 765px` box parity, `43px` titlebar geometry, and CJK / ClearType typography rules.
- **Performance &amp; Benchmarking**: See [docs/PERFORMANCE.md](docs/PERFORMANCE.md) for Blink invalidator root causes, lazy-loaded stylesheet self-healing, and how to run `npm run bench`.

## Platform Support

| Platform | Single-Row `43px` Titlebar | Autostart &amp; Launcher | Verification Status |
|---|---|---|---|
| **Windows 11 / 10 (x64 &amp; ARM64)** | Unified `43px` drag row + docked window controls | Direct pinnable MSIX alias shortcut (`chatgpt-desktop.exe`, preserving official white GPT taskbar icon with zero relaunch flash) + zero-CPU `fs.watch` `autoAdopt` fallback + Startup daemon | Verified live (`1920×1080` 1× &amp; HiDPI, Dark &amp; Light) + CI |
| **macOS (Apple Silicon &amp; Intel)** | Native traffic-light safe area preserved | `launchctl bootstrap/load` LaunchAgent (`ai.suzhe.codex-graphite.plist`) + `Codex.app` launcher (proxy-aware) | Automated 3-OS CI (`macos-15-intel`) — community Retina reports welcome |
| **Linux (X11 &amp; Wayland)** | Unified `43px` row (`>= 980px`) / graceful fallback | XDG `~/.config/autostart/suzhe-graphite-codex.desktop` + `codex` binary search | Automated 3-OS CI (`ubuntu-latest`) — community reports welcome |

## Architecture & Safety

- **100% Local &amp; Offline at Runtime**: Zero outbound network requests, zero telemetry, zero remote fonts or icons, zero local SQLite/chat file reads.
- **Strict Loopback &amp; Target Isolation**: `scripts/daemon.mjs` binds/connects exclusively to `127.0.0.1` and injects **only** into `app://-/index.html`. Localhost dev servers (`127.0.0.1:*`) and detached windows are ignored.
- **Zero Binary Patching**: Never modifies `OpenAI.Codex` MSIX, `app.asar`, or `webview.asar`. All files live under `~/.codex/suzhe-graphite/`.
- **Full Security Policy**: See [SECURITY.md](SECURITY.md).

## Updating

`suzhe-graphite-codex` never checks for updates in the background. Whenever you want to check or upgrade manually:

```sh
node scripts/update.mjs --check        # Check only (zero writes)
node scripts/update.mjs --dry-run      # Download & verify SHA-256, zero writes
node scripts/update.mjs                # Download, verify SHA-256, back up & upgrade
```

Or double-click `update.bat` (Windows) / run `./update.sh` (macOS &amp; Linux). Pass `--port`, `--with-prompt`, `--prompt-lang en`, `--skip-prompt`, `--no-shortcuts`, or `--no-autostart` to forward custom flags to the upgraded installer.

## Uninstall

To stop the daemon, unregister OS autostart, remove shortcuts, clean live Codex windows, and restore your original pre-Graphite state (`~/.codex/AGENTS.md` is restored/removed **only** if `--with-prompt` was explicitly used during installation):

- **Windows**: Double-click `uninstall.bat` or run `node scripts/uninstall.mjs`
- **macOS / Linux**: Run `./uninstall.sh` or `node scripts/uninstall.mjs`

You can also restore any specific timestamped backup snapshot via `node scripts/uninstall.mjs --backup <dir>`.

## Repository Layout

```text
suzhe-graphite-codex/
├── .github/workflows/ci.yml     3-OS GitHub Actions workflow (Ubuntu, macOS, Windows · Node 22)
├── src/
│   ├── manifest.json            Deterministic module concatenation order
│   ├── css/                     7 CSS source modules (Dark & Light, 0 :has(), 0 blur(), 0 .5px font-size)
│   └── js/                      8 JS source modules (5-locale L10n, 1 Observer + 1 Timer)
├── theme/
│   ├── custom.css               Built design layer (committed for zero-dep ZIP installs)
│   ├── custom.js                Built runtime layer (committed for zero-dep ZIP installs)
│   └── config.recommended.json  Recommended runtime configuration
├── prompts/
│   ├── AGENTS.md                Opt-in Codex engineering cadence rules (Chinese; --with-prompt)
│   └── AGENTS.en.md             Opt-in Codex engineering cadence rules (English; --prompt-lang en)
├── scripts/
│   ├── build.mjs                Concatenates src/ → theme/ (supports --check)
│   ├── lint.mjs                 Static invariants, 5-locale parity, build sync, link, EOL & privacy gate
│   ├── daemon.mjs               Standalone zero-dependency loopback CDP & autoAdopt daemon
│   ├── launch-codex.mjs         Cross-platform loopback launcher (proxy env synthesis, --restart / --dry-run)
│   ├── install.mjs              Auto-backup, shortcut/autostart setup, opt-in bilingual AGENTS.md install
│   ├── update.mjs               Manual GitHub Release checker & SHA-256 verified updater
│   └── uninstall.mjs            Manifest-driven byte-exact restore & live unload
├── tests/
│   ├── lifecycle-and-cdp.test.mjs  19 installer, AGENTS.md rollback, proxy synthesis, CDP & updater tests
│   └── theme-invariants.test.mjs   28 CSS/JS visual, motion, 26.1215 hash & perf invariant tests
└── tools/perf/bench.mjs         6-zone DOM insertion latency & zero-blur CDP benchmark
```

## Community

| | |
|---|---|
| Website | [suzhe.ai](https://suzhe.ai) |
| Telegram group | [t.me/suzheaichat](https://t.me/suzheaichat) |
| Telegram channel | [t.me/suzheaichannel](https://t.me/suzheaichannel) |
| Contact Suzhe on Telegram | [@RJ_HeatDeath](https://t.me/RJ_HeatDeath) |
| QQ group | 1131825420 |

Issues and pull requests (especially macOS, Linux, and 4K/HiDPI screenshot reports) are welcome.

## License

Apache License 2.0 — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
