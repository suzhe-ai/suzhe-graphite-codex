import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { SCROLLBAR_AUDIT_EXPR, collectBenchWarnings } from "../tools/perf/bench.mjs";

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
    "prompts/AGENTS.md",
    "prompts/AGENTS.en.md",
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
  assert.match(css, /\[role="dialog"\]:not\(:where\(\[data-state="closed"\],\s*\[popover\],\s*\.anchorHost-Owt6x_/);
  assert.match(css, /html\[data-theme="light"\]\s+\[role="dialog"\]:not\(:where\(\[popover\],\s*\.anchorHost-Owt6x_/);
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
  assert.match(css, /\[data-app-action-sidebar-thread-row\]\s+\[data-loading-indicator\]\s*>\s*\*/);
  assert.match(css, /\[class\*="not-aria-busy:"\]:not\(\[aria-busy="true"\]\)\s*>\s*\[data-loading-indicator\]/);
  assert.match(css, /--decorative-animation-play-state:\s*paused\s*!important/);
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
  assert.match(css, /\[data-radix-popper-content-wrapper\]\s*>\s*div:not\(:where\(\[role="tooltip"\],\s*\.Tooltip-sLfqIo,\s*\.Tooltip-gfb6zR/);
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

test("Codex 26.1215 / 26.1216 drifted UI-kit, ModelPicker effort viewport, DIL Markdown, and LoadingIndicator hashes stay covered", () => {
  for (const token of [
    ".Tooltip-QFtnx6",
    ".Shortcut-BYz79x",
    ".ShortcutLayout-poLLOP",
    ".Modal-QZnsyI",
    ".DialogViewport-uAqtMa",
    ".ModalBackdrop-yB1i8f",
    ".Popover-a2WDil",
    ".Popover-Tdjgqb",
    ".SegmentedControl-VTtRGq",
    ".SegmentedControlThumb-b5xaTC",
    ".SegmentedControlOption-lJJDm6",
    ".Track-bMH4NQ",
    ".Range-Vt7erK",
    ".Fill-nKJTzJ",
    ".Thumb-wDaaG7",
    ".ModelPickerTriggerModelText-W2hMlT",
    ".ModelPickerTriggerEffortViewport-Dfg4Xz",
    ".ModelPickerTriggerEffortLabel-xGzgW7",
    ".StreamedComposer-cDeYiT",
    ".LoadingIndicator-xL4_Ck",
    ".LoadingIndicator-POR5MP",
    ".LoadingIndicator-ptsUWg",
    ".LoadingIndicator-X5dJcw",
    ".InlineCode-uSVqUw",
    ".InlineCode-xh6fIz",
    ".CodeBlock-BoDAcA",
    ".CodeBlock-VzofHO",
    ".CodeBlock-rQXLhG",
    ".CodeBlock-UEg77m",
    ".TableContainer-KGOxFd",
    ".TableContainer-e9UiW9",
    ".Table-DxKzo2",
    ".Table-KPQvdL",
    ".Table-_MHXJd",
    ".Table-ZbSnXg"
  ]) {
    assert.ok(css.includes(token), `CSS missing Codex 26.1215 selector ${token}`);
  }
  assert.match(css, /\.ModelPickerTriggerEffortLabel-xGzgW7[\s\S]*?-webkit-mask-image:\s*none\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\.Tooltip-QFtnx6/);
  assert.match(css, /html\[data-theme="light"\]\s+\.Modal-QZnsyI/);
  assert.match(css, /html\[data-theme="light"\]\s+\.Popover-a2WDil/);
  assert.match(css, /html\[data-theme="light"\]\s+\.ModelPickerTriggerEffortLabel-xGzgW7/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-app-action-sidebar-thread-row\]\s+\.LoadingIndicator-xL4_Ck/);
  assert.match(js, /LoadingIndicator-xL4_Ck/);
  assert.match(js, /StreamedComposer-cDeYiT/);
  assert.equal(/Marker-nELatq/.test(js), false, "DIL list bullet Marker-nELatq must never be parked as a timeline rail dot");
});

test("Codex 26.1215 new :has() invalidators, TableScroller animation-timeline, and 17 glass blur surfaces are neutralized", () => {
  for (const jsPat of [
    "aO53eV",
    "StreamedComposer-cDeYiT",
    "MermaidBlock-zsG6ii",
    "data-paragen-layer",
    "InlineMentionFocusRing-j8iO1a",
    "shell-yWQKe6",
    "filterTags-NLxoNh",
    "TableScroller-"
  ]) {
    assert.ok(js.includes(jsPat), `05-perf-engines.js missing Codex 26.1215 perf rule: ${jsPat}`);
  }
  for (const blurSel of [
    ".voicePickerOverlay-GwLhjh",
    ".miniSurface-co74kh",
    ".ProviderBadge-DOCgW0",
    ".Controls-RsEhh2",
    ".StatePanel-gtuboJ",
    ".Profile-rS5tzr",
    ".overlay-Bp9c9p",
    ".enterpriseOverlay-Fi4mBV",
    ".softOverlay-Z3NWHE",
    ".reply-chain-backdrop",
    "[data-image-preview-toolbar]"
  ]) {
    assert.ok(css.includes(blurSel), `CSS missing Codex 26.1215 zero-blur override: ${blurSel}`);
  }
});

test("Card A step-plan in-place morphing, check-draw animation, and tactile pending press match suzhe-graphite", () => {
  const src30 = fs.readFileSync(path.join(root, "src", "js", "30-messages-and-motion.js"), "utf8");
  assert.match(css, /@keyframes cd-step-card-in/);
  assert.match(css, /@keyframes cd-epitaxy-check-draw/);
  assert.match(css, /\.cd-step-plan-card\[data-cd-sp-enter="1"\]/);
  assert.match(css, /\.cd-step-ic-done\[data-cd-check-draw="1"\]/);
  assert.match(css, /\.cd-step-plan-row\[data-step-status="pending"\]:active[\s\S]*?scale\(0\.995\)/);
  assert.doesNotMatch(src30, /card\.innerHTML\s*=\s*""/);
  assert.match(src30, /data-cd-check-draw/);
  assert.match(src30, /data-cd-sp-enter/);
});

test("Interactive request card aligns #242424/#FFFFFF surfaces, neutral monochrome primary CTA, .cd-ask-rec-pill, and 0ms write-in mutual exclusion", () => {
  assert.match(css, /\[data-composer-request-card\]\s*\{[\s\S]*?background-color:\s*#242424\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-composer-request-card\]\s*\{[\s\S]*?background-color:\s*#FFFFFF\s*!important/);
  assert.doesNotMatch(css, /html\[data-theme="light"\]\s+\[data-composer-request-card\],\s*\n[\s\S]*?background-color:\s*#F4F3EE/);
  assert.match(css, /\[data-composer-request-card\]\s+button\[data-variant="primary"\][\s\S]*?background-color:\s*#EFEFEF\s*!important;\s*color:\s*#191919\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-composer-request-card\]\s+button\[data-variant="primary"\][\s\S]*?background-color:\s*#191919\s*!important;\s*color:\s*#FAF9F6\s*!important/);
  assert.match(css, /\.cd-ask-rec-pill/);
  assert.match(css, /html\[data-theme="light"\]\s+\.cd-ask-rec-pill/);
  assert.match(css, /\[data-composer-request-card\]\[data-cd-writein-active="1"\]/);
  assert.match(js, /upgradeRequestCardOptions/);
  assert.match(js, /syncRequestCardWriteIn/);
  assert.match(js, /data-cd-writein-active/);
});

test("Selection tokens, color-scheme iframe lock, code font-variation isolation, send pulse, voice recording pill, and currency sanitizer match suzhe-graphite", () => {
  const ciYml = fs.readFileSync(path.join(root, ".github", "workflows", "ci.yml"), "utf8");
  assert.match(ciYml, /macos-15-intel/);
  assert.doesNotMatch(ciYml, /macos-latest/);
  assert.match(css, /--cd-selection:\s*rgba\(37,\s*125,\s*224,\s*0\.35\)/);
  assert.match(css, /--cd-selection:\s*rgba\(37,\s*125,\s*224,\s*0\.20\)/);
  assert.match(css, /--cd-diff-add:\s*#32D74B/);
  assert.match(css, /--cd-diff-add:\s*#1E9E3C/);
  assert.match(css, /html:not\(\[data-theme="light"\]\)\s+iframe:not\(\.scheme-normal\)[\s\S]*?color-scheme:\s*dark\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+iframe:not\(\.scheme-normal\)[\s\S]*?color-scheme:\s*light\s*!important/);
  assert.match(css, /code,\s*pre,\s*kbd,\s*samp\s*\{\s*font-variation-settings:\s*normal\s*!important;\s*\}/);
  assert.match(css, /button\[data-cd-send-pulse="1"\]/);
  assert.match(css, /\[data-dictation-recording-controls\]/);
  assert.match(css, /\[data-codex-diff-view\]/);
  assert.match(css, /\.cd-compact-receipt/);
  assert.match(js, /pulseSendButton/);
  assert.match(js, /sanitizeEscapedCurrencyCodes/);
  assert.match(js, /data-cd-raw-code/);
});

test("React 19 ViewTransition zero-snapshot fast-path, nested CSS placeholder, Summary titlebar isolation, and swipe-page scoping stay intact", () => {
  assert.match(js, /viewTransitionsBypassed/);
  assert.match(js, /platformRulesParked/);
  assert.match(js, /document\.startViewTransition\s*=\s*function/);
  assert.match(js, /if\s*\(\s*origStartVT\s*\)\s*document\.startViewTransition\s*=\s*origStartVT/);
  assert.doesNotMatch(js, /swapTo\(rec,\s*PLACEHOLDER\)/);
  assert.match(js, /data-codex-history-swipe-page/);
  assert.match(js, /syncTimelineRoots/);
  assert.match(js, /pendingTimelineRoots/);
  assert.match(js, /data-cd-summary-open/);
  assert.match(js, /--cd-summary-w/);
  assert.match(css, /view-transition-name:\s*none\s*!important/);
  assert.match(css, /webview\[inert\]\[aria-hidden="true"\][\s\S]*?content-visibility:\s*hidden\s*!important/);
  assert.match(css, /html\[data-cd-singlebar="1"\]\[data-cd-summary-open="1"\]\s+\[data-app-shell-titlebar="true"\]\s+\[data-app-shell-main-titlebar="true"\]/);
  assert.match(css, /html\[data-cd-singlebar="1"\]\s+\[data-app-shell-titlebar="true"\]\s*>\s*div\.border-s\s+h2[\s\S]*?padding-inline-end:\s*148px\s*!important/);
  assert.doesNotMatch(css, /html\[data-cd-home-page="1"\]\s+\[data-composer-layout\]/);
  assert.doesNotMatch(css, /\[data-cd-lift-pill="1"\]\[data-side="top"\]/);
  assert.doesNotMatch(css, /\.Lenses-zy6Jjg[\s\S]{0,120}?display:\s*none/);
  assert.doesNotMatch(css, /\.Particles-P4KylU[\s\S]{0,120}?display:\s*none/);
  assert.match(css, /\.Lenses-zy6Jjg\s*\{[\s\S]*?fill:\s*#F5F5F5\s*!important/);
  assert.match(css, /\[data-lock-reason="desktop"\]\s+\.Root-MhaajB\[data-locked="true"\]\s+\.Thumb-hwJ5wX[\s\S]*?margin-inline:\s*0\s*!important/);
  assert.match(css, /\[data-app-shell-fade="true"\]/);
  assert.match(css, /\[data-transcript-key="turn-diff"\]\s*>\s*div/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-transcript-key="turn-diff"\]\s*>\s*div/);
  assert.match(css, /aside\[data-pip-obstacle="thread-summary-panel"\][\s\S]*?--page-font-scale:\s*1\s*!important/);
  assert.match(css, /\[data-summary-panel-variant="summary"\]\s+section,\s*\[data-summary-panel-variant="summary"\]\s+article\s*\{[\s\S]*?background-color:\s*transparent\s*!important/);
  assert.match(css, /\[data-slot="thread-summary-panel-item-button"\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-summary-panel-variant="summary"\]\s+\[data-slot="thread-summary-panel-item-button"\]:hover::before/);
  assert.match(js, /data-cd-summary-pop/);
  assert.match(css, /\[data-slot="popover-content"\]\[data-cd-summary-pop="1"\]\[data-state="open"\]\s*>\s*div/);
  assert.match(css, /\[data-pip-obstacle="thread-summary-panel-popover"\]\s*>\s*\[data-summary-panel-variant="summary"\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-pip-obstacle="thread-summary-panel-popover"\]\s+\[data-summary-panel-variant="summary"\]\s+header/);
  assert.match(css, /\[data-app-shell-tab-row="true"\]\s+\.group\\\/tab\s*>\s*span\[aria-hidden="true"\]:not\(\.bg-secondary-ghost-hover\)/);
  assert.match(css, /\[data-app-shell-tab-row="true"\]\s+\[role="tab"\]\[aria-selected="false"\]/);
  assert.match(css, /\[class\*="annotationTheme-"\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\[class\*="annotationTheme-"\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-transcript-key="turn-diff"\]\s+\.group\\\/turn-diff-header\s+button:not\(\.inset-0\)\.border-default/);
  assert.match(js, /syncMenubarRows/);
  assert.match(js, /pickVisible\("aside\.app-shell-left-panel"\)/);
  assert.match(css, /\[data-composer-placement="home"\]\s+\.HomeComposer-Qhi6gi\s+\[data-composer-layout\]/);
  assert.match(css, /\[data-composer-rail-item\]:not\(\[data-composer-utility-rail\]\):not\(\[data-composer-rail-item="exiting"\]\)/);
  assert.match(css, /\[data-composer-utility-rail\]\s+button/);
  assert.match(css, /--suggestion-menu-header-background:\s*var\(--cd-surface-3\)\s*!important/);
  assert.match(css, /\.unified-search-dialog\s+\.resize[\s\S]*?resize:\s*none\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\.messaging-root[\s\S]*?--color-background-primary:\s*#FAF9F6\s*!important/);
  assert.match(css, /\.header-HP_UoL\.h-36/);
  assert.match(css, /\.TickRail-KLjYfZ\s*\{[\s\S]*?width:\s*100%\s*!important[\s\S]*?overflow:\s*hidden\s*!important/);
  assert.match(css, /\.Thumb-hwJ5wX\.SingleTick-Fqwjxi\[data-joining="true"\]/);
  assert.match(css, /html\[data-theme="light"\]\s+\.Lenses-zy6Jjg\s*\{[\s\S]*?fill:\s*#FFFFFF\s*!important/);
  assert.match(css, /@keyframes\s+cd-popover-in/);
  assert.match(js, /eventBody-W4_R3X:has\\\(/);
  assert.doesNotMatch(js, /\|cumberbatch\|/);
  assert.match(css, /grid-template-rows:\s*auto minmax\(44px,\s*auto\) 28px\s*!important/);
  assert.match(css, /\[data-composer-navigation-target="add-context"\][\s\S]*?left:\s*8px\s*!important[\s\S]*?bottom:\s*36px\s*!important/);
  assert.match(css, /\[data-cd-comp-leading="1"\][\s\S]*?margin:\s*0 3px 0 0\s*!important/);
  assert.match(css, /\[data-placeholder\]::before\s*\{[\s\S]*?padding-left:\s*0\s*!important/);
  assert.match(css, /p\[data-cd-has-cb="1"\]::before/);
  assert.match(css, /button\.ClearableSelectorTriggerClearButton-ptXjVD/);
  assert.match(js, /data-cd-has-cb/);
  assert.match(js, /Array\.isArray\(roEntries\)\s*&&\s*w\s*>\s*0\s*&&\s*w\s*!==\s*prevW\s*&&\s*typeof\s*_bus\.composerKick\s*===\s*"function"/);
  for (const modFile of [
    "05-perf-engines.js",
    "10-shell-and-sidebar.js",
    "20-composer-and-paste.js",
    "30-messages-and-motion.js",
    "50-new-divider.js",
    "60-usage-rail.js"
  ]) {
    const modSrc = fs.readFileSync(path.join(root, "src", "js", modFile), "utf8");
    const cleanIdx = modSrc.lastIndexOf("onClean(");
    const tryIdx = modSrc.lastIndexOf("try {");
    assert.ok(cleanIdx > 0 && tryIdx > cleanIdx, `${modFile} must register onClean before initial sync kick`);
  }
});

test("thread scroll footer and fades preserve unoccluded scrollbar lane with inset thumb breathing room", () => {
  assert.match(css, /\.footer-A8ZvKV\s*\{[^}]*background-color:\s*transparent\s*!important[^}]*background-image:\s*none\s*!important/);
  assert.match(css, /\[data-thread-scroll-footer\]\s*\{[^}]*background-color:\s*transparent\s*!important[^}]*background-size:\s*calc\(100% - 14px\)\s+100%\s*!important/);
  assert.match(css, /\[data-thread-scroll-footer\]::before\s*\{[^}]*inset-inline-start:\s*0\s*!important[^}]*inset-inline-end:\s*14px\s*!important/);
  assert.match(css, /\[data-app-shell-fade="true"\]\s*\{[^}]*inset-inline-end:\s*14px\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+\[data-app-action-timeline-scroll\]\s+\[data-thread-scroll-footer\],\s*html\[data-theme="light"\]\s+\.footer-A8ZvKV\s*>\s*\[data-thread-scroll-footer\]\s*\{[^}]*background-color:\s*transparent\s*!important[^}]*linear-gradient\(#FAF9F6,\s*#FAF9F6\)\s*!important/);
  assert.match(css, /\[data-app-action-timeline-scroll\]::-webkit-scrollbar,\s*\.thread-scroll-container::-webkit-scrollbar,\s*\[data-app-action-review-scroll\]::-webkit-scrollbar\s*\{[^}]*width:\s*10px/);
  assert.match(css, /\[data-app-action-timeline-scroll\]::-webkit-scrollbar-thumb,\s*\.thread-scroll-container::-webkit-scrollbar-thumb,\s*\[data-app-action-review-scroll\]::-webkit-scrollbar-thumb\s*\{[^}]*border:\s*2px solid transparent;[^}]*background-clip:\s*content-box/);
  assert.match(css, /\[data-app-shell-frame\]\[data-app-shell-page-sidebar="true"\]\s+\[data-thread-scroll-footer\]\s+\[data-composer-placement="thread"\]/);
  assert.match(css, /aside\[data-app-shell-focus-area="right-panel"\]\s+\[data-thread-scroll-footer\]\s+\[data-composer-placement="thread"\]/);
  assert.match(css, /aside\[data-pip-obstacle="thread-summary-panel"\]\s+\[data-radix-scroll-area-viewport\]::-webkit-scrollbar[\s\S]*?display:\s*block\s*!important/);
  assert.match(css, /html\[data-theme="light"\][\s\S]*?--cd-sb-thumb:\s*rgba\(26,\s*25,\s*24,\s*0\.16\)/);
  assert.match(js, /syncShadowScrollbars/);
  assert.match(js, /diffs-container, file-tree-container/);
  assert.match(js, /adoptedStyleSheets/);
});

test("bench.mjs scrollbarLane live DOM audit passes clean LTR/RTL states and catches footer, fade, and overlay occlusions", () => {
  const benchSrc = fs.readFileSync(path.join(root, "tools", "perf", "bench.mjs"), "utf8");
  assert.match(benchSrc, /SCROLLBAR_AUDIT_EXPR/);
  assert.match(benchSrc, /scrollbarLane/);
  assert.match(benchSrc, /collectBenchWarnings/);

  const makeEl = ({ tag = "DIV", cls = "", attrs = {}, rect, style = {}, pseudos = {}, offsetWidth, clientWidth }) => {
    const el = {
      tagName: tag,
      className: cls,
      attrs,
      isConnected: true,
      parentElement: null,
      children: [],
      offsetWidth: offsetWidth ?? rect.width,
      clientWidth: clientWidth ?? rect.width,
      _style: style,
      _pseudos: pseudos,
      _order: 0,
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      getBoundingClientRect: () => ({
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.x + rect.width,
        bottom: rect.y + rect.height
      }),
      contains(target) {
        if (target === this) return true;
        return this.children.some((c) => c.contains(target));
      },
      compareDocumentPosition(other) {
        return other._order > this._order ? 4 : 2;
      },
      matches(sel) {
        return sel.split(",").some((part) => {
          const s = part.trim();
          if (s === "*") return true;
          if (s.startsWith(".")) return this.className.split(/\s+/).includes(s.slice(1));
          const am = s.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
          if (am) {
            if (!this.hasAttribute(am[1])) return false;
            return am[2] === undefined || this.getAttribute(am[1]) === am[2];
          }
          return false;
        });
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const c of node.children) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      }
    };
    return el;
  };

  const attach = (parent, child) => {
    child.parentElement = parent;
    parent.children.push(child);
    return child;
  };

  const runAuditScenario = ({
    dir = "ltr",
    hasTimeline = true,
    footerStyle = {},
    footerBeforeStyle = {},
    footerWrapStyle = {},
    composerRect = null,
    topFadeRect = null,
    extraChild = null
  } = {}) => {
    const docEl = makeEl({ tag: "HTML", rect: { x: 0, y: 0, width: 1920, height: 1032 }, style: { direction: dir } });
    const body = attach(docEl, makeEl({ tag: "BODY", rect: { x: 0, y: 0, width: 1920, height: 1032 }, style: {} }));
    const activePage = attach(
      body,
      makeEl({ attrs: { "data-app-shell-active-page": "true" }, rect: { x: 261, y: 43, width: 1359, height: 989 } })
    );
    const group = attach(activePage, makeEl({ cls: "group/thread-scroll-layout", rect: { x: 261, y: 43, width: 1359, height: 989 } }));

    if (hasTimeline) {
      const backing = attach(
        group,
        makeEl({
          attrs: { "data-app-shell-surface-backing": "true" },
          rect: { x: 261, y: 43, width: 1359, height: 989 },
          style: { position: "absolute", backgroundColor: "rgb(25, 25, 25)", backgroundImage: "none", opacity: "1", zIndex: "0" }
        })
      );
      void backing;
      const sc = attach(
        group,
        makeEl({
          cls: "thread-scroll-container",
          attrs: { "data-app-action-timeline-scroll": "true" },
          rect: { x: 261, y: 43, width: 1359, height: 989 },
          offsetWidth: 1359,
          clientWidth: 1339,
          style: { direction: dir, scrollbarGutter: "stable both-edges", position: "static" }
        })
      );
      const wrap = attach(
        sc,
        makeEl({
          cls: "footer-A8ZvKV",
          rect: { x: 261, y: 940, width: 1359, height: 92 },
          style: {
            position: "absolute",
            backgroundColor: "rgba(0, 0, 0, 0)",
            backgroundImage: "none",
            opacity: "1",
            zIndex: "20",
            ...footerWrapStyle
          }
        })
      );
      const footerEl = attach(
        wrap,
        makeEl({
          attrs: { "data-thread-scroll-footer": "true" },
          rect: { x: 261, y: 940, width: 1359, height: 92 },
          style: {
            position: "relative",
            backgroundColor: "rgba(0, 0, 0, 0)",
            backgroundImage: "linear-gradient(rgb(25, 25, 25), rgb(25, 25, 25))",
            backgroundRepeat: "no-repeat",
            backgroundPosition: dir === "rtl" ? "100% 0px" : "0px 0px",
            backgroundSize: "calc(100% - 14px) 100%",
            opacity: "1",
            ...footerStyle
          },
          pseudos: {
            "::before": {
              content: '""',
              display: "block",
              position: "absolute",
              left: dir === "rtl" ? "14px" : "0px",
              right: dir === "rtl" ? "0px" : "14px",
              width: "1345px",
              height: "22px",
              opacity: "1",
              backgroundColor: "rgba(0, 0, 0, 0)",
              backgroundImage: "linear-gradient(rgba(25, 25, 25, 0), rgb(25, 25, 25))",
              ...footerBeforeStyle
            },
            "::after": {
              content: '""',
              display: "block",
              position: "static",
              height: "16px",
              opacity: "1",
              backgroundColor: "rgba(0, 0, 0, 0)",
              backgroundImage: "none"
            }
          }
        })
      );
      attach(
        footerEl,
        makeEl({
          attrs: { "data-composer-layout": "true" },
          rect: composerRect || { x: dir === "rtl" ? 560 : 550, y: 950, width: 765, height: 44 },
          style: {
            position: "relative",
            backgroundColor: "rgb(48, 48, 48)",
            opacity: "1"
          }
        })
      );
      if (extraChild) attach(sc, extraChild);
      attach(
        group,
        makeEl({
          attrs: { "data-app-shell-fade": "true" },
          rect: topFadeRect || { x: dir === "rtl" ? 275 : 261, y: 43, width: 1345, height: 22 },
          style: {
            position: "absolute",
            backgroundColor: "rgba(0, 0, 0, 0)",
            backgroundImage: "linear-gradient(rgb(25, 25, 25), rgba(25, 25, 25, 0))",
            opacity: "1",
            zIndex: "10"
          }
        })
      );
    }

    let order = 0;
    const assignOrder = (n) => {
      n._order = ++order;
      for (const c of n.children) assignOrder(c);
    };
    assignOrder(docEl);

    const sandbox = {
      document: {
        documentElement: docEl,
        body,
        querySelectorAll: (sel) => docEl.querySelectorAll(sel)
      },
      getComputedStyle: (el, pseudo) => {
        if (pseudo) return (el._pseudos && el._pseudos[pseudo]) || { content: "none" };
        return {
          display: "block",
          visibility: "visible",
          opacity: "1",
          position: "static",
          zIndex: "auto",
          backgroundColor: "rgba(0, 0, 0, 0)",
          backgroundImage: "none",
          backgroundRepeat: "repeat",
          backgroundSize: "auto",
          backgroundPosition: "0px 0px",
          ...el._style
        };
      }
    };
    return vm.runInNewContext(SCROLLBAR_AUDIT_EXPR, sandbox);
  };

  const baseOk = {
    insertionMs: { body: 0.2, timeline: 1.5 },
    audit: { hasSelfClean: true, activeBlurs: 0, cdInlineVarsOnBody: 0, cdInlineVarsOnRoot: 0, focusRulesParked: 20, spriteSheetsLoaded: 0 },
    idle: { largestRecalcElements: 100 }
  };

  const cleanLtr = runAuditScenario({ dir: "ltr" });
  assert.equal(cleanLtr.present, true);
  assert.equal(cleanLtr.trackWidth, 10);
  assert.equal(cleanLtr.issues.length, 0);
  assert.equal(cleanLtr.footer.effectiveClearance, 14);
  assert.equal(cleanLtr.footerBefore.clearance, 14);
  assert.equal(cleanLtr.topFade.effectiveClearance, 14);
  assert.deepEqual(collectBenchWarnings({ ...baseOk, scrollbarLane: cleanLtr }), []);

  const cleanRtl = runAuditScenario({ dir: "rtl" });
  assert.equal(cleanRtl.present, true);
  assert.equal(cleanRtl.issues.length, 0);
  assert.deepEqual(collectBenchWarnings({ ...baseOk, scrollbarLane: cleanRtl }), []);

  const v620Regression = runAuditScenario({
    footerStyle: { backgroundColor: "rgb(25, 25, 25)", backgroundImage: "none", backgroundSize: "auto" },
    footerBeforeStyle: { right: "0px", width: "1359px" }
  });
  assert.equal(v620Regression.issues.length, 2);
  assert.match(v620Regression.issues[0], /\[data-thread-scroll-footer\].*solid backgroundColor/);
  assert.match(v620Regression.issues[1], /\[data-thread-scroll-footer\]::before.*intrudes/);
  assert.equal(collectBenchWarnings({ ...baseOk, scrollbarLane: v620Regression }).length, 2);

  const topFadeRegression = runAuditScenario({
    topFadeRect: { x: 261, y: 43, width: 1359, height: 22 }
  });
  assert.equal(topFadeRegression.issues.length, 1);
  assert.match(topFadeRegression.issues[0], /\[data-app-shell-fade="true"\]/);

  const rtlAnchorRegression = runAuditScenario({
    dir: "rtl",
    footerStyle: { backgroundPosition: "0px 0px" }
  });
  assert.equal(rtlAnchorRegression.issues.length, 1);
  assert.match(rtlAnchorRegression.issues[0], /\[data-thread-scroll-footer\].*backgroundImage intrudes/);

  const unknownOverlay = runAuditScenario({
    extraChild: makeEl({
      cls: "futureBottomCurtain",
      rect: { x: 261, y: 950, width: 1359, height: 82 },
      style: { position: "absolute", backgroundColor: "rgb(25, 25, 25)", opacity: "1", zIndex: "15" }
    })
  });
  assert.equal(unknownOverlay.issues.length, 1);
  assert.match(unknownOverlay.issues[0], /futureBottomCurtain/);

  const composerEncroach = runAuditScenario({
    composerRect: { x: 265, y: 900, width: 1353, height: 96 }
  });
  assert.equal(composerEncroach.issues.length, 1);
  assert.match(composerEncroach.issues[0], /composer\(/);

  const homeSkip = runAuditScenario({ hasTimeline: false });
  assert.equal(homeSkip.present, false);
  assert.equal(homeSkip.issues.length, 0);
  assert.deepEqual(collectBenchWarnings({ ...baseOk, scrollbarLane: homeSkip }), []);
});

test("Transparent popup overlays (Browser comment / compact-window / root-BW47Jz) and annotation surfaces are never blanked or clobbered", () => {
  const daemonSrc = fs.readFileSync(path.join(root, "scripts", "daemon.mjs"), "utf8");
  assert.equal(
    /(?:^|\n)\s*html\s*,\s*\n\s*body\s*(?:,\s*\[data-app-shell-frame\])?\s*\{[^}]*background-color\s*:[^;}]*!important/i.test(css),
    false,
    "Bare html/body must never force opaque background-color !important (blanks cloned-style transparent popups like Browser comment)"
  );
  assert.match(css, /html:not\(\.compact-window\),\s*\nhtml:not\(\.compact-window\)\s*>\s*body:not\(\.root-BW47Jz\)\s*\{[^}]*background-color:\s*var\(--cd-surface-0\);/);
  assert.match(css, /html\.compact-window,\s*\nhtml\.compact-window\s*>\s*body,\s*\nhtml\.compact-window\s+#browser-sidebar-comment-popup-root,\s*\nbody\.root-BW47Jz\s*\{[^}]*background-color:\s*transparent\s*!important/);
  assert.match(css, /\[data-app-shell-frame\]\s*\{[^}]*background-color:\s*var\(--cd-surface-0\)\s*!important/);
  assert.match(css, /#browser-sidebar-comment-popup-root\s+\.surface-AyYLmv\s*\{[^}]*box-shadow:/);
  assert.match(css, /html\[data-theme="light"\]\s+#browser-sidebar-comment-popup-root\s+\.surface-AyYLmv\s*\{[^}]*background-color:\s*#FFFFFF\s*!important/);
  assert.equal(/webview\.opacity-0/.test(css), false, "Loading webview.opacity-0 must not be forced content-visibility: hidden");
  assert.match(css, /webview\[inert\]\[aria-hidden="true"\]/);
  assert.match(css, /\[class\*="annotationTheme-"\]\s+button:not\(:where\(\[data-viewer-toolbar-drag-handle\],\s*\[data-action="send"\]/);
  assert.equal(
    /html\[data-theme="light"\]\s+\[class\*="annotationTheme-"\]\s+button:hover\s+svg\s*\{[^}]*background-color:/i.test(css),
    false,
    "Light hover on annotationTheme svg must never paint a box background onto the svg"
  );
  for (const token of ["markerContainer-", "adjustmentImage-", "popcorn-", "toolbarContents-ul3XSD", "PagePanels-WnO_fz", "PageContent-kBHDbu", "PageDocument-xcjcX8"]) {
    assert.equal(js.includes(token), false, `05-perf-engines.js must not park active annotation/editor selector "${token}"`);
  }
  assert.match(daemonSrc, /Target\.detachFromTarget/);
});

test("Popovers avoid double-layer nested cards and match Antigravity selector/runtime performance standards", () => {
  assert.match(
    css,
    /\[data-radix-popper-content-wrapper\]\s*>\s*div:not\(:where\([^)]*\[data-cd-summary-pop="1"\][^)]*\[data-cd-nav-preview-pop="1"\][^)]*\)\)/
  );
  assert.match(
    css,
    /\[role="dialog"\]:not\(:where\([^)]*\[data-slot="popover-content"\][^)]*\[data-cd-summary-pop="1"\][^)]*\)\)/
  );
  assert.match(
    css,
    /html\[data-theme="light"\]\s+\[role="dialog"\]:not\(:where\([^)]*\[data-slot="popover-content"\][^)]*\[data-cd-summary-pop="1"\][^)]*\)\)/
  );
  assert.match(css, /\[data-pip-obstacle="thread-summary-panel-popover"\]\s*>\s*\[data-summary-panel-variant="summary"\][\s\S]*?border-radius:\s*12px\s*!important/);
  assert.equal(/\[class\*="antialiased"\]/.test(css), false, "Must use O(1) .antialiased class hash instead of full-DOM [class*=antialiased] scan");
  assert.equal(/\[class\*="animate-spin"\]/.test(css), false, "Must use O(1) .animate-spin class hash instead of full-DOM [class*=animate-spin] scan");
  assert.match(css, /\.ModelPickerTriggerEffortText-A0zjPh[\s\S]*?filter:\s*none\s*!important/);
  assert.match(js, /clipWindow-kCjn4E\|clipContent-MB0qeA\|heading-z8hCWE\|StickyClipWindow-xQzHFl\|StickyClipContent-uKy9dh/);
  assert.match(js, /presetRulesParked/);
  assert.match(js, /syncPresetRecords/);
  assert.match(js, /const zoneCache = new WeakMap\(\)/);
  assert.match(js, /const onPointerScroll = \(ev\) => \{\s*if \(ev\.target !== vp\) return;/);
});

test("Usage-limit and catalog status banners stay single-layer with full-width nowrap action buttons in dark and light themes", () => {
  assert.equal(
    /aside\[role="status"\]\s+button:last-child/.test(css),
    false,
    "Status banners must never crush positional button:last-child to fixed 24px icon width"
  );
  assert.match(css, /aside\[role="status"\]\.catalog-Qac5fp[\s\S]*?background-color:\s*#202020\s*!important[\s\S]*?border-radius:\s*14px\s*!important/);
  assert.match(css, /aside\[role="status"\]\.catalog-Qac5fp\s*>\s*div[\s\S]*?background-color:\s*transparent\s*!important[\s\S]*?border:\s*0\s*!important[\s\S]*?padding:\s*0\s*!important/);
  assert.match(css, /aside\[role="status"\]\.catalog-Qac5fp\s+button:not\(\[aria-label\*="Dismiss"\s+i\]\)[\s\S]*?width:\s*auto\s*!important[\s\S]*?white-space:\s*nowrap\s*!important/);
  assert.match(css, /aside\[role="status"\]\.catalog-Qac5fp\s+button\.border-transparent[\s\S]*?background-color:\s*#EFEFEF\s*!important[\s\S]*?color:\s*#191919\s*!important/);
  assert.match(css, /html\[data-theme="light"\][\s\S]*?aside\[role="status"\]\.catalog-Qac5fp[\s\S]*?background-color:\s*#F4F3EE\s*!important/);
  assert.match(css, /html\[data-theme="light"\]\s+aside\[role="status"\]\.catalog-Qac5fp\s+button\.border-transparent[\s\S]*?background-color:\s*#191919\s*!important[\s\S]*?color:\s*#FAF9F6\s*!important/);
});
