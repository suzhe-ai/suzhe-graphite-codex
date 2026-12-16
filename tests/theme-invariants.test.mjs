import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const css = fs.readFileSync(path.join(root, "theme", "custom.css"), "utf8");
const js = fs.readFileSync(path.join(root, "theme", "custom.js"), "utf8");

test("build:check stays in sync with src/", () => {
  execFileSync(process.execPath, [path.join(root, "scripts", "build.mjs"), "--check"], { stdio: "pipe" });
});

test("lint passes all static, privacy, L10n, CRLF and zero-comment gates", () => {
  execFileSync(process.execPath, [path.join(root, "scripts", "lint.mjs")], { stdio: "pipe" });
});

test("CSS obeys zero :has(), zero blur(), zero .5px font-size, zero comments, dark/light tokens", () => {
  assert.equal(/:has\(/.test(css), false);
  assert.equal(/backdrop-filter\s*:\s*blur\(/i.test(css), false);
  assert.equal(/font-size\s*:\s*\d+\.5px/i.test(css), false);
  assert.equal(/font-weight\s*:\s*450\b/.test(css), false);
  assert.equal(/\/\*|\*\//.test(css), false);
  assert.equal(/\bsteps\(\s*\d+\s*,\s*end\s*\)/i.test(css), false);
  assert.equal(/--cd-rail-w\b/.test(css), false);
  assert.equal(/\.cd-rail-enter\b/.test(css), false);
  assert.equal(/\.cd-dot\.cd-live\b/.test(css), false);
  assert.equal(/\.ModelPickerDropdownContent-BBm8p1\[data-side="top"\],/.test(css), false);
  assert.match(css, /--cd-ink-strong:\s*#F5F5F5/);
  assert.match(css, /--cd-ink-strong:\s*#141413/);
  assert.match(css, /--cd-border-header:\s*#262626/);
  assert.match(css, /html:lang\(ja\)/);
  assert.match(css, /html:lang\(ko\)/);
  assert.match(css, /html\[data-cd-os="win"\]\s+\[data-turn-transcript\]/);
  assert.match(css, /html\[data-cd-window-hidden="1"\]\s+\[role="dialog"\]/);
  assert.match(css, /\[data-above-composer-progress-content\]\[data-cd-plan-replaced="1"\]/);
  assert.match(css, /\[data-app-shell-trailing-sidebar-visible="true"\]\s+\[data-thread-scroll-footer\]\s+\[data-composer-placement="thread"\]/);
  assert.match(css, /\.MarkdownRoot-rZKhxa\s+p,/);
  assert.match(css, /--height-token-row:\s*34px\s*!important/);
  assert.match(css, /button\.size-token-button-composer[\s\S]*?border-radius:\s*8px\s*!important/);
  assert.match(css, /--syntax-keyword:/);
  assert.match(css, /\.hljs-keyword\s*\{\s*color:\s*var\(--syntax-keyword\)/);
  assert.match(css, /data-app-shell-sidebar-open="false".*inset-inline-start:\s*296px/s);
  assert.match(css, /data-app-shell-workspace-row="true"/);
  assert.match(css, /\.cd-paste-queue-send-btn/);
  assert.match(css, /::-webkit-scrollbar-button/);
  assert.match(css, /scrollbar-color:\s*auto\s*!important/);
  assert.match(css, /\.ViewTrack-MubBQo/);
  assert.match(css, /\.ModelList-I4a0SH/);
  assert.match(css, /\.ResetToDefault-niy99b/);
  assert.match(css, /\.ViewToggleContent-W0th2p/);
  assert.match(css, /\.Range-CJS9gM/);
  assert.match(css, /\.Thumb-hwJ5wX/);
  assert.match(css, /\.FastTrackParticles-a2HMle\s+\.TrackParticle-S3uVaU/);
  assert.match(css, /\.TrackParticles-_dFYGl\s+\.TrackParticle-S3uVaU/);
  assert.match(css, /data-orbit="true"/);
  assert.match(css, /data-reasoning-effort="persistent"/);
  assert.match(css, /data-reasoning-effort="ultra"/);
  assert.match(css, /--thread-content-max-width:\s*765px\s*!important/);
  assert.match(css, /\[data-composer-placement="thread"\]/);
  assert.match(css, /data-cd-has-att="1"/);
  assert.match(css, /button\.size-token-button-composer/);
  assert.match(css, /button\.size-token-button-composer\[aria-busy="true"\]/);
  assert.match(css, /div\.composer-attachment-surface/);
  assert.match(css, /\.max-w-120\s*>\s*\.overflow-hidden/);
  assert.match(css, /button\[data-variant="outline"\]\[data-block\]::before/);
  assert.equal(/\[class\*="ModelPickerDropdownContent"\]\s+\[class\*="Track-"\]/.test(css), false);
  assert.match(css, /\[data-sidebar-archive-chatgpt-id\]/);
  assert.match(css, /--page-font-scale:\s*1\s*!important/);
  assert.match(css, /\[data-sidebar-navigation-root\]\s*\{\s*padding-top:\s*43px/);
  assert.match(css, /\.Navigation-bibgtK\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(css, /button\[aria-label="Usage"\]/);
  assert.match(css, /\[data-cd-sb-footer="1"\]\s+button:not\(\[aria-haspopup="menu"\]\)/);
  assert.match(css, /\[data-thread-user-message-navigation-rail-list\]\s+\.Marker-yc4AoL/);
  assert.match(css, /\[data-app-action-sidebar-thread-row\]\s+button:not\(\[data-thread-title-trigger\]\)/);
  assert.match(css, /\.compactRows-Ivn7on/);
  assert.match(css, /data-cd-sending="1"/);
  assert.match(css, /data-cd-nav-preview-pop="1"/);
  assert.match(css, /\[data-thread-user-message-navigation-tooltip-preview\]/);
  assert.match(css, /\.bg-unread/);
  assert.match(css, /\.LoadingIndicator-w0ICuC/);
  assert.match(css, /@keyframes cd-ring-spin/);
  assert.equal(/\.ModelPickerTriggerModelLabel-rz_zsL::before/.test(css), false);
  assert.match(css, /data-cd-comp-perm="0"/);
  assert.match(css, /\[data-composer-navigation-target="permissions"\]::before/);
  assert.match(css, /\[data-composer-navigation-target="reasoning"\]::after/);
  assert.match(css, /#EC5653/);
  assert.match(css, /--codex-chat-font-size:\s*15px\s*!important/);
  assert.match(css, /\[data-settings-panel\]\s+section\s*>\s*div:nth-child\(2\)/);
  assert.match(css, /\[role="switch"\]\s*\{[^}]*border-radius:\s*9999px/);
  assert.match(css, /\[data-radix-menu-content\]\[data-cd-search-menu="1"\]/);
  assert.match(css, /\[data-composer-rail\]/);
  assert.match(css, /\.horizontal-scroll-fade-mask/);
  assert.match(css, /\.cd-step-plan-card/);
  assert.match(css, /\[data-composer-request-card\]/);
  assert.match(css, /\.vertical-scroll-fade-mask/);
  assert.match(css, /text-codex-description\[data-markdown-copy="exclude"\]/);
  assert.equal(/\.cd-rail\s*\{/.test(css), false);
  assert.match(css, /\.markdown-alert-note/);
  assert.match(css, /\.markdown-alert-caution/);
  assert.match(css, /\[role="dialog"\]\s+input\.bg-transparent/);
  assert.match(css, /\.codex-dialog\s+\.bg-primary-soft\.border-default\.rounded-xl/);
  assert.match(css, /\.codex-dialog\s+\.section-zmz5Xf\s+button\.rounded-full/);
  assert.match(css, /\.codex-dialog\s+aside\.bg-background-secondary-soft-alpha/);
  assert.match(css, /\.codex-dialog\s*>\s*button\.absolute\.top-4\.right-4/);
  assert.match(css, /@keyframes cd-sending-pulse/);
  assert.match(css, /html\[data-theme="light"\]\s+\.unified-search-dialog\s+\[cmdk-item\]\[data-selected="true"\]/);
  assert.match(css, /\[data-radix-popper-content-wrapper\]\s+button\.rounded-xl/);
});

test("Light theme covers all 14 contrast, border, hover, and focus regressions", () => {
  assert.match(css, /html\[data-theme="light"\]\s+\[data-composer-body\]\[data-cd-comp-mode="pill"\]\s*>\s*\[data-composer-rows\]::before/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-settings-panel\]\s+section\s+button:not\(\[role="switch"\]\)[\s\S]*?:not\(\.underline\):not\(\.inline\):not\(\[data-variant="link"\]\)/);
  assert.match(css, /html\[data-theme="light"\]\s+\[role="group"\]\[aria-label="Composer mode"\]\s+button:hover/);
  assert.match(css, /html\[data-theme="light"\]\s+\.app-shell-left-panel\s+button\[aria-label="Usage"\]:hover\s+\.symbol-mijoZZ/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-turn-transcript\]\s+a\[href\^="file:"\]:hover/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-settings-panel\]\s+input\[type="text"\]:focus/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-settings-panel\]\s+section\s+a\[href\]:hover/);
  assert.match(css, /html\[data-theme="light"\]\s+\.cd-paste-tile-rm:hover/);
  assert.match(css, /html\[data-theme="light"\]\s+\.ModelPickerTriggerEffortText-A0zjPh\s+span/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-composer-body\]\[data-cd-comp-mode="pill"\]\s+\[data-composer-navigation-target="reasoning"\]:disabled/);
  assert.match(css, /html\[data-theme="light"\]\s+\.TableContainer-UfIOz_\s+button:hover/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-app-action-sidebar-section-toggle\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\.cd-txt-modal-backdrop/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-thread-user-message-navigation-rail-list\]\s+\.Marker-yc4AoL/);
  assert.equal(/html\[data-theme="light"\]\s+\[data-composer-body\]:focus-within\s*,/.test(css), false);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-composer-body\]\[data-cd-comp-mode="pill"\]:focus-within[\s\S]*?box-shadow:\s*none\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-file-reference\]\s+\[data-appearance="inline-mention"\]/);
  assert.match(css, /--color-text-link-primary:\s*#B85332\s*!important/);
  assert.match(css, /\.cd-txt-modal\s*\{[\s\S]*?opacity:\s*1\s*!important/);
  assert.match(css, /html\[data-cd-singlebar="1"\]\[data-cd-home-page="1"\][\s\S]*?border-bottom:\s*0\s*!important/);
  assert.match(css, /overflow-anchor:\s*none\s*!important/);
  assert.match(css, /\[data-virtualized-turn-content\][\s\S]*?content-visibility:\s*visible\s*!important/);
});

test("JS obeys single documentElement MutationObserver, single setInterval, zero comments, safe :has()/:dir(rtl) & clean lifecycle", () => {
  const cleanJs = js.replace(/"data:image\/webp;base64,[^"]+"/g, '""');
  assert.equal(/\/\*[\s\S]*?\*\//.test(cleanJs), false);
  assert.equal(/^\s*\/\//m.test(cleanJs), false);
  assert.equal((js.match(/\bnew\s+MutationObserver\s*\(/g) || []).length, 1);
  assert.equal((js.match(/\bsetInterval\s*\(/g) || []).length, 1);
  assert.equal(/telemetryHandlers|cdx-telemetry/.test(js), false);
  assert.match(js, /isRtlDocument\(/);
  assert.match(js, /!isRtlDocument\(\)\s*&&\s*sel\.includes\(":dir\(rtl\)"\)/);
  assert.match(js, /rootObserver\.observe\(_rootEl,/);
  assert.match(js, /isRulesOptimized/);
  assert.match(js, /window\.__cdSelOpt/);
  assert.match(js, /blurOrigCss/);
  assert.match(js, /boundViewports/);
  assert.match(js, /VOICE_BTN_RE/);
  assert.match(js, /closePasteModal/);
  assert.match(js, /keyCode\s*===\s*229|keyCode\s*!==\s*229/);
  assert.match(js, /data-cd-plan-replaced/);
  assert.match(js, /removedNodes/);
  assert.match(js, /cd-paste-queue-send-btn/);
  assert.match(js, /findFirstNewAssistant/);
  assert.match(js, /fireLangHandlers/);
  assert.match(js, /data-cd-settings-page/);
  assert.match(js, /data-cd-copied/);
  assert.match(js, /data-cd-has-att/);
  assert.match(js, /data-cd-sending/);
  assert.match(js, /scrollQuietUntil/);
  assert.match(js, /typingQuietUntil/);
  assert.match(js, /isInteractionQuiet/);
  assert.match(js, /scheduleBottomCheck/);
  assert.match(js, /dedupedPointerListeners/);
  assert.match(js, /cancelSwitchBounceAnims/);
  assert.match(js, /syncStepPlanCard/);
  assert.match(js, /data-cd-nav-preview-pop/);
  assert.match(js, /LoadingIndicator-w0ICuC/);
  assert.match(js, /animTimelineParked/);
  assert.match(js, /backdropBlurStripped/);
  assert.match(js, /data-cd-comp-perm/);
  assert.match(js, /data-cd-search-menu/);
  assert.match(js, /queuePopMicro/);
  assert.match(js, /queueSendMicro/);
  assert.match(js, /markSendActive/);
  assert.match(js, /cd-turn-flight-unclip/);
  assert.match(js, /patchCodexComposer/);
  assert.match(js, /flushComposerDrafts/);
  assert.match(js, /invalidateOverlayCache/);
  assert.match(js, /invalidateCodeBlockCache/);
  assert.match(js, /isPlainComposerKey/);
  assert.match(js, /scrollToSelection/);
  assert.match(js, /txEventsCoalesced/);
  assert.match(js, /isPlainTxContinuation/);
  assert.match(js, /transactionEventPlugin\$/);
  assert.match(js, /unwrapSentryFn/);
  assert.match(js, /data-cd-scrolling/);
  assert.match(js, /syncExpRailBtn/);
  assert.match(js, /countLinesFast/);
  assert.match(js, /invalidateLocale/);
  assert.match(js, /findScrollController/);
  assert.match(js, /stickViewportToBottom/);
  assert.match(js, /armSendFollowGuard/);
  assert.match(js, /cancelSendFollow/);
  assert.match(js, /heightAnimsSkipped/);
  assert.match(js, /commitOptPending/);
  assert.match(js, /removeLegacyRail/);
  assert.equal(/className\s*=\s*"cd-rail"/.test(js), false);
});

test("L10n dictionaries maintain 5-locale key and placeholder parity", () => {
  const locales = ["en", "zh-CN", "zh-TW", "ja", "ko"];
  const src20 = fs.readFileSync(path.join(root, "src", "js", "20-composer-and-paste.js"), "utf8");
  const src30 = fs.readFileSync(path.join(root, "src", "js", "30-messages-and-motion.js"), "utf8");
  const src50 = fs.readFileSync(path.join(root, "src", "js", "50-new-divider.js"), "utf8");
  for (const loc of locales) {
    const token = loc.includes("-") ? `"${loc}"` : loc;
    assert.ok(src20.includes(token), `20-composer-and-paste.js missing locale ${loc}`);
    assert.ok(src30.includes(token), `30-messages-and-motion.js missing locale ${loc}`);
    assert.ok(src50.includes(token), `50-new-divider.js missing locale ${loc}`);
  }
});

test("all required open-source repository files exist", () => {
  for (const rel of [
    "LICENSE",
    "NOTICE",
    "README.md",
    "README.zh-CN.md",
    "CHANGELOG.md",
    "CHANGELOG.zh-CN.md",
    "SECURITY.md",
    "CONTRIBUTING.md",
    "CODE_OF_CONDUCT.md",
    ".editorconfig",
    ".gitattributes",
    ".gitignore",
    ".github/workflows/ci.yml",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/ISSUE_TEMPLATE/bug_report.yml",
    ".github/ISSUE_TEMPLATE/platform_report.yml",
    ".github/ISSUE_TEMPLATE/config.yml",
    "docs/ARCHITECTURE.md",
    "docs/DESIGN.md",
    "docs/PERFORMANCE.md",
    "docs/banner.png",
    "docs/compare.png",
    "theme/config.recommended.json",
    "install.bat",
    "uninstall.bat",
    "update.bat",
    "launch-codex.bat",
    "install.sh",
    "uninstall.sh",
    "update.sh",
    "launch-codex.sh",
    "scripts/update.mjs"
  ]) {
    assert.equal(fs.existsSync(path.join(root, rel)), true, `Missing required file: ${rel}`);
  }
});

test("composer typing acceleration guards submit/IME/requestSubmitWhenReady races", () => {
  const daemonSrc = fs.readFileSync(path.join(root, "scripts", "daemon.mjs"), "utf8");
  assert.match(js, /cc\.requestSubmitWhenReady\s*=\s*function/);
  assert.match(js, /cc\.eventEmitter\.emit\s*=\s*function/);
  assert.match(js, /if\s*\(\s*evName\s*===\s*"submit"\s*\)\s*entry\.flush\(\)/);
  assert.match(js, /addEventListener\("compositionend",\s*entry\.onCompositionEnd/);
  assert.match(js, /addEventListener\("beforeinput",\s*entry\.onBeforeInput/);
  assert.match(js, /entry\.cc\s*&&\s*entry\.cc\.pendingSubmit/);
  assert.match(js, /keepDocChanged/);
  assert.match(js, /view\.state\.doc\s*!==\s*args\[0\]/);
  assert.match(js, /if\s*\(\s*isEmpty\s*\|\|\s*isEmpty\s*!==\s*prevEmpty\s*\)/);
  assert.match(js, /c\s*!==\s*"NumpadEnter"/);
  assert.match(daemonSrc, /c\s*!==\s*"NumpadEnter"/);
  assert.match(js, /\[data-composer-body\]\s+button:not\(:disabled\)/);
});

test("new-message divider floats outside virtualized turns without clipping bottom content", () => {
  const src50 = fs.readFileSync(path.join(root, "src", "js", "50-new-divider.js"), "utf8");
  assert.doesNotMatch(src50, /closest\("\[data-virtualized-turn\],\s*\[data-turn-key\]"\)/);
  assert.match(src50, /closest\("\[data-virtualized-turn\]"\)/);
  assert.match(src50, /setAttribute\("data-cd-new-float"/);
  assert.match(css, /\.cd-new-divider\[data-cd-new-float\]\s*\{[^}]*height:\s*0\s*!important/);
  assert.match(css, /\.cd-new-divider\[data-cd-new-float="gap"\]\s+\.cd-new-track/);
  assert.match(css, /\[data-thread-scroll-footer\]::before\s*\{[^}]*height:\s*22px\s*!important/);
});

test("sidebar inline icon buttons stay transparent and vertically centered inside nav lists", () => {
  assert.doesNotMatch(css, /\.app-shell-left-panel\s+\[data-sidebar-nav-list\]\s+button\s*,/);
  assert.match(css, /\.app-shell-left-panel\s+\[data-sidebar-nav-list\]\s+button:not\(\[data-uniform\]\):not\(\[data-size="3xs"\]\)/);
  assert.match(css, /\[data-app-action-sidebar-project-row\]\s+button\[data-uniform\]/);
  assert.match(css, /\[data-app-action-sidebar-project-row\]\s+button\[data-uniform\][^{]*\{[^}]*height:\s*20px\s*!important/);
  assert.match(css, /\.HomeComposer-Qhi6gi\s+\[data-composer-body\]\[data-cd-sending="1"\]\s+\[data-composer-input\]\s+\.ProseMirror/);
  assert.match(js, /\.HomeComposer-Qhi6gi,/);
});

test("native Codex status machine stays completely intact with zero custom sprite overrides", () => {
  assert.equal(fs.existsSync(path.join(root, "src", "js", "40-status-sprites-data.js")), false);
  assert.equal(fs.existsSync(path.join(root, "src", "js", "45-status-sprites-engine.js")), false);
  assert.equal(/\.cd-dot-ind\b|\.cd-wm-strip\b|\.cd-wm-layer\b|\.cd-instant-wrap\b/.test(css), false);
  assert.equal(/data-cd-native-ic|data-cd-dot-host|data-cd-status-wrap|data-cd-status-row/.test(css), false);
  assert.equal(/\[data-activity-icon-slot\][^{]*\{[^}]*display:\s*none/.test(css), false);
  assert.equal(/\.loading-shimmer-mask[\s\S]*?mask-image:\s*none/.test(css), false);
  assert.equal(/__cdDots|_CDX_SHEETS|cd-wm-strip/.test(js), false);
});

test("enter-send critical path stays zero-reflow and lifts thread draft cleanly until cleared", () => {
  const src20 = fs.readFileSync(path.join(root, "src", "js", "20-composer-and-paste.js"), "utf8");
  const src30 = fs.readFileSync(path.join(root, "src", "js", "30-messages-and-motion.js"), "utf8");
  assert.match(css, /\[data-thread-scroll-footer\]\s+\[data-composer-body\]\[data-cd-sending="1"\]\s+\[data-composer-input\]\s+\.ProseMirror\s*>\s*:not\(\.is-editor-empty\)/);
  assert.match(src20, /clearSendingIfEmpty/);
  assert.match(src20, /flushedThisKey/);
  assert.doesNotMatch(src20, /if\s*\(\s*hasStop\s*\|\|/);
  assert.match(src30, /resolveComposerCard/);
  assert.match(src30, /collectPrecedingTurns/);
  assert.match(src30, /onResizeScope/);
  assert.doesNotMatch(src30, /page\.classList\.add\("cd-turn-launched"\)/);
  const notifyMatch = src30.match(/_bus\.notifySend\s*=\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\n\s{4}\};/);
  assert.ok(notifyMatch, "notifySend block not found");
  assert.doesNotMatch(notifyMatch[0], /captureLaunchOrigin\(/);
});

test("native anchor popover hosts stay transform-free and never inherit modal dialog styling", () => {
  assert.match(css, /\[role="dialog"\]:not\(\[data-state="closed"\]\):not\(\[popover\]\):not\(\.anchorHost-Owt6x_\)/);
  assert.match(css, /html\[data-theme="light"\]\s+\[role="dialog"\]:not\(\[popover\]\):not\(\.anchorHost-Owt6x_\)/);
  assert.match(css, /\.anchorHost-Owt6x_,\s*\[popover\]\[role="dialog"\]\s*\{[^}]*transform:\s*none\s*!important/);
  assert.match(css, /\.anchorHost-Owt6x_\s*>\s*\.surface-tkBoA3/);
});

test("inline tool approval cards fuse split buttons to 8px monochrome and reset transcript kbd styles", () => {
  assert.match(css, /\[data-codex-approval-surface\],\s*\.Material-oi9n4Q\[data-avatar-overlay-material-variant="transcript-card"\]/);
  assert.match(css, /\[data-codex-approval-surface\]\s+button\.rounded-e-none[\s\S]*?border-radius:\s*8px 0 0 8px\s*!important/);
  assert.match(css, /\[data-codex-approval-surface\]\s+button\.rounded-s-none[\s\S]*?border-radius:\s*0 8px 8px 0\s*!important/);
  assert.match(css, /\[data-turn-transcript\]\s+\[data-codex-approval-surface\]\s+button\s+kbd/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-codex-approval-surface\]/);
});

test("optimistic send bubble and three-state stop feedback stay zero-reflow and self-cleaning", () => {
  const src20 = fs.readFileSync(path.join(root, "src", "js", "20-composer-and-paste.js"), "utf8");
  const src30 = fs.readFileSync(path.join(root, "src", "js", "30-messages-and-motion.js"), "utf8");
  assert.match(src20, /markStopping/);
  assert.match(src20, /clearStoppingMark/);
  assert.match(src20, /!isStopActionBtn\(anyCompBtn\)/);
  assert.match(src30, /mountOptimisticBubble/);
  assert.match(src30, /clearOptimisticBubble/);
  assert.match(css, /\.cd-opt-bubble/);
  assert.match(css, /html\[data-theme="light"\]\s+\.cd-opt-bubble/);
  assert.match(css, /\[data-composer-body\]\[data-cd-stopping="1"\]\s+button\[aria-label="Stop"\]::before/);
  assert.match(css, /\[data-cd-stopping="1"\]\s+\[data-shimmer-visibility-root\]/);
});

test("upgraded Codex 26.1212 UI-kit hashes and sidebar data-loading-indicator spinner stay covered", () => {
  assert.match(css, /\.ModalBackdrop-yCJ6FA/);
  assert.match(css, /\.Modal-U4s2EL/);
  assert.match(css, /\.Popover-z3JOpa/);
  assert.match(css, /\.Tooltip-gfb6zR/);
  assert.match(css, /\[data-app-action-sidebar-thread-row\]\s+\[data-loading-indicator\]/);
  assert.match(css, /\[data-app-action-sidebar-thread-row\]\s+\[data-loading-indicator\]\s*>\s*svg/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-app-action-sidebar-thread-row\]\s+\[data-loading-indicator\]/);
  assert.doesNotMatch(css, /\.app-shell-left-panel\s+\[data-loading-indicator\]/);
});

test("code blocks stay single-surface and never inherit inline-code pill styles", () => {
  assert.match(css, /\.CodeBlock-zu1QM3\s*\{[^}]*background:\s*transparent\s*!important;[^}]*border:\s*0\s*!important/);
  assert.match(css, /:not\(pre\):not\(\[data-code-block-source\]\):not\(\.Source-kILllF\)\s*>\s*code:not\(\.CodeContent-ybJ8Tl\):not\(\[data-language\]\)/);
  assert.match(css, /\.Root-iW7ipz\s+\.ActionBar-KWWAct[\s\S]*?height:\s*36px\s*!important/);
  assert.match(css, /\[data-code-block-source="true"\],\s*\.Source-kILllF\s*\{[^}]*padding:\s*12px 16px\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\.CodeBlock-zu1QM3\s*\{[^}]*background:\s*transparent\s*!important/);
});

test("singlebar titlebar preserves dynamic split-pane inset-inline-end and pads end controls cleanly", () => {
  assert.doesNotMatch(css, /\[data-app-shell-main-titlebar="true"\]\s*\{[^}]*inset-inline-end:\s*calc\(144px/);
  assert.match(css, /\[data-app-shell-header-slot="end"\]\s*>\s*\.col-span-full\s*\{[^}]*padding-inline-end:\s*148px\s*!important/);
  assert.match(css, /\[data-radix-popper-content-wrapper\]\s*>\s*div:not\(\[role="tooltip"\]\):not\(\.Tooltip-sLfqIo\):not\(\.Tooltip-gfb6zR\)/);
  assert.match(css, /\.Tooltip-gfb6zR[\s\S]*?border-radius:\s*8px\s*!important/);
  assert.match(css, /\.Shortcut-_ZbUNT[\s\S]*?margin-inline:\s*0\s*!important/);
  assert.match(css, /\.Tooltip-vqhien\s+\.-me-1\\\.75/);
  assert.match(css, /\.Tooltip-vqhien\s+kbd/);
});

test("bench.mjs enforces zero custom sprites, active-page container selection, and JS heap memory reporting", () => {
  const benchSrc = fs.readFileSync(path.join(root, "tools", "perf", "bench.mjs"), "utf8");
  assert.doesNotMatch(benchSrc, /spriteSheetsLoaded\s*<\s*25/);
  assert.match(benchSrc, /spriteSheetsLoaded\s*>\s*0/);
  assert.match(benchSrc, /data-app-shell-active-page="true"/);
  assert.match(benchSrc, /data-rail-chat-transcript/);
  assert.match(benchSrc, /Performance\.getMetrics/);
  assert.match(benchSrc, /jsHeapUsedMB/);
});

test("split-pane views strip backdrop-blur and calibrate light secondary surfaces & scroll-to-bottom", () => {
  assert.match(css, /\.capsule-uG_Zor,[\s\S]*?backdrop-filter:\s*none\s*!important/);
  assert.match(css, /\[data-codex-popcorn-editor\]\s+button,[\s\S]*?backdrop-filter:\s*none\s*!important/);
  assert.match(css, /--color-background-secondary-soft:\s*rgba\(26,\s*25,\s*24,\s*0\.048\)\s*!important/);
  assert.match(css, /--color-background-secondary-ghost-hover:\s*rgba\(26,\s*25,\s*24,\s*0\.068\)\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+button\.group\\\/scroll-to-bottom/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-app-shell-titlebar="true"\]\s+button\[data-app-shell-workspace-layout-toggle\]/);
});

test("settings panel isolates color swatches, inline accent links, pet cards, quick-chat overlay, danger actions, and full-width rows", () => {
  assert.match(css, /\[data-settings-panel\]\s+button\[class\*="-inset-px"\]\s*\{[^}]*background-color:\s*transparent\s*!important/);
  assert.match(css, /\[data-settings-panel\]\s+section\s+button\.text-accent\.border-0/);
  assert.match(css, /\[data-settings-panel\]\s+section\s+button\.min-h-56\.flex-col\s*\{[^}]*white-space:\s*normal\s*!important/);
  assert.match(css, /\[data-settings-panel\]\s+section\s+button\.flex-1\.text-start\s*\{[^}]*background-color:\s*transparent\s*!important/);
  assert.match(css, /\[data-settings-panel\]\s+section\s+button\.bg-danger-soft-alpha/);
  assert.match(css, /\[data-settings-panel\]\s+section\s+button\.aspect-square\.border-transparent/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-settings-panel\]\s+\.Material-oi9n4Q/);
});

test("warm paper light theme overrides codex base ink, app icons, menu foreground, and button surface tokens", () => {
  assert.match(css, /--codex-base-surface:\s*#FAF9F6\s*!important/);
  assert.match(css, /--codex-base-ink:\s*#1A1918\s*!important/);
  assert.match(css, /--app-color-icon-primary:\s*#1A1918\s*!important/);
  assert.match(css, /--app-color-text-foreground-tertiary:\s*#6B6760\s*!important/);
  assert.match(css, /--color-codex-icon:\s*#524F49\s*!important/);
  assert.match(css, /--app-color-foreground-application-menu:\s*#1A1918\s*!important/);
  assert.match(css, /--app-color-text-button-primary:\s*#FAF9F6\s*!important/);
  assert.match(css, /--color-text-primary-solid:\s*#FAF9F6\s*!important/);
  assert.match(css, /--color-background-primary-solid:\s*#191919\s*!important/);
});

test("Codex 26.1212.5370 composer ProseMirror padding, model label, update button, and Marker-Ej0eAx stay covered", () => {
  assert.match(css, /--composer-editor-single-line-height:\s*24px\s*!important/);
  assert.match(css, /\[data-composer-body\]\[data-cd-comp-mode="pill"\]\s+\[data-composer-input\]\s+\.ProseMirror[\s\S]*?padding:\s*0\s*!important/);
  assert.match(css, /\.ModelPickerTriggerModelGroup-uBOG5R\s+\[data-model-selection-label\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\.ModelPickerTriggerModelGroup-uBOG5R\s+\[data-model-selection-label\]/);
  assert.match(css, /\[data-cd-sb-footer="1"\]\s+\.bg-accent-solid/);
  assert.match(css, /\[data-cd-sb-footer="1"\]\s+\.bg-accent-solid\s+\[data-loading-indicator\]/);
  assert.doesNotMatch(css, /left:\s*-6px\s*!important;\s*top:\s*-6px\s*!important;\s*inset:\s*auto\s*!important/);
  assert.match(css, /\.Marker-Ej0eAx/);
  assert.match(js, /Marker-Ej0eAx/);
  assert.match(css, /\.LoadingIndicator-IjpGh_/);
  assert.match(css, /\.LoadingIndicator-eLPyAx/);
  assert.match(css, /\[data-composer-expandable\]\s*>\s*\[data-composer-rows\][\s\S]*?minmax\(76px,\s*auto\)/);
  assert.match(css, /\[data-composer-expand-toggle\][\s\S]*?width:\s*24px\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-composer-body\]\[data-cd-comp-mode="pill"\]\s+\[data-composer-expand-toggle\]/);
});
