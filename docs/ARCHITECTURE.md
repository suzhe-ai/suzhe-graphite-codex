# Architecture

`suzhe-graphite-codex` is engineered around a strict zero-binary-modification boundary: OpenAI Codex Desktop's MSIX / `.app` / `app.asar` files are never patched. Instead, a standalone, zero-dependency Node.js 22+ daemon injects the compiled CSS and JS runtime over Electron's loopback Chrome DevTools Protocol (`127.0.0.1:9335` by default).

## 1. Runtime Topology

```text
User Launches "Codex (Graphite)"
  └─> scripts/launch-codex.mjs (--restart / --force-restart / --dry-run)
        ├─ Verifies loopback CDP port is either free or already serving Codex (app://-/index.html)
        ├─ Synthesizes validated HTTP_PROXY / HTTPS_PROXY / ALL_PROXY / NO_PROXY (loopback-exempt) from env, config.json proxyArgs, or WinInet
        ├─ Ensures scripts/daemon.mjs --keep-alive is running (with PID-commandline safety check)
        └─ Starts Codex Desktop with --remote-debugging-port=<port> --remote-debugging-address=127.0.0.1

scripts/daemon.mjs (--keep-alive)
  ├─ Watches ~/.codex/suzhe-graphite/user/{config.json,custom.css,custom.js} via mtime+size stat cache
  ├─ Polls 127.0.0.1:<port>/json/list & attaches ONLY to targets matching ^app://-/index\.html(?:[?#]|$)
  ├─ Rejects 127.0.0.1 local dev pages, detached-window.html, and any non-loopback WebSocket URLs
  ├─ Re-attaches automatically across reloads, window re-opens, and OS sleep/resume socket drops
  └─ On uninstall (--cleanup) or enabled:false, invokes window.__cdxSelfClean() and removes injected nodes
```

## 2. Modular Source Layout (`src/manifest.json`)

Running `npm run build` deterministically concatenates the modular sources into committed `theme/custom.css` and `theme/custom.js`:

### CSS (`src/css/`, 7 modules)
| Module | Responsibility |
|---|---|
| `00-tokens-and-base.css` | Graphite dark semantic tokens, Windows ClearType + CJK `:lang(ja)`/`:lang(ko)` typography, scrollbars, popovers, dialogs, Settings overhaul |
| `10-titlebar-and-sidebar.css` | Single-row `43px` title bar (Win/Linux), collapsed sidebar hover-peek, trailing split-pane titlebar insets, airy `14px/34px` sidebar & structural hover actions |
| `20-thread-and-typography.css` | `733px` reading rhythm across local & Cloud `.MarkdownRoot`, compact dot timeline rail, code blocks, syntax tokens, tables, step-plan & interactive request cards |
| `30-composer-and-home.css` | `765px` floating pill composer, right-panel/narrow auto-exit, attachment pill cap, long-paste `.txt` tray & modal, Home `Chat \| Work` toggle & utility bar, Queued Messages card |
| `40-motion-and-indicators.css` | 240Hz FLIP iMessage bubble launch spring, Frame-1 optimistic send bubble, 2× supersampled sidebar comet spinner, native Codex status shimmer contrast, wave `New` divider, hidden/unfocused & reduced-motion pause |
| `50-usage-rail.css` | Native bottom-left Usage circle & official `.compactRows` quota popover polish |
| `60-light-theme.css` | Complete Warm Paper (`#FAF9F6`) light-theme override parity across every surface, hover, focus, border, modal, and Settings control |

### JS (`src/js/`, 8 modules)
| Module | Responsibility |
|---|---|
| `00-bus.js` | Shared `_bus` dispatcher, `__cdxPatchGen` hot-reload generation mutex, OS/locale detection, filename sanitizer, and `onClean(...)` registry |
| `05-perf-engines.js` | Blink selector optimizer (`:is()` bloom expansion, safe `:has()` & `.joined-PsQ4vh` pruning, pointer-mode `:has(:focus-visible)` parking, lossless `backdrop-filter` restore on uninstall) |
| `10-shell-and-sidebar.js` | Single-row `43px` title bar detection, sidebar footer tagging, `paintFirst` 2-frame thread switching, 8px drag threshold, cold-reload boot self-heal |
| `20-composer-and-paste.js` | Live container-width Pill/Expanded mode controller (`< 620px` & `data-composer-expanded="true"` auto-exit), zero-spinner optimistic Send handoff + `150ms` tactile pulse, 0ms three-state Stop cancelling ring, request-card `.cd-ask-rec-pill` & `0ms` custom write-in mutual exclusion, multi-locale Voice guard, lossless long-paste `.txt` tray & preview modal |
| `30-messages-and-motion.js` | Frame-1 optimistic send bubble + iMessage bubble launch physics, long-bubble auto-fold & `.txt` doc cards, in-place Card A step-plan morphing (`cd-epitaxy-check-draw`), lossless `\$100` inline-code currency sanitizer, `/compact` turn receipt styling, viewport scroll tracker |
| `50-new-divider.js` | Zero-height floating wave `New` unread divider across thread switches (`1600ms` hydration window) and window wakes (`>= 1s`) |
| `60-usage-rail.js` | Legacy v3 rail DOM cleanup hook (`removeLegacyRail`) ensuring clean migration for upgraders |
| `70-observer-and-cleanup.js` | Single zoned `MutationObserver` (`Z_SKIP`/`Z_PROSE`/`Z_TIMELINE`/`Z_SIDEBAR`/`Z_COMPOSER`/`Z_SHELL`), scroll-quiet deferral, single hidden-paused `4000ms` fallback interval, and idempotent `window.__cdxSelfClean()` |

## 3. Transactional Install, Update & Rollback

- **First-install snapshot & opt-in prompt preservation**: `scripts/install.mjs` records `initialBackup` on first install and preserves it across subsequent upgrades while writing timestamped per-upgrade snapshots under `~/.codex/suzhe-graphite/backups/`. `~/.codex/AGENTS.md` is untouched by default; passing `--with-prompt` (`--prompt-lang zh|en`) backs up any pre-existing `AGENTS.md` byte-for-byte before installing `prompts/AGENTS*.md`.
- **Clean uninstall order**: `scripts/uninstall.mjs` unloads OS autostart first (`launchctl bootout`/`unload` on macOS, Startup `.vbs` on Windows, XDG `.desktop` on Linux), safely terminates only verified `daemon.mjs` PIDs, invokes `--cleanup` on live Codex windows, removes shortcuts, restores `initialBackup` (including byte-exact `AGENTS.md` restoration when `promptInstalled` was recorded), and cleans runtime files.
- **Verified manual updater**: `scripts/update.mjs` never runs in the background. When invoked manually, it enforces `api.github.com`/`github.com` allowlists, extracts safely with zip-slip/symlink checks, validates SHA-256 checksums across `theme/`, `scripts/`, and `prompts/`, and forwards `--port` / `--with-prompt` / `--prompt-lang` / `--skip-prompt` / `--no-shortcuts` / `--no-autostart` to the downloaded installer.
