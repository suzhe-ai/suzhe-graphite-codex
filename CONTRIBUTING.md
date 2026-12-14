# Contributing to suzhe-graphite-codex

Thank you for helping improve `suzhe-graphite-codex`. Bug fixes, macOS / Linux / non-English / HiDPI verifications, localization refinements, and documentation updates are welcome.

## Development Workflow

1. **Prerequisites**: Node.js `22+` (zero `npm install` dependencies required).
2. **Edit modular sources only**:
   - CSS modules live in `src/css/` (ordered by [src/manifest.json](src/manifest.json)).
   - JS modules live in `src/js/` (ordered by [src/manifest.json](src/manifest.json)).
   - **Never hand-edit `theme/custom.css` or `theme/custom.js` directly.**
3. **Rebuild committed artifacts**:
   ```sh
   npm run build
   ```
   Built `theme/` files remain committed so end users downloading a release ZIP can run `install.bat` / `install.sh` with zero dependencies.
4. **Run the full quality gate** (mirrors GitHub Actions CI across Ubuntu, macOS, and Windows):
   ```sh
   npm run check
   ```
   This executes `build:check`, `lint`, and the `node:test` test suite under `tests/`.

## Hard Engineering Constraints (CI-Enforced)

- **Never modify OpenAI Codex application binaries, `app.asar`, or `webview.asar`**.
- **CSS budgets**:
  - `0` `:has()` selectors
  - `0` active `backdrop-filter: blur()` declarations
  - `0` fractional `.5px` `font-size` values
  - `0` `font-weight: 450` declarations
  - `0` comments (`/* */`)
  - Sprite animations must use `steps(N, jump-none)` (never `end`)
  - Balanced braces; pure LF line endings (`.bat` files use CRLF)
- **JS budgets**:
  - `<= 1` `MutationObserver` across the entire patch (attach new handlers to `_bus`)
  - `<= 1` `setInterval` (attach periodic checks to `_bus.slowTicks`)
  - `0` comments (`/* */` or `//`) in frontend runtime files
  - Register every listener, observer, and custom DOM attribute with `onClean(...)` so hot reloads and uninstall restore the page cleanly
  - Zero outbound network requests, zero telemetry, zero remote assets, zero SQLite/disk reads
- **Localization parity**:
  - Any new key added to `PASTE_I18N`, `I18N`, `WORKING_LABELS`, or `LABEL` must be populated across all 5 supported locales (`en`, `zh-CN`, `zh-TW`, `ja`, `ko`) with matching `{n}` / `{name}` / `{size}` placeholders. `npm run lint` verifies parity automatically.
  - Prefer structural DOM attributes (`data-*`, `role`, `aria-haspopup`) over English-only `aria-label` matches.
- **Privacy**: never commit personal paths, usernames, emails, tokens, API keys, or screenshots containing private conversation text.

## Live Verification for UI Changes

When changing layout, selectors, or runtime behavior:

1. Test both **Dark Graphite** and **Warm Paper Light** themes (via Codex Settings → Appearance).
2. Verify Home (`Chat | Work`), Collapsed Sidebar Titlebar, Expanded Fullscreen Composer (`⤢`), Right Split-Pane (`Show tabs`), Settings subpages, Search / Invite Modals, and Model Picker.
3. Run `npm run bench` both on a fresh thread and after visiting Settings & Plugins (75+ stylesheets) and confirm all DOM insertion zones stay well within budget (`< 8ms`) with `activeBlurs === 0` and `spriteSheetsLoaded === 25`.
4. Attach cropped, sanitized screenshots in your pull request.

## Reference

- [README.md](README.md) / [README.zh-CN.md](README.zh-CN.md) — overview & installation
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — daemon, CDP lifecycle & modular runtime architecture
- [docs/DESIGN.md](docs/DESIGN.md) — color tokens, typography & ClearType calibration
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — Blink invalidation & zero-jank scroll engineering
- [CHANGELOG.md](CHANGELOG.md) / [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md) — version history
- [SECURITY.md](SECURITY.md) — security reporting policy
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — community standards
