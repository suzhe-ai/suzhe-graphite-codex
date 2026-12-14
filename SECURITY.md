# Security Policy

## Security Posture

`suzhe-graphite-codex` is a strictly local desktop UI design layer, motion system, and Blink rendering-performance patch for OpenAI Codex Desktop:

- **Zero runtime network requests**, zero telemetry, zero remote fonts/scripts, and zero local SQLite/conversation file reads.
- **Loopback-only CDP hot injection**: `scripts/daemon.mjs` connects strictly to `127.0.0.1` (default port `9335`), rejects any non-loopback WebSocket debugger URL, and injects **only** into Codex main renderer targets (`app://-/index.html`). Localhost development pages (`127.0.0.1:*`) and detached auxiliary windows are never touched.
- **Zero application binary mutations**: never modifies OpenAI Codex MSIX packages, `app.asar`, `webview.asar`, or executables. Writes strictly to `~/.codex/suzhe-graphite/` and user-level autostart / shortcut entries, preserving an initial pre-Graphite backup snapshot plus per-upgrade backups for lossless rollback.
- **Strictly manual updater**: `scripts/update.mjs` (`update.bat` / `update.sh`) contacts the GitHub Releases API **only** when explicitly invoked by the user, enforces a strict host allowlist (`api.github.com` / `github.com`), validates tag format and symlink / zip-slip containment, verifies artifact SHA-256 prefixes against the Release checksum table, and hands off to the transactional backup installer.
- **Automated static & privacy checks**: CI scans all tracked text files for leaked tokens, private keys, personal emails, and local user paths on every push and pull request.

## Supported Versions

| Version | Supported |
|---|---|
| `6.x` | Yes |
| `< 6.0` | Please upgrade |

## Reporting a Vulnerability

If you discover a security or privacy issue (for example, unsafe DOM injection, path traversal in install/uninstall/update scripts, or leaked sensitive data), please **do not** open a public issue with exploit details.

Instead, report it privately via one of the following channels:

1. **GitHub Security Advisories** (preferred): use the **Report a vulnerability** button under the repository's **Security** tab.
2. **Direct maintainer contact**: Telegram `@RJ_HeatDeath` or via [suzhe.ai](https://suzhe.ai).

Please include steps to reproduce, affected version, and operating system. We aim to acknowledge reports within 48 hours.
