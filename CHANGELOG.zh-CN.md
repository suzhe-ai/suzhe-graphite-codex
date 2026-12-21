# 更新日志

本文件记录 `suzhe-graphite-codex` 的全部重要版本变更。

## [6.2.5] - 2026-12-21

### 修复额度耗尽与目录提示条三层套娃及 `Upgrade` 按钮竖排溢出
- **彻底移除位置型 `button:last-child` 窄宽规则并重做单层额度提示条（`src/css/30-composer-and-home.css`、`src/css/60-light-theme.css`）**：
  - 删除 `aside[role="status"] button:last-child:not(.underline)` 的 `24×24px` 位置锁死规则（并复扫全库 `src/css/` 清零同类选择器），将 `24×24px` 方形尺寸严格限定为显式关闭按钮（`aria-label` 含 `Dismiss` / `Close` / `关闭`），彻底解决 Codex `26.1215` 额度耗尽提示条 `aside[role="status"].catalog-Qac5fp` 中 `✦ Upgrade` 按钮被压窄至 `34px`、文字逐字竖排 `126px` 溢出的严重缺陷。
  - 将输入框上方的卡片式提示条（`catalog-Qac5fp`、`bg-surface-elevated`、`banner-cPVvz7`、`surface-NbxhOL`）统一重做为单层 `14px` 圆角卡片（深色石墨 `#202020` / 暖纸浅色 `#F4F3EE`），清零内层包装与文案列的多余灰底和嵌套边框，消除三层套娃并保留原生 `@container` 窄屏响应式折行。
  - 全部提示条操作按钮统一校准为 `width: auto`、`30px` 高、`8px` 圆角、`white-space: nowrap` 单行不折行，明确区分次按钮（`New chat`）与纯中性单色主按钮（`✦ Upgrade`：深色 `#EFEFEF`/`#191919`、浅色 `#191919`/`#FAF9F6`），同时将旧版单行状态条规则严格隔离至 `:not(.catalog-Qac5fp):not(.bg-surface-elevated):not(.banner-cPVvz7):not(.surface-NbxhOL)`。
- **自动化防回归门禁（`tests/theme-invariants.test.mjs`）**：
  - 自动化 `node:test` 套件扩充至 **54 项全绿**，新增不变量断言永久禁止 `aside[role="status"] button:last-child` 窄宽规则，并锁死深浅双色单层卡片与单行操作按钮样式。

## [6.2.4] - 2026-12-21

### 修复写批注时页面消失、消除浮层双层套娃卡并完成反重力级 UI 性能优化
- **彻底修复浏览器写批注时页面变白/变黑消失（`src/css/00-tokens-and-base.css`、`src/css/20-thread-and-typography.css`、`src/css/60-light-theme.css`、`scripts/daemon.mjs`）**：
  - 将不透明背景 `!important` 严格收敛至主壳 `[data-app-shell-frame]`，主窗 `html` / `body` 改用非 `!important` 的 `html:not(.compact-window)` / `body:not(.root-BW47Jz)`，并显式锁定 `html.compact-window`、`#browser-sidebar-comment-popup-root` 与 `body.root-BW47Jz` 为 `background-color: transparent !important`，根治 Codex 克隆主窗样式表到 `Browser comment` / `meetingControls` 等透明子窗后覆盖内联透明底导致整页被遮死的问题（深浅双色均实测 Alpha 全 `0` 完全透底）。
  - 精修网页悬浮批注框 `#browser-sidebar-comment-popup-root .surface-AyYLmv` 深（`#252525`）/ 浅（`#FFFFFF`）独立描边与双层悬浮投影、移除无效 `.mix-blend-multiply` 边框层；精准收口 `[class*="annotationTheme-"] button` 保护发送/确认主按钮、拖拽手柄与浅色图标悬停态；将 `webview.opacity-0` 收紧为 `webview[inert][aria-hidden="true"]` 防加载中 webview 被隐藏；`daemon.mjs` 对非 Codex 主界面自动挂载目标放行后立即 `Target.detachFromTarget`，不再常驻挂载调试会话到用户浏览的网页或批注弹窗。
- **消除 `Outputs / Sources` 等浮层双层套娃卡，全站统一单层 `12px` 卡片体系（`src/css/00-tokens-and-base.css`、`src/css/20-thread-and-typography.css`、`src/css/60-light-theme.css`）**：
  - 将通用 popper 规则原先 7 连 `:not(...)` 高权重炸弹 `(0, 8, 1)` 重写为零权重 `:not(:where(...))`，同时从 `[role="dialog"]` 模态框规则中排除 Radix 浮层（`[data-slot="popover-content"]`、`[data-radix-popover-content]`、`[data-cd-summary-pop="1"]`、`[data-cd-nav-preview-pop="1"]`），彻底消除深浅双色下外层 `#303030` 框套内层 `#252525` 卡片的错位双框现象。
  - 将浮动 `Summary` 面板（`Outputs / Sources`）与右轨悬停预览卡统一校准为单层 `12px` 圆角（深色 `#242424` / `#252525`、暖纸浅色 `#FFFFFF`）、`0px` 外壳边框与内边距、无缝分区标题底色。
- **对照反重力标准的 5 项 Blink 与运行时性能优化及 53/53 单测全绿（`src/js/05-perf-engines.js`、`src/js/10-shell-and-sidebar.js`、`src/js/30-messages-and-motion.js`、`src/js/70-observer-and-cleanup.js`、`src/css/*`、`tests/theme-invariants.test.mjs`）**：
  - **流式监听按区零扫描快路径**：`classifyZone()` 新增 `WeakMap` 节点缓存与根节点 O(1) 短路，并将区域分流提前到 `addedNodes` 子树扫描之前，AI 流式输出与打字期间彻底跳过冗余弹窗与 Diff 子树 `querySelector()`，消除输入区临时数组分配。
  - **零残留滚动时间轴、可逆死预设停放与模糊滤镜清理**：补拦侧栏与工具栏剩余 3 条滚动驱动 `animation-timeline`（`clipWindow-kCjn4E` / `heading-z8hCWE` / `StickyClipWindow-xQzHFl`，实机降至 `0`）；新增可逆 `presetRulesParked` 引擎自动挂起 `82` 条未使用主题预设（切预设即时恢复）；恢复被误挂起的批注图钉、图片调色、幻灯片与 Page 文档编辑规则，同步挂起裸 `div`/`span` 键结账 `:has()` 并清除 4 组 `filter: blur()` 过渡滤镜。
  - **点击零回流与 O(1) 选择器**：对话区 `onPointerScroll` 先判 `ev.target !== vp` 砍掉文本/按钮点击时的 `getBoundingClientRect()` 同步回流；侧栏按压追踪监听补齐 `passive: true`；清除全文档 `[class*="antialiased"]` 与 `[class*="animate-spin"]` 子串扫描；自动化 `node:test` 套件扩充至 **53 项全绿**（实机 `bench.mjs`：6 区插入 `0–1.1ms`、`activeBlurs: 0`、静息 `0ms` 重排、`scrollbarLane.issues: []`）。

## [6.2.3] - 2026-12-20

### 根治重启 Codex 退回默认皮肤：消除自动接管误熔断、轮询兜底接管与无窗守护保活
- **消除 `startFastAttachLoop` 重入误触发 5 分钟熔断（`scripts/daemon.mjs`）**：
  - 修复 `fs.watch` 触发 `startFastAttachLoop()` 后，`maybeAdoptBareCodex()` 并发调用直接早退返回 `undefined`、导致第 1 轮接管明明成功却立刻锁死 `circuitBreakerUntil` 5 分钟的竞态缺陷；现改为复用在途 Promise 并续期截止时间，且 CDP 成功连接瞬间立即清零 `circuitBreakerUntil` 与 `adoptTimestamps`。
- **`pollTick()` 零功耗轮询兜底接管与崩溃自愈（`scripts/daemon.mjs`）**：
  - 断连状态下的 `pollTick()` 新增 Windows 轻量 `hasCodexProcessWinFast()`（`tasklist.exe` 预筛，未运行 Codex 时零 PowerShell 唤醒开销）+ `maybeAdoptBareCodex("poll")` 兜底，并补齐 MSIX `Default/Network` 与 `sentry` 监听目录，即使 `fs.watch` 漏事件也可在 `~3s` 内自动接管裸启的 `ChatGPT.exe`。
  - 传入 `CDX_DAEMON_START_EPOCH` 防止守护进程在线期间新启动的 Codex 被误判 `too-old`，进程退出等待扩至 `4s` 防 `SingletonLock` 抢锁，并补齐 `uncaughtException` / `unhandledRejection` 与 `schedulePoll()` 异常自愈守卫。
- **Windows 常驻无窗 `daemon-silent.vbs` 与 51/51 单测全绿（`scripts/install.mjs`、`scripts/launch-codex.mjs`、`scripts/uninstall.mjs`、`tests/lifecycle-and-cdp.test.mjs`）**：
  - `install.mjs` 始终在 `~/.codex/suzhe-graphite/` 下生成 UTF-16LE BOM `daemon-silent.vbs` 并经 `wscript.exe` 无窗启动（即便传入 `--no-autostart` 也不再弹出可见 `node.exe` 黑框，且保留已有自启登记、`uninstall.mjs` 无损清理）；实机通过连续 3 轮纯原版重启自动接管压测（每轮 `3.1–3.5s`），自动化 `node:test` 套件扩充至 **51 项全绿**。

## [6.2.2] - 2026-12-19

### 修复分屏堆叠输入框压轨、统一 Diff / Shadow DOM / Summary 悬浮滚动条并上线 `bench.mjs` 滚动条零遮挡体检
- **修复右侧分屏态左栏（`< 620px`）堆叠输入框压住滚动条（`src/css/30-composer-and-home.css`）**：
  - 将 `[data-thread-scroll-footer] [data-composer-placement="thread"]` 的零负外边距规则同步覆盖至 `[data-app-shell-frame][data-app-shell-page-sidebar="true"]` 与 `aside[data-app-shell-focus-area="right-panel"]`，彻底消除分屏后 `-16px` 溢出切割左栏滑块的问题，深浅双色稳定保留 **`16px`** 右侧净空。
- **统一 `Diff`（`Changes`）、Shadow DOM 代码/文件树与 `Summary` 悬浮滚动条（`src/css/00-tokens-and-base.css`、`src/css/10-titlebar-and-sidebar.css`、`src/css/60-light-theme.css`、`src/js/10-shell-and-sidebar.js`、`src/js/70-observer-and-cleanup.js`）**：
  - `[data-app-action-review-scroll]` 由原生 `thin` 灰轨升级为 `10px` 轨道 + `2px` 透明边距悬浮胶囊，与右侧 `Changed files` 分隔线保持 `2px` 呼吸距。
  - 通过单实例共享 `CSSStyleSheet`（`adoptedStyleSheets` + `:root` `--cd-sb-thumb` / `--cd-sb-thumb-hover` 继承 + `onClean` 无损拆卸）接管 `<diffs-container>` 与 `<file-tree-container>` Shadow DOM，彻底消除 Diff 代码区 `15px` Windows 左右箭头滚动条，全区统一为 `10px` 悬浮胶囊并 `0ms` 跟随深浅切换。
  - 为固定 `Summary` 侧栏与浮动 `Summary` 弹窗恢复悬停浮现的 `10px` + `2px` 悬浮滚动条，不与其它 Radix ScrollArea 产生双轨冲突。
- **`tools/perf/bench.mjs` 上线实时 `scrollbarLane` 零遮挡门禁与 50/50 自动化单测（`tools/perf/bench.mjs`、`tests/theme-invariants.test.mjs`）**：
  - 新增 `SCROLLBAR_AUDIT_EXPR` 与 `collectBenchWarnings()`，每次实机压测自动审计底栏外层、`[data-thread-scroll-footer]` 裁切填充（兼容 LTR/RTL）、`::before`/`::after` 渐隐、分屏输入框净空、顶部渐隐与全部前景定位层；配套 8 组正反例行为测试，自动化 `node:test` 套件扩充至 **50 项全绿**。

## [6.2.1] - 2026-12-19

### 修复对话滚动条底端被底栏渐隐截断并优化悬浮呼吸边距（深浅双色）
- **彻底消除底栏与渐隐遮罩对右侧滚动条底端 `114px` 的覆盖截断（`src/css/30-composer-and-home.css`、`src/css/60-light-theme.css`、`src/css/20-thread-and-typography.css`）**：
  - 将 `.footer-A8ZvKV` 锁定透明，并把 `[data-thread-scroll-footer]` 的全宽纯色底替换为右侧让出 `14px` 轨道的裁切填充（`background-size: calc(100% - 14px) 100%`，兼容 `html[dir="rtl"]` `background-position: 100% 0`），同步覆盖深色石墨（`#191919`）与暖纸浅色（`#FAF9F6`）。
  - 将 `[data-thread-scroll-footer]::before`（底端 `22px` 渐隐）与 `[data-app-shell-fade="true"]`（顶端 `22px` 渐隐）统一改为逻辑属性 `inset-inline-start: 0; inset-inline-end: 14px`，在保持中段滚动文字平滑渐隐与输入框背后零透字的同时，确保滚动条滑块从顶到底端完整贯通、`0px` 遮挡。
- **右侧分栏悬浮呼吸距与自动化回归门禁（`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`、`tests/theme-invariants.test.mjs`）**：
  - 为 `[data-app-action-timeline-scroll]` 与 `.thread-scroll-container` 升级 `10px` 滚动轨道配合滑块 `border: 2px solid transparent; background-clip: content-box;`，在保持视觉 `6px` 细圆角胶囊与 `10px` 顺手热区的同时，与右侧 `Summary` 分隔线及窗口底边各留出 `2px` 呼吸距；自动化 `node:test` 套件同步扩充至 **49 项全绿**。

## [6.2.0] - 2026-12-19

### 全面适配 OpenAI Codex `26.1215` / `26.1216` 并 1:1 对齐反重力 `suzhe-graphite v1.7.15` 旗舰工艺
- **全面适配 Codex `26.1215.2850.0` / `26.1216` 哈希漂移与新组件（`src/css/00-tokens-and-base.css`、`src/css/10-titlebar-and-sidebar.css`、`src/css/20-thread-and-typography.css`、`src/css/30-composer-and-home.css`、`src/css/40-motion-and-indicators.css`、`src/css/60-light-theme.css`、`src/js/10-shell-and-sidebar.js`、`src/js/20-composer-and-paste.js`、`src/js/30-messages-and-motion.js`）**：
  - 完整覆盖 UI-kit 漂移哈希（`Tooltip-QFtnx6`、`Shortcut-BYz79x`、`ShortcutLayout-poLLOP`、`Modal-QZnsyI`、`DialogViewport-uAqtMa`、`ModalBackdrop-yB1i8f`、`Popover-a2WDil`、`Popover-Tdjgqb`、`SegmentedControl-VTtRGq/QIjL7q/tN_FXc`、`SegmentedControlThumb-b5xaTC`、`SegmentedControlOption-lJJDm6`、`Track-bMH4NQ`、`Range-Vt7erK/XCchHy`、`Fill-nKJTzJ`、`Thumb-wDaaG7/kUxu5T`）与 4 组新 `LoadingIndicator-xL4_Ck/POR5MP/ptsUWg/X5dJcw`，深浅双色同时向下兼容 `26.1212` 旧哈希。
  - 适配重构后的模型选择器推理档位视口（`.ModelPickerTriggerModelText-W2hMlT`、`.ModelPickerTriggerEffortViewport-Dfg4Xz`、`.ModelPickerTriggerEffortLabel-xGzgW7`），清除原生 `--blur-xs` 负边距与右侧 `-webkit-mask-image` 渐隐截断，恢复 `ultra` / `persistent` 高亮与 `.StreamedComposer-cDeYiT` 统一对话入口检测。
  - 补齐多包 DIL 次级 Markdown 渲染哈希（`InlineCode-uSVqUw/xh6fIz`、`CodeBlock-BoDAcA/VzofHO/rQXLhG/UEg77m`、`TableContainer-KGOxFd/e9UiW9`、`Table-DxKzo2/KPQvdL/_MHXJd/ZbSnXg`），同时精准保留列表序号 `.Marker-nELatq` 不被误判为右侧时间轴导航点。
  - 新增语音实时听写录制胶囊（`[data-dictation-recording-controls]`）、大图预览无模糊工具条（`[data-image-preview-toolbar]`）、PR / Diff 内联审查卡（`[data-codex-diff-view]` / `[data-diff-file-card]`）与 `/compact` 压缩回执条（`.cd-compact-receipt`）的深浅双色适配。
- **Blink 性能引擎全面对齐反重力 `suzhe-graphite`：零 ViewTransition 全窗快照、420+ 全局 `:has()` 与跨平台死规则停放（`src/js/05-perf-engines.js`、`src/js/30-messages-and-motion.js`、`src/js/70-observer-and-cleanup.js`、`src/css/00-tokens-and-base.css`）**：
  - 接管 React 19 `document.startViewTransition`（同步走零快照 `catch` 提交快车道并全局声明 `view-transition-name: none`），彻底消除展开折叠工具日志、切换会话与开合侧栏时 `140–172 ms` 的全窗口 GPU 截屏与 `getAnimations({ subtree: true })` 主线程冻结（卸载时无损还原）。
  - 修复嵌套 CSS 规则停放占位符（统一走 `getPlaceholder(rec.container)`），批量停放 Tailwind v4 无界状态 `:has()` / `.group-has-*` / `.peer-has-*`、跨平台死规则（Electron 下 `browser`/`extension` 与 Windows 下 `darwin` 共 300+ 条）及 ChatGPT Web 冗余 `:has()` 失效链，并对隐藏预热 `<webview>` 与后台历史滑动页（`[data-codex-history-swipe-page][inert]`）施加 `contain: strict` + `content-visibility: hidden` 硬件隔离，同时将消息区 DOM 巡检改为 `pendingTimelineRoots` 增量子树同步。
  - 彻底剥离 `.Popover-Tdjgqb[data-translucent]`、`.voicePickerOverlay-GwLhjh`、`.miniSurface-co74kh`、`.ProviderBadge-DOCgW0`、`.reply-chain-backdrop` 等 17 处新增 `backdrop-filter: blur()`，同时完整保留并换肤模型选择器原生液态融合透镜（`.Lenses-zy6Jjg` 弹簧滑动与双圆滴拉伸融合）、高速/星尘粒子（`.Particles-P4KylU` / `.FastTrackParticles-a2HMle` / `.TrackParticles-_dFYGl`）、流光丝绸着色器（`.Canvas-bwIFs3` + 陶土琥珀 `.Mask-tydFov` / `.shimmer-Y6AYLI`）与菜单 `130ms` 弹入过渡，锁死 `.TickRail-KLjYfZ` `100%` 宽度与圆角裁剪防低档位刻度点左溢，并放行 `.ProseMirror .placeholder:has([data-cumberbatch])` 消除输入框智能续写建议与 `Work with Codex` 占位符叠字，全态保持 **`activeBlurs = 0`**。
- **全面重构右侧 `Summary` 检视栏、浮动 `Summary` 弹窗与右侧分屏工作区（`Changes` / `Sources` / `Outputs`），修复顶栏碰撞与首页态残留（`src/js/00-bus.js`、`src/js/10-shell-and-sidebar.js`、`src/js/20-composer-and-paste.js`、`src/js/70-observer-and-cleanup.js`、`src/css/00-tokens-and-base.css`、`src/css/10-titlebar-and-sidebar.css`、`src/css/20-thread-and-typography.css`、`src/css/30-composer-and-home.css`、`src/css/60-light-theme.css`）**：
  - 将右侧固定 `Summary` 栏（`aside[data-pip-obstacle="thread-summary-panel"]` 与标题栏槽位）同左侧栏 1:1 对称对齐（深 `#1F1F1F` / 暖纸浅 `#F2F0EA`、`--page-font-scale: 1`），彻底清除旧版 `<section>` 圆角拼接断层、左侧三重竖线叠影与字号膨胀；`Outputs` / `Sources` 分组头（`12px` `500`）与条目行（`13px` `400`、`18×18` 缩略图内描边）严守 `20px` 纵向视觉轴线。
  - 独立适配分屏态浮动 `Summary` 弹窗（`[data-pip-obstacle="thread-summary-panel-popover"]` / `data-cd-summary-pop="1"`），消除外层空白残留框、黏性分组头深色横条与指针点击蓝色自动聚焦框；同步精修右侧分屏多标签栏（`[data-app-shell-tab-row="true"]` 激活/非激活态区分）、`Changes` 文件黏性头、`Sources` 全量面板及 `Outputs` 图片预览底部标注工具条（`[class*="annotationTheme-"]`）的深浅双色质感。
  - 通过 `ResizeObserver` 仅在标题栏局部同步 `--cd-summary-w`（不写 `html/body` 高频内联变量），在单行顶栏开启 `Summary` 时将主标题栏精准收束至分栏竖线左侧并折叠 `.dockInset-EWKMIE` 冗余占位，彻底解决 `[↑]` 分享钮双倍左移、`[≔]` / `[◫]` 叠压 `Summary` 标题及缩窄时与 Windows `- □ ×` 碰撞的问题。
  - 修复 `_bus.getActivePage()` 与 `pickVisible()` 优先定位当前可见 `[data-codex-history-swipe-page]` / `[data-app-shell-frame]`，消除后台 `inert` 首页缓存页导致会话输入框被误压成 `680px` 及设置中心左上角 `File Edit View Help` 菜单栏被 `0px` 容器半截裁切的缺陷；统一 `Renew` 顶栏按钮与窗口控制钮安全间距，补齐 `Dot` 动态页（暖纸浅色画布、顶部头像无白底渐隐帷幕、消息气泡与引用胶囊）、`+` 号菜单黏性分组头、全局搜索弹窗去缩放角标及快捷键搜索框的深浅双色精修。
  - **输入框全 6 态亚像素对齐、光标无裁切重构与分屏 `0ms` 响应**：将桌面会话胶囊升级为 `44px` 偶数高度，左侧 `+`、光标/文本、麦克风与右侧语音/发送主按钮纵向中心实现 `0.00px` 同轴锁死，底栏模型与权限按钮右缘与主按钮右缘 `0.00px` 严丝合缝；清除 `[data-placeholder]::before` `3px` 左偏移与 Blink 光标顶部抗锯齿削顶，将 `[data-composer-input-layout]` 收敛为唯一滚动视口（10 行长文底部稳定留白 `10px`、滚动条收纳在麦克风左侧），同时通过 `:has([data-cumberbatch])` + `p[data-cd-has-cb="1"]` 双重抑制消除 Tab 智能续写与占位符叠字；新建会话首页与 `< 620px` 分屏窄窗卡片采用内嵌 `1px` 描边绕过 `@layer components` `border: 0 !important`，移除项目标签清除钮圆圈套娃边框，使 `Do anything` / `Work with Codex` 光标与下方 `+` 图标字形左缘 `0.00px` 垂直同轴，并将主画布 `ResizeObserver` 直连 `_bus.composerKick()` 实现开合 `View changes` 分屏当帧 `0ms` 切换。
- **1:1 对齐 `suzhe-graphite v1.7.15` 视觉、触感与排版清洗（`src/css/*`、`src/js/20-composer-and-paste.js`、`src/js/30-messages-and-motion.js`）**：
  - **卡片 A（`.cd-step-plan-card`）原地 DOM 变形与勾选弹入**：摒弃 `innerHTML = ""` 整卡重绘，改为逐行原地状态变形；仅在步骤首次跃迁至 `completed` 时触发 `180ms` `cd-epitaxy-check-draw` 勾选动画，并为 `pending` 行补上 `:active` `scale(0.995)` 按压触感与多语种动态切换同步。
  - **结构化提问卡（`[data-composer-request-card]`）纯中性主按钮与 `0ms` 自定义输入互斥**：卡片底色升级为 `#242424`（深）/ `#FFFFFF`（浅）+ `200ms` 入场动效，主行动钮统一为纯中性高对比单色（深 `#EFEFEF/#191919`、浅 `#191919/#FAF9F6`、`8px` 圆角、`scale(0.965)` 触感），自动将 `(Recommended)` / `（推荐）` 前缀升级为 `.cd-ask-rec-pill` 微胶囊（五语自适应），且聚焦或键入自定义文本框时 `0ms` 熄灭预设项选中框与反转键帽（`data-cd-writein-active="1"`）。
  - **跨仓库视觉令牌与行内代码 `\$` 清洗**：统一文本选区高亮（深 `rgba(37, 125, 224, 0.35)` / 浅 `0.20`）、高辨识 Diff 增删色（深 `#32D74B` / `#FF4D6A`，浅 `#1E9E3C` / `#CD2054`）、`iframe` 原生 `color-scheme` 锁定、`code/pre/kbd/samp` 字重轴隔离、发送按钮 `150ms` `cd-send-btn-pulse` 脉冲，以及回复正文行内代码框内误转义金额（如 `` `\$100` `` → `` `$100` ``，跳过 `awk`/正则/代码块且卸载无损还原）。
- **代理环境变量继承、热重载生命周期加固、可选双语 `AGENTS.md` 工程规则与 48 项全绿单测（`scripts/launch-codex.mjs`、`scripts/daemon.mjs`、`scripts/install.mjs`、`scripts/uninstall.mjs`、`scripts/update.mjs`、`src/js/*`、`prompts/AGENTS*.md`、`.github/workflows/ci.yml`）**：
  - 启动器与 `autoAdopt` 守护进程自动从进程环境、`config.json` `proxyArgs` 或 Windows WinInet 系统代理合成校验后的 `HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY` / `NO_PROXY`（强制包含 `127.0.0.1,localhost,::1` 回环豁免），根治代理环境下语音听写与 MCP 子进程断网问题；新增 `launch-codex.mjs --dry-run` 与 `--force-restart`。
  - 新增可选双语 Codex 全局工程协作规则（`prompts/AGENTS.md` 与 `prompts/AGENTS.en.md`），通过 `--with-prompt` / `--prompt-lang <zh|en>` / `--skip-prompt` 按需安装（默认绝不触碰用户原有 `~/.codex/AGENTS.md`；开启时先字节级备份并在卸载时精确还原）。
  - GitHub Actions macOS CI 切换至免排队 `macos-15-intel`，全部运行时模块统一前置注册 `onClean` 清理钩子与 `_bus.gen` 代数守卫、剥离侧栏 `[data-loading-indicator] > *` 双层转圈并在窗口失焦/最小化时暂停装饰动画，自动化 `node:test` 套件由 37 项扩充至 **48 项全绿**。

## [6.1.13] - 2026-12-16

### 修复多行胶囊输入框右上角展开按钮与发送按钮碰撞（深浅双色同轴对齐）
- **彻底消除 2 行输入时展开按钮与发送按钮 `-8px` 重叠（`src/css/30-composer-and-home.css`、`src/css/60-light-theme.css`、`tests/theme-invariants.test.mjs`）**：
  - 仅针对 `[data-composer-body][data-cd-comp-mode="pill"][data-composer-expandable]` 多行态将文本行轨道最小高度提升至 `76px`、上下内边距调整为 `12px`、底部动作栏边距统一为 `8px`，把 2 行态 `-8px` 碰撞修复为清爽的 **`+8px`** 垂直间距（3 行态 `+28px`，单行态继续保持紧凑 `43px` 与 `0px` 居中不变）。
  - 将 `[data-composer-expand-toggle]` 由 `32×32` 精修为 `24×24`（`7px` 圆角、`14px` 图标、`margin: 8px 11px 0 0`），与下方 `28×28` 发送按钮实现 **`0px` 横向同轴对齐**，补齐暖纸浅色悬停态并实测全屏展开/收起无缝切换。

## [6.1.12] - 2026-12-15

### 全面适配 OpenAI Codex `26.1212.5370.0`（单行聊天框齐平、升级按钮修复、模型标签改版与新哈希补全）
- **单行胶囊聊天框回落 `43px` 并消除 `6px` 错位（`src/css/30-composer-and-home.css`）**：
  - 针对新版 `.SingleLine-uamiAe` 引入的 `--composer-editor-single-line-height`（默认 `36px`）与 `.ProseMirror` 新增 `6px 0` 内边距，在单行胶囊模式下覆写为 `24px` 并清零内边距，修复聊天框被撑高至 `54px` 以及右侧语音/发送按钮偏低 `6px` 的问题（深浅双色实测 `+` / 输入文本 / 右侧按钮中心偏差均为 **`0px`**；首页大框保持原 `96px` 不受影响）。
- **适配新版模型底栏标签 DOM 结构（`src/css/30-composer-and-home.css`、`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`）**：
  - 适配 Codex `26.1212.5370.0` 重构后的 `.ModelPickerTriggerModelGroup-uBOG5R` 与 `[data-model-selection-label]` 结构，恢复模型名（如 `6.3 Astra`）`500` 中等字重、思考档位 `400` 次级灰阶、`ultra / persistent` 档位高亮与禁用态对比度（深浅双色全覆盖）。
- **彻底修复左下角升级按钮圆环溢出与侧栏转圈定位（`src/css/40-motion-and-indicators.css`、`src/css/10-titlebar-and-sidebar.css`、`src/css/60-light-theme.css`）**：
  - 移除覆盖 `left/top: -6px` 的 `inset: auto !important` 缺陷，将自定义侧栏转圈严格收窄至会话/项目行（不再误伤侧栏底栏 `[data-cd-sb-footer="1"]` 升级进度按钮），并为底栏 `24×24` 暖陶升级圆标（待更新箭头与安装中纯白转圈，`0px` 居中偏差）及 `Installing update` 弹窗进度条补齐深浅双色专配。
- **补齐新版迁移的 CSS Module 哈希与回归测试（`src/css/20-thread-and-typography.css`、`src/js/05-perf-engines.js`、`src/js/10-shell-and-sidebar.js`、`src/js/30-messages-and-motion.js`、`tests/theme-invariants.test.mjs`）**：
  - 补全右侧消息导航点 `.Marker-Ej0eAx`（含 `:has()` 性能停用正则）及新 `LoadingIndicator-IjpGh_` / `x_IkIz` / `eLPyAx` 哈希；新版实机 `bench.mjs` **PASS**（6 区插入 `0–2.2 ms`、`0` 精灵、`0` blur、空载 `0.1 ms`），自动化单测扩至 **`37/37` 项全绿**。

## [6.1.11] - 2026-12-15

### 暖纸浅色 25 组底层根令牌全校准与实心主按钮前景色修复
- **彻底清零暖纸浅色模式 25 组深色派生根令牌泄漏（`src/css/60-light-theme.css`、`tests/theme-invariants.test.mjs`）**：
  - 在 `html[data-theme="light"]` 中完整覆写 `--codex-base-surface`（`#FAF9F6`）、`--codex-base-ink`（`#1A1918`）、`--app-color-icon-primary/secondary/tertiary`、`--color-codex-icon` / `--color-codex-icon-active`、`--app-color-text-foreground-tertiary`、`--app-color-foreground-application-menu`、`--app-color-text-button-secondary`、`--color-text-mode-toggle-inactive` 以及全部主/次/三级按钮背景令牌，彻底消除顶栏标题文件夹图标（`.CompactSource-d7ZD01 svg`）发白近隐形问题（校准为 `#524F49`），全站浅色 `#ECECEC` 令牌泄漏归零。
  - 同步覆写 `--app-color-text-button-primary` / `--color-text-primary-solid`（`#FAF9F6`）与 `--color-background-primary-solid` 常规/悬停/按下态（`#191919` / `#2E2C29` / `#141413`），彻底修复 `Tasks` 等页面实心主按钮（`+ Add`）在浅色模式下黑底黑字不可读的缺陷。
- **浮层、菜单与 `More` 五页全量收口验收**：实机核验全局搜索（`Ctrl+K`）、`Profile` / `More` / 顶部 `File` / `Edit` / `View` / `Help` / 模式切换 / `Usage` 弹窗以及 `Images` / `Sites` / `Tasks` / `Maps` / `Agents` 共 28 个深浅态（全态 **`activeBlurs = 0`**），回归单测扩至 **`36/36` 项全绿**。

## [6.1.10] - 2026-12-15

### Settings 7 类专用控件精准隔离与深浅校准、0ms 无残影切色及 CI 升级至 Node 24 零警告
- **结构化修复 Settings 面板 7 类被宽泛按钮规则误伤的控件（`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`、`tests/theme-invariants.test.mjs`）**：
  - **`Appearance` 取色圆点恢复**：将颜色选择器透明点击层（`button[class*="-inset-px"]`）从 `button[aria-haspopup]` 实底样式排除，完整恢复 `#C6613F` / `#191919` / `#ECECEC` 取色圆点；将 `Advanced >` 与 `Reset to default` 归位为无边框幽灵钮。
  - **`Personalization` 内联链接归位**：把 `button.text-accent.border-0` 与 `button.rounded-none.border-0` 纳入内联链接样式，`custom instructions` 与 `saved memories` 还原为赤陶色下划线文字链，不再被套成 `30px` 边框按钮。
  - **`Mini & Pets` 宠物大卡与悬浮胶囊栏**：排除 `button.min-h-56.flex-col` 卡片的 `white-space: nowrap` 与工具栏边框覆写（根治 `Dewey` / `Hoots` / `Rocky` 说明溢框并统一选中态 `#C6613F` 细描边）；排除 `[data-quick-chat-control]` / `[data-avatar-overlay-foreground]` 并校准浅色 `.Material-oi9n4Q` 图标色，消除悬浮操作栏里的黑方块。
  - **`Data controls` 整行导航与危险按钮**：将 `Marketing privacy >`（`button.flex-1.text-start`）还原为与 `Archived chats >` 一致的透明整行入口；为 `Reset`、`Delete all`、`Delete`（`.bg-danger-soft-alpha`）补齐深浅双色柔和危险红态。
  - **`Keyboard shortcuts` 幽灵图标与 `0ms` 深浅切色**：将 `aspect-square.border-transparent` / `button-icon.border-transparent` 图标按钮还原为无边框幽灵钮，并取消设置按钮 `50ms` 背景过渡，根治深浅切换时的暗色残影拖影。
  - **巡检与单测覆盖**：实机复验 `Dot`、`Space`、`Plugins`（含 `Skills`）及 `Settings` 9 个子页共 22 个深浅状态（全态 **`activeBlurs = 0`**），回归单测扩至 **`35/35` 项全绿**。
- **升级 GitHub Actions CI 消除 Node 20 弃用警告（`.github/workflows/ci.yml`）**：将 `actions/checkout` 与 `actions/setup-node` 从 `@v4` 升级至原生 Node 24 版 `@v7`，三端 CI 零警告运行。

## [6.1.9] - 2026-12-15

### 右侧分栏四大视图深浅全适配（零模糊）、浅色次级表面校准与 `bench.mjs` 升级
- **系统性校准暖纸浅色 `bg-secondary-*` 次级表面令牌（`src/css/60-light-theme.css`）**：
  - 在 `html[data-theme="light"]` 中统一覆写 `--color-background-secondary-soft`（`rgba(26, 25, 24, 0.048)`）、`soft-hover`（`0.085`）、`soft-alpha`（`0.052`）、`ghost-hover`（`0.068`）与 `ghost-active`（`0.11`），彻底修复浅色模式下 `New tab` 三张 `Open` 卡（`Side chat`、`Page`、`Slides`）、分栏激活标签底色与 `Slides` 新增缩略图空槽在 `#FAF9F6` 画布上几乎隐形的问题。
  - 补齐浅色模式 `Hide tabs`（`[data-app-shell-workspace-layout-toggle]`）暖灰激活与悬停底色，并在深浅两色同步覆盖 `button.group\/scroll-to-bottom`（`src/css/30-composer-and-home.css`、`src/css/60-light-theme.css`），消除 `Side chat` 浅色回底按钮残留深色 `#303030` 问题。
- **彻底清零右侧分栏 5 处漏网 `backdrop-filter: blur(24px)`（`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`）**：将 `New tab` 搜索胶囊（`.capsule-uG_Zor`、`.controlSurface-VUAmap`）与 `Slides` 悬浮控制钮（`[data-codex-popcorn-editor] button`）纳入零模糊清单并配齐不透明深浅底色与细描边（深 `#262626` / 浅 `#F2F0EA`），实机复测 `New tab` / `Side chat` / `Page` / `Slides` 共 8 态全部 **`activeBlurs = 0`**。
- **升级压测工具 `tools/perf/bench.mjs` 与回归单测（`tools/perf/bench.mjs`、`tests/theme-invariants.test.mjs`）**：
  - 将旧版 `spriteSheetsLoaded < 25` 误报断言改为校验 `0` 自定义精灵（确保原生状态机完好）；
  - 将 6 区 `insertionMs` 容器查询收敛至可见活跃页 `[data-app-shell-active-page="true"]`（`timeline` 支持 `[data-turn-transcript]` → `[data-rail-chat-transcript]` → `[data-app-action-timeline-scroll]` 优雅回退），避免后台保活页导致 `timeline: null`；
  - 接入 CDP `Performance.getMetrics` 输出 `memory`（`jsHeapUsedMB`、`jsHeapTotalMB`、`nodes`、`jsEventListeners`、`documents`），实机 62 张样式表全绿 `PASS`；单测扩至 **`34/34` 项全绿**。

## [6.1.8] - 2026-12-15

### 切回官方原生状态机（脚本瘦身 191 KB）、修复右侧分栏顶栏重叠与 Tooltip 快捷键截断
- **全面还原 Codex 官方原生状态机（`src/manifest.json`、`src/js/00-bus.js`、`src/js/70-observer-and-cleanup.js`、`src/css/00-tokens-and-base.css`、`src/css/20-thread-and-typography.css`、`src/css/30-composer-and-home.css`、`src/css/40-motion-and-indicators.css`、`src/css/60-light-theme.css`）**：
  - 彻底摘除自定义精灵状态引擎（删除 `src/js/40-status-sprites-data.js`、`src/js/45-status-sprites-engine.js`）及 `MutationObserver` 状态行扫描，产物 `theme/custom.js` 体积直降 **191 KB（`410 KB → 218 KB`，`-46.7%`）**，并在启动入口自动清理旧版可能残留的 `.cd-dot-ind` / `[data-cd-native-ic]` 节点。
  - 完整放行官方 `[data-activity-icon-slot]`、`.icon-cTqExe`、`.firstLineIcon-UMGR_J`、`.pulsing-dot` 与 `.loading-shimmer-mask` 原生状态动画，同时保留后台/失焦自动暂停省电以及点击 `Stop` 时的 `0ms` 取消态降暗反馈（直接作用于官方原生状态行）。
  - 补齐深色模式下官方原生 `.loading-shimmer*` / `.workingTextShimmer-vcVl1g` / `.cadencedShimmer-uMTG1d` 扫光对比度（`#8C8C8C → #F5F5F5`），与暖纸浅色模式（`#7C7870 → #1A1918`）对称一致。
- **彻底修复右侧分栏展开时顶栏按钮重叠（`src/css/10-titlebar-and-sidebar.css`）**：
  - 移除 `[data-app-shell-main-titlebar="true"]` 上强制写死的 `inset-inline-end: calc(144px + ...)`，恢复 Codex 分栏动态内联宽度计算；将 Windows 右上角 `- □ ×` 安全留白（`padding-inline-end: 148px`）精准移至顶栏右侧锚点槽位 `[data-app-shell-header-slot="end"] > .col-span-full`。实机核验关闭态、分栏态（深浅双色）与全屏标签态全部**零重叠**。
- **彻底修复 Tooltip 快捷键胶囊撞边截断（`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`）**：
  - 将 Tooltip（`[role="tooltip"]`、`.Tooltip-gfb6zR`、`.Tooltip-vqhien`、`[data-radix-tooltip-content]`）从通用弹窗选择器 `[data-radix-popper-content-wrapper] > div` 排除，避免内边距被压扁为 `4px`；重置 `.Shortcut-_ZbUNT` 与 `.-me-1.75` 的 `-7px` 负右边距为 `0px`，并统一深浅双色 `8px` 圆角提示框与 `11px` / `5px` 圆角快捷键键帽（右侧净留白 `10px`，零裁切）。
- **整合 `v6.1.7` 单层代码块与有序列表排版修复**：作为正式 GitHub Latest Release 一并发布（总计 **`32/32` 项 `node:test` 全绿**）。

## [6.1.7] - 2026-12-15

### 根治代码块三层嵌套与行内代码污染、校准列表 ClearType 字重
- **彻底修复代码块三层套娃渲染（`src/css/20-thread-and-typography.css`、`src/css/60-light-theme.css`、`src/css/00-tokens-and-base.css`）**：
  - 将外层 `.CodeBlock-zu1QM3` 归零为纯透明无边框间距壳（`border: 0`、`padding: 0`、`margin: 14px 0`），由 `[data-code-block="true"]` / `.Root-iW7ipz` 承担唯一 `10px` 单层磨砂卡片（深色 `#1F1F1F/#2D2D2D`、暖纸浅色 `#F4F3EE`）。
  - 在深浅两色所有行内代码选择器中精准排除 `[data-code-block-source]` / `.Source-kILllF` 与 `.CodeContent-ybJ8Tl` / `[data-language]`，彻底消除 `:not(pre) > code` 误把 Codex `<div><code>` 块级代码压成灰底 `4px` 胶囊与 `13px` 扁行高的问题。
  - 完整适配深浅双色 `.ActionBar-KWWAct` 代码块顶栏为紧凑 `36px` 标题条（`12px/16px` `500` 字样、`14×14` 图标与 `26×26` 按钮，深色 `#242424/#2C2C2C`、浅色 `#ECE9E1`），为 `[data-code-block-source="true"]` / `.Source-kILllF` 补齐 `12px 16px` 对称留白、透明底 `13px/20px` 代码正文与 `6px` 细滚动条。
- **行内代码底色与有序列表整数排版对齐（`src/css/00-tokens-and-base.css`、`src/css/20-thread-and-typography.css`）**：深色 `--cd-surface-code-inline` 对齐反重力 `#252525` 低噪底色（`padding: 1px 5px`）；将原生 `<ol>` 的 `600` 粗体与小数行高 `24.375px` / `5.625px` 缩进校准为 `400` 常规字重、整数 `25px` 行高与 `4px` 缩进，并统一代码块前后 `16px` 段落间距。
- **回归测试**：在 `tests/theme-invariants.test.mjs` 新增单层代码块与行内代码隔离断言（总计 **`31/31` 项 `node:test` 全绿**）。

## [6.1.6] - 2026-12-15

### 首帧乐观发送气泡、0ms 三态取消反馈、内联工具审批卡与 Codex 26.1212 升级全适配
- **首帧乐观发送气泡与零重影无缝交接（`src/js/30-messages-and-motion.js`、`src/js/20-composer-and-paste.js`、`src/css/40-motion-and-indicators.css`、`src/css/60-light-theme.css`）**：
  - `_bus.notifySend()` 保持零回流，在首帧 `rAF` 于输入框上方 `+18px` 留白区弹出与真实气泡像素对齐（横向误差 `0px`、深色 `#252525` / 浅色 `#F0EEE7`）的 `.cd-opt-bubble`，填补 Codex 主进程建 turn 期间 `300–1700ms` 的对话区空白。
  - 发送瞬间快照已有气泡基线，杜绝旧气泡或虚拟列表复用节点误清乐观气泡；真实气泡挂载后同微任务（`~2.6ms`）清零乐观气泡并衔接 `190ms` GPU 平滑上移（`.cd-opt-handoff-settle`），同时覆盖切会话、滚轮上滑、键入中断与 `3.2s` 兜底清理。
- **取消按钮三态 0ms 反馈与状态行即时降暗（`src/js/20-composer-and-paste.js`、`src/css/30-composer-and-home.css`、`src/css/40-motion-and-indicators.css`、`src/css/60-light-theme.css`、`src/js/70-observer-and-cleanup.js`）**：
  - 点击 `Stop` 跳过不必要的 `flushAllPatchedComposers()`，并在 `0ms` 同步挂上 `data-cd-stopping="1"`：按钮即刻切为柔和灰底 + 暗红方块 + 2× 超采样旋转取消环（`cd-ring-spin`），同时把 `Thinking` 状态行降暗至 `opacity: 0.42`。
  - 区分初始握手态（`Stop:disabled` 呼吸脉冲）、可点实心红方块与取消中态；`Stop` 卸载时经 `dCompUrgent` 首帧复位（实测 `~22ms` 自动清除）。
- **修复侧栏项目悬停卡飞到左上角错位（`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`）**：将原生 CSS Anchor Positioning 浮层宿主（`[popover][role="dialog"]` / `.anchorHost-Owt6x_`）排除出模态弹窗 `transform` 动画，修复悬停 `Projects` 目录时 `.surface-tkBoA3` 被困在窗口 `(0, 0)` 的问题，并补齐深浅双色边框与悬停态（`deltaY = 0px` 贴齐项目行）。
- **重制内联工具审批卡（`call_tool`）（`src/css/20-thread-and-typography.css`、`src/css/60-light-theme.css`）**：全面适配 `[data-codex-approval-surface]` 与 `.Material-oi9n4Q[data-avatar-overlay-material-variant="transcript-card"]`，消除 `CompoundButton` 双胶囊撞缝并将 `Allow once | ▾` 融合为 `8px` 中性单色连体钮（`seamGap = 0px`，深 `#EFEFEF/#191919`、浅 `#191919/#EFEFEF`），校准 `Deny` 按钮与内嵌 `<kbd>` 键帽深浅双色。
- **适配 `OpenAI.Codex 26.1212.4238.0` 升级漂移（`src/css/00-tokens-and-base.css`、`src/css/10-titlebar-and-sidebar.css`、`src/css/40-motion-and-indicators.css`、`src/css/60-light-theme.css`、`src/js/10-shell-and-sidebar.js`、`src/js/30-messages-and-motion.js`）**：同步覆盖 5 组漂移的 UI 组件哈希（`Modal-U4s2EL/W9wYjS`、`ModalBackdrop-yCJ6FA/Gf_Ouc`、`Popover-z3JOpa/DoOisf/sDFXl1`、`Tooltip-gfb6zR/U4x2DG`、`LoadingIndicator-KBHURR/LKr2My/FXNvCq`），并将侧栏 2× 超采样渐变转圈、失焦暂停与步骤卡片识别扩展覆盖至新版 `[data-loading-indicator]`。
- **回归测试**：在 `tests/theme-invariants.test.mjs` 新增 4 组不变量回归测试（总计 **`30/30` 项 `node:test` 全绿**）。

## [6.1.5] - 2026-12-15

### 彻底根治双状态机重影与回车发送零回流体感优化
- **消除运行态双状态图标并存（`src/css/40-motion-and-indicators.css`、`src/js/45-status-sprites-engine.js`、`src/js/70-observer-and-cleanup.js`）**：
  - 修复 Codex 实时状态行首帧挂载空 `[data-activity-icon-slot]`（`width: 0`）、随后动态填入原生 `[>_]` 图标 / `.icon-cTqExe` / `.firstLineIcon-UMGR_J` / `.pulsing-dot` 时与石墨 3 点精灵并排出现双状态机的问题。
  - 在深浅双色中通过 `0ms` CSS 规则精准接管 `[data-cd-status-wrap="1"]` 内的原生图标槽位与 `[data-cd-dot-host="1"] > :not(.cd-dot-ind)` 并重置 `[data-activity-outgoing]` 左边距；升级 `45-status-sprites-engine.js` 的 `isNativeIconWrapper` 与统一 `before-node` 挂载逻辑，并在 `70-observer-and-cleanup.js` 中对状态槽位变更立即触发 `dStatus` 同步。
- **回车发送零回流关键路径与首帧视觉衔接（`src/js/20-composer-and-paste.js`、`src/js/30-messages-and-motion.js`、`src/css/30-composer-and-home.css`、`src/css/40-motion-and-indicators.css`）**：
  - 移除 `_bus.notifySend()` 在回车 `keydown` 期间的 3 次同步布局读取（`vp.offsetHeight`、`stickViewportToBottom`、`getBoundingClientRect`）与抢跑的 `60ms`/`160ms` 跟随定时器，去除 `Enter`/点击发送的重复 `flushAllPatchedComposers()`，并为禁用发送态加防空弹守卫，将捕获到 `cc.emit("submit")` 压至 **`3.8–4.2ms`**（原 `10.0ms`）。
  - 为对话页输入框在 `[data-cd-sending="1"]` 下补齐 `0ms` 光标隐藏与正文子节点 `75ms` 纯 GPU 上浮淡出（`opacity: 0; translate3d(0, -7px, 0)`，兼容减弱动效且不改动真实草稿）；移除 `syncSendingState()` 见 `Stop` 即过早清标的逻辑，改为在 ProseMirror 事务 `txTarget.dispatchEvent` 检测到 `cc.setPromptText("")` 清空编辑器的同一毫秒同步释放，彻底杜绝文字回闪并保证快打回车 100% 不丢字。
  - 消除气泡挂载微任务热路径布局抖动：`page.offsetWidth` 改为 `resize` 缓存、`.cd-turn-launched` 从整页根容器收敛至单条 `[data-virtualized-turn]`、已在底部时跳过冗余滚动跳跃、拆分 `flyInUserBubble` 读写批次并将 `syncBubbleFold` 延后至首帧之后（热路径降至 **`0ms`**），气泡滑入收紧至 `340ms`。
- **回归测试**：在 `tests/theme-invariants.test.mjs` 补齐单状态机防重影与回车发送零回流不变量断言（总计 **`26/26` 项 `node:test` 全绿**）。

## [6.1.4] - 2026-12-14

### 侧栏项目行图标对齐修复与首页首次发送连贯反馈优化
- **修复侧栏 `Projects` / `Space` 行内悬停图标撑爆错位（`src/css/10-titlebar-and-sidebar.css`、`src/css/60-light-theme.css`）**：在深浅两套样式中为 `.app-shell-left-panel [data-sidebar-nav-list] button` 补上 `:not([data-uniform]):not([data-size="3xs"])` 排除条件，避免 `Projects` 行的 `...`/`新建对话`、`Space` 行的 `+` 及会话行置顶/归档钮误吃导航行的 `height: 34px`、`padding: 7px 10px` 与不透明底色；将 `Projects` 与 `Space` 行内图标钮锁定为 `20×20px`、`padding: 0`、透明底与 `6px` 圆角悬停态（深浅双色实测垂直居中偏差 `deltaY = 0px`），并同步清空会话行 `24×24px` 按钮多余内边距。
- **首页首次发送全流程连贯反馈（`src/js/10-shell-and-sidebar.js`、`src/js/20-composer-and-paste.js`、`src/js/30-messages-and-motion.js`、`src/js/70-observer-and-cleanup.js`、`src/css/30-composer-and-home.css`）**：
  - 在 `.HomeComposer-Qhi6gi` 内将 `data-cd-sending="1"` 持续保持至输入框真正清空或离页（上限 `5000ms`，若发送受阻后重新键入非回车键即刻解除），避免在 Codex 云端项目校验与 Work 路由切换期间提前于 `1600ms` 或 `Stop` 初挂时过早熄灭。
  - 提交中即刻对首页输入框文本施加 `opacity: 0.48` 与 `caret-color: transparent` 锁定反馈，点击瞬间即与可编辑态清晰区分。
  - 在 `syncShell()` 与 `_bus.notifySend()` 补入 `.HomeComposer-Qhi6gi` 同步首页判定，跳过隐藏会话时间轴查询；将 `sendActiveUntil`（`2600 → 4000ms`）与 `recentSend`（`3500 → 5000ms`）放宽，确保慢代理下的首条气泡依然走微任务直出。
- **回归测试**：在 `tests/theme-invariants.test.mjs` 新增侧栏行内图标排除与 `20×20px` 尺寸、`.HomeComposer-Qhi6gi` 首页检测及提交态淡化断言（总计 `24/24` 项单测全绿）。

## [6.1.3] - 2026-12-14

### 弹窗与切页零回流提速、全表面深浅 UI 精修与新消息分隔线防底部截断修复
- **根治弹窗打开与页面切换强制回流（`src/js/00-bus.js`、`src/js/05-perf-engines.js`、`src/js/10-shell-and-sidebar.js`、`src/js/30-messages-and-motion.js`、`src/js/70-observer-and-cleanup.js`）**：将 `_isVisible()` 与 `_syncOddWidth()` 中的同步 `offsetParent`/`offsetWidth` 读取升级为零回流 `_isAttrVisible` 与 `ResizeObserver` 缓存；新增 `_bus.isStyleQuiet()` 静默窗并将懒加载样式表扫表（`dStyle`）延后至 `220ms` 后空闲执行，避免样式表改写与同帧 DOM 读取触发布局抖动；`notifySend()` 复用按下时坐标且在首页跳过时间轴测量；多标签保活下将 `ensureComposerPill()` 精准收敛至可见主面板。实机 Blink 实测：**打开 `Invite members` 弹窗 `418.3ms → 133.4ms`（`-68.1%`）**、**切到 `Space` `665.7ms → 339.7ms`（`-49.0%`）**、**切到 `Plugins` `220.7ms → 189.4ms`（`-14.2%`）**、**`Create project` 弹窗 Layout 对比原版裸 Codex 下降 `-91.8%`（`112.05ms → 9.18ms`）**。
- **云端提交握手期 GPU 呼吸反馈（`src/css/30-composer-and-home.css`、`src/css/40-motion-and-indicators.css`）**：为首页 Work 等异步提交握手等待态（`[aria-busy="true"]` / `data-cd-sending="1"`）增加纯 GPU `@keyframes cd-sending-pulse` 柔和呼吸动效（后台/失焦/减弱动效自动暂停，进入流式生成后即刻切回静止红色止停块），清晰区分握手等待与界面卡死。
- **彻底修复新消息分隔线裁切末行回复与底部操作栏（`src/js/50-new-divider.js`、`src/css/40-motion-and-indicators.css`、`src/css/30-composer-and-home.css`、`src/css/60-light-theme.css`）**：修复 `insertDividerBefore()` 误命中内层 `[data-turn-key]` 导致将 `48px` 高分隔线插进锁定固定高度且带 `overflow-y: clip` 的 `[data-virtualized-turn]` 内部，从而把最后一行文字腰斩并裁掉复制/分享操作栏的问题；改为外挂在 `[data-virtualized-turn]` 外部的 `0px` 占位浮层（`data-cd-new-float="gap"|"top"`）居中悬浮于回合原有 `32px` 间隙（实测裁切 `48px → 0px`），并支持回合卸载自动清理；同步将深浅两色底部渐隐遮罩从 `32px` 收紧至 `22px`，为紧贴底部内容多留 `10px` 清晰净空。
- **全客户端 20+ 表面深浅双色 UI 补齐（`src/css/00-tokens-and-base.css`、`src/css/60-light-theme.css`）**：深度打磨 `Create project` 弹窗深浅双色（消除 `input.bg-transparent` 双层矩形套框、内凹 `Source folders` 卡片、`30px` `8px` 圆角 `Add` 钮、低噪提示条、`28×28` 关闭钮、对齐 `Default memory` 基线与浅色碳黑图标），校准全局搜索弹窗浅色选中行 `#EFECE5` / `All` 标签 `#EAE6DE`（深色同步 `#2E2E2E` / `#303030`），统一 Radix 浮层/菜单项为共心 `8px` 圆角。
- **回归测试**：在 `tests/theme-invariants.test.mjs` 补齐弹窗复合输入框、呼吸发送态、全局搜索浅色选区、共心 `8px` 浮层项及新消息零占位外挂分隔线断言（总计 `23/23` 项单测全绿）。

## [6.1.2] - 2026-12-14

### 输入加速防提交取消加固与中文输入法边界修复（`src/js/20-composer-and-paste.js`、`src/js/05-perf-engines.js`、`scripts/daemon.mjs`）
- **根治延迟事务触发 `cancelPendingSubmit()` 取消提交**：封装 `ComposerController.requestSubmitWhenReady` 与 `composerController.eventEmitter.emit("submit")`，在 Codex 注册 `stopWatchingDocument` 之前同步 `flush()` 尚未落盘的事务与草稿；并在 `pendingSubmit` 激活期间禁止事务合并及过期补发，彻底消除延迟提交被静默取消的竞态。
- **保留 `docChanged: true` 防止被光标移动覆盖（`keepDocChanged`）**：修复 `180ms` 事务合并窗口内先改字再动光标时，`docChanged: false` 覆盖 `docChanged: true` 导致 Codex 文档监听漏触发的隐患。
- **补齐中文输入法上屏与 `Process + Enter` 同步保护**：在 `compositionend`、`beforeinput`（换行/段落）、`Enter`/`NumpadEnter` 及输入框任意按钮点击前同步 `flush()`；输入框清空态（`isEmpty === true`）无条件直通，且过期 `flushDoc` 检测到 `view.state.doc` 已更新时直接丢弃防旧草稿回写；同步更新 `isPlainComposerKey` 与 `daemon.mjs` 预注门控按 `ev.code` 放行中文输入法下的 `Enter`/`NumpadEnter`/`Escape`/`Tab`/`Arrow*`。
- **回归测试**：在 `tests/theme-invariants.test.mjs` 新增提交/IME/竞态防回退断言（总计 22 项单测全绿）。

## [6.1.1] - 2026-12-14

### 统一锁定官方 `Codex\web\Codex` 数据目录（彻底根治 MSIX 双实例分裂回退默认皮肤）
- **根治 MSIX 别名影子目录分裂（`scripts/install.mjs`、`scripts/launch-codex.mjs`、`scripts/daemon.mjs`）**：通过官方别名 `chatgpt-desktop.exe` 启动时，Owl 内核因在 `WindowsApps\` 旁找不到 `owl-app.ini` 而自动创建独立的 `AppData\Roaming\Codex\web\chatgpt-desktop` 影子目录，导致 Chromium 单实例锁失效——当带皮肤窗口关进系统托盘后，点击系统原版开始菜单会另起一个全新的 `web\Codex` 原版窗口。现三处 Windows 启动链路全部强制携带 `--user-data-dir="%APPDATA%\Codex\web\Codex"`，彻底统一登录态与单实例锁（关进托盘后再点系统原版开始菜单直接 0ms 原地唤起同一带皮肤进程，`mainCount = 1`）。
- **修补守护进程双实例盲区（`scripts/daemon.mjs`）**：改进 `adoptBareCodexWinAtomic`，即使后台已有占端口的 CDP 进程，只要检测到任何无 `--remote-debugging-port=` 的裸启主进程仍会一并清理并统一接管至官方目录。
- **回归测试**：在 `tests/lifecycle-and-cdp.test.mjs` 新增三大脚本 `--user-data-dir` 统一性断言（21 项全绿）。

## [6.1.0] - 2026-12-14

### 彻底解决重启回退原版：直连可固定任务栏快捷方式 + 零 CPU 自动接管双保险
- **直连 MSIX 别名快捷方式（`scripts/install.mjs`）**：Windows 桌面与开始菜单生成的 `Codex (Graphite).lnk` 不再经由 `wscript.exe` 中转，改为直接指向版本无关的官方别名 `%LOCALAPPDATA%\Microsoft\WindowsApps\chatgpt-desktop.exe` 并附带 `--remote-debugging-port=9335 --remote-debugging-address=127.0.0.1`。可直接右键「固定到任务栏」，启动后与官方纯白 GPT 任务栏图标自动合二为一（不出现双图标），实测 `139ms` 端口就绪、首帧直出石墨皮肤、零二次闪烁，且微软商店每次自动更新 Codex 后永不失效；同步给回退脚本 `launch-codex-silent.vbs` 补上 `--restart`。
- **零 CPU 内核 `fs.watch` 自动接管兜底（`scripts/daemon.mjs`）**：新增默认开启的 `autoAdopt: true`（可在 `config.json` 设为 `false` 或通过 `--no-auto-adopt` 关闭，`--home` 沙箱测试自动禁用）。平时空闲与已注入状态保持 0% 轮询 CPU，一旦检测到用户误点旧开始菜单项、目录右键打开或 Codex 自身触发「更新并重启」拉起无 CDP 原版进程，立即单次原子交接回官方 MSIX CDP 实例并启用 `30ms` 极速挂载。严格排除 `app\resources\codex.exe` 后端子进程，仅接管 `90s` 内新启进程（绝不误杀运行中会话），并内置 60 秒 3 次 → 5 分钟冷却熔断防死循环。
- **单测与安装引导升级**：补齐 `autoAdopt` 默认值、Windows `--restart` 静默启动器与 `--no-auto-adopt` CLI 参数单测（总计 21 项 `node:test` 全绿），同步完善安装完成提示与中英 `README` 固定任务栏指引。

## [6.0.0] - 2026-12-14

### 100% 反重力对齐、极限 Blink 与打字引擎（`0.0–0.4ms` 节点插入 / `0.03ms` 打字重算）、保留 Windows 官方纯白图标与开源发布级全链路加固
- **极限布局隔离、打字回流短路与 `keydown` 单派发复接器**：
  - 给 `[data-app-shell-main-pane="true"]` 启用 `contain: strict`（顶部淡出渐变改 `position: absolute` 零漂移）+ `.thread-scroll-container` 启用 `contain: style`，将 6 大区域 `bench.mjs` DOM 插入耗时压到 **`0 / 0 / 0 / 0.3 / 0.4 / 0ms`**（追平并局部反超反重力基线）。
  - 在输入框无内部滚动溢出时直接短路 ProseMirror `view.scrollToSelection()`（消除每帧 15 层祖先 `getBoundingClientRect`/`scrollTop` 强制同步回流），40 键连续打字热点 JS CPU 从 `21.05ms` 降至 **`3.66ms`（均 `0.09ms/键`）**，打字样式重算峰值压至 **`0.03ms`**。
  - 将 `window`/`document` 全局 `keydown` 门控升级为 **4 桶单派发复接器**并接入 `Target.setAutoAttach` 预注，预注生效后原生 `keydown` 监听由 `168` 降至 **`13`（`-92.3%`）**，完整支持 `once`、`stopImmediatePropagation` 与卸载无损还原。
  - `:is()` 规则优化升级为**两阶段原子批量提交**（`472` 条零失败，彻底消灭交互中途样式表重构卡顿），`:has()` 全局失效器收编扩至 **`227` 条**（全收 16 条 `.Marker-yc4AoL`、`[data-virtualized-turn]:has(...)`、`.attached-uA8vni`、`:is(.DefaultSurface-CzJdYN, .HomeDefaultSurface-TqUksh)` 与 `:where(.messaging-root)`）。
- **100% 保留 Windows 原版纯白 GPT 任务栏图标**：`scripts/launch-codex.mjs` 改用兼容 `AppExecLink` 重解析点的 `lstatSync`/`readdirSync` 探测并优先通过官方 MSIX 别名 `chatgpt-desktop.exe` 启动，保留完整 `AUMID=OpenAI.Codex_...!App` 身份，不再回退成 `ChatGPT.exe` 内嵌金属花图标。
- **多形态 25 精灵状态引擎、Card A 悬停直填胶囊、两行 `+` 垂直居中与 100% 反重力字体**：升级 `45-status-sprites-engine.js` 的上下文阶段轮转；加固 `extractPlanFromPortal()` 并为 `765px` 齐平的 Card A 步骤卡待执行行新增 5 语种悬停 `+ 填入对话框` 胶囊；修复两行输入框 `+` 号垂直居中（`deltaY: 0px`）；覆盖 Codex 内置 `font-synthesis: none` 为 `font-synthesis: weight style` 并与反重力 1:1 对齐深色字阶与段落/列表节奏。
- **零卡顿滚动与极速打字引擎**：通过 CDP `Tracing`、V8 CPU 采样与 580 条 `:has()` 二分定位，逐一根治 Codex 桌面端滚动与打字双重卡顿源——精准剥离全局 `:has()` 失效链与懒加载 ChatGPT 线程块里的无主语通用规则 `.opening-fBPUlY :has(> [data-chatgpt-agent-turn-start]) ~ * > *`（消除高达 `59–129ms` 的全树失效风暴），覆盖 79+ 份懒加载样式表的 `.joined-PsQ4vh` 失效规则；新增输入框打字加速引擎（`[data-composer-input]` `position: sticky` 将 ProseMirror `scrollRectIntoView` 64 层祖先遍历削减至 2–4 层、降幅 `-93%`，叠加 `contain: layout style paint` + `overflow-anchor: none` + 取消 `220–300ms` 高度过渡 + `typingQuietUntil` 打字静默期 + W3C 等效去重每键 74 次冗余 Sentry 指针监听包装）。实测长会话滚轮 **`86.0 → 137.0 FPS`（`+59.3%`）**、`>25ms` 卡顿 **`-96.9%`**，连续打字 **`P95 19.4 → 7.5ms`（`-61.3%`）、峰值 `58.0 → 9.89ms`（`-83.0%`）**、中文 IME **`5.39ms`**、DOM 插入稳压 **`0.0–2.0ms`**。
- **全屏展开输入框、右侧分栏、弹窗冻结与冷重载加固**：修复点击 `⤢` 全屏展开（`data-composer-expanded="true"`）及右侧 `Show tabs` 窄栏（`< 620px`）下未退出 Pill 模式与 `-16px` 溢出问题；将 `⤢` 按钮移出网格第 3 列彻底消除底栏跳动；把模型弹窗 `-50px` 上浮严格收口至 `[data-cd-lift-pill="1"]`（不再误顶 Usage 弹窗与首页弹窗）；修复隐身/失焦窗口下弹窗动画冻结半透明；补齐冷重载 `2600ms` 自愈（`syncShell` + `tagComposers`）。
- **非英文结构选择器、防丢字长粘贴与浅色模式全界面校准**：用结构属性替代英文 `aria-label`（彻底修复非英文侧栏置顶/归档劫持、点状时间轴与 `Z_SKIP`、多语语音按钮误触）；修复长粘贴先验写入成功再清队列、切会话自动关预览窗，并锁定 `.cd-txt-modal` / `[role="dialog"]` 在失焦窗口下同样保持 `opacity: 1` 实色渲染；清零暖纸浅色 Pill 聚焦外层矩形阴影、底部透明按钮、失焦双层橙框、静态隐藏悬停显现侧栏滚动条、高对比 `--color-text-link-primary` 与正文引用标签、折叠侧栏主页无缝顶栏，补齐 `:lang(ja)` / `:lang(ko)` 字体栈与 `100% 100%` 防高分屏精灵串帧。
- **滚屏零查询与零回流二次加固**：`rootObserver` 滚屏期启用 O(1) 快路径（滚屏期间 `custom.js` DOM 查询 `0` 次），`onWheel`/`onScroll` 移除同步 `scrollHeight` 强制回流改为 `120ms` 静置防抖，`05-perf-engines.js` 经 `_bus.isInteractionQuiet()` 在滚动与打字期延后 `runOptSlice`/`onLinkLoad`/慢巡检并停用 `.toolbar-R3pcIh:has(button) ~ div .thread-scroll-container`，配合滚动区 `overflow-anchor: none` 与 `[data-virtualized-turn-content] { content-visibility: visible }`。
- **跨平台安装卸载、守护进程与升级器加固**：彻底清除 `daemon.mjs` 遗留 1Hz SQLite 死代码轮询，加入 `mtimeMs:size` 缓存、严格 `^app://-/index\.html` 目标白名单（永不注入 `127.0.0.1` 本地开发页）、`customCss:false` 防死循环、休眠断连自动重连与 PID 命令行核验；Windows `.vbs` 升级为 UTF-16LE + BOM（兼容中文用户名）；补齐 macOS `launchctl` 与 Linux XDG 自启、升级保留 `initialBackup`、`launch-codex.mjs` `--restart` / `--exe` / 非 Codex 端口冲突拦截、全链路 `--port` 透传与 20 项 `node:test` 单测。
- **反重力同款紧凑圆点时间轴**：彻底告别原版 640px 长的 592 条横向密齿，重塑为居中 `224×20px` 的 `4×4px` 竖向圆点脊柱（书签项 `4×11px` 竖胶囊、当前项 `5×5px` 暖陶 `#D97757`/`#C6613F` 圆点），并精修 `#303030`/`#FFFFFF` 悬停预览卡片。
- **反重力同款消息排队卡与 `[TIP]` 提示条**：将首页 Work 透明托盘精准限定到 `[data-composer-rail-placement="below"]`，把 `[data-composer-rail-placement="above"]`（消息排队卡）重塑为深色 `#202020` / 浅色 `#FFFFFF` `12px` 圆角独立浮卡（与输入框保持 `8px` 间距与统一宽度）；同步重构 `[TIP]` 追问提示条（`aside[role="status"]`），去除刺眼蓝色徽章与虚线下划线。
- **100% 反重力字体、ClearType 与无 Logo 白+灰模型底栏**：锁定 `--codex-chat-font-size: 15px`、Windows 1× 子像素 ClearType 与全套标题/列表/表格/气泡/侧栏间距，放宽多行输入右侧留白至 `104px` 防止长文触碰展开钮；移除模型前的 GPT 花瓣图标，保留开启快速/持续模式时的暖陶色状态提示标（`⚡`/`↻`，深 `#D97757` / 浅 `#C6613F`，关闭时不占位），锁死白色模型名（`#F3F3F3`/`#1A1918`）+ 灰色思考强度（`#8E8E8E`/`#6B6760`）+ 中性灰 `🛡 Full access`（`#8E8E8E`/`#4A4740`，去除琥珀警告覆写，云端禁用态同样清晰可读），右对齐收纳进 `34px` 底栏（组间距 `6px`、右边距 `16px`），停止按钮同步 `#EC5653`/`#DC3C3D` 红色止停方块。
- **首页视图、全 10 页 Settings 深度验收与守护进程重载自愈**：平衡居中 `Chat | Work` 分段开关，打磨首页悬浮三胶囊与内凹搜索下拉浮层（`data-cd-search-menu="1"`）；用原子深浅双色 CSS 变量重塑全部 10 个 Settings 子页（`9999px` 胶囊开关、分组圆角卡片、`30px` 按钮、干净段落内联链接、单边框快捷键搜索栏、无缝顶栏）；修复 `daemon.mjs` 在 `document_start` 阶段 `no-root` 提前退出问题，确保 `Ctrl+R` 冷重载与新窗口 100% 自动挂皮不掉线。

## [5.0.0] - 2026-12-13

### 零卡顿滚屏引擎、单层时间轴悬停卡、Card A 任务步骤卡、全套答题审批卡、官方 GPT 图标与侧栏完全对齐
- **丝滑滚屏重构（彻底根治上下滑卡顿）**：重构根 `MutationObserver` 为 `Z_TIMELINE` / `Z_SKIP` 精准分区 + `scrollQuietUntil` 滚动期零开销延后机制，将 `tagComposers` 8 处无条件 `setAttribute` 改为幂等 `setAttrIf`（彻底消灭每次滚动 136 次冗余属性重写与全树重算），关闭 Codex 逐帧 `oklch` 滚屏遮罩 `.vertical-scroll-fade-mask`，给滚动容器与 `[data-virtualized-turn]` 加上 `contain: layout style` 并清除 8 个隐藏思考档位节点的常驻 `filter: blur(4px)`。
- **侧栏 `paintFirst` 两帧秒切、暖陶完成圆点与 2× 超采样彗星加载环**：侧栏点切升级为第 1 帧先绘制高亮并隐藏旧视图、第 2 帧触发切换并在定格前终止弹跳动画；将 Codex 蓝色 `.bg-unread` 完成提示点重绘为反重力同款暖陶土实心核 + 柔和光晕环（深 `#D97757` / 浅 `#C6613F`）；将 `.LoadingIndicator-w0ICuC` 升级为 2× 超采样抗锯齿彗星加载环并隔离合成层。
- **单层时间轴悬停预览卡**：剥离 `[data-thread-user-message-navigation-tooltip-preview]` 内层原生卡片边框与阴影，仅保留单层 `#303030` / `#FFFFFF` 0ms 瞬显浮卡，并将左侧时间轴刻度 `.Marker-yc4AoL` 悬停/当前态统一为暖陶色。
- **任务步骤卡（Card A）与全套交互答题/审批卡片**：自动监听 Codex `update_plan` 进度并将折叠的 `Step X / Y` 胶囊映射为完整的反重力同款无顶栏 Card A 步骤清单卡（完成灰勾删除线、纯白彗星环、虚线待执行圆）；按上市公司标准全量适配 `[data-composer-request-card]` 多选答题、权限审批与工具授权卡片的深浅双色单层浮卡、选项行、数字键帽与陶土主按钮。
- **模型选择器官方 GPT 花瓣图标与底部免责提示修正**：直接采用 Codex 内置第一方 OpenAI 花瓣矢量图标（`14×14px` 高清自适应遮罩）挂载于模型名称左侧并配暖陶闪电；隐藏对话页输入框上方与渐隐裙边打架的错位免责声明，精修首页底部极简灰色提示。

## [4.0.0] - 2026-12-13

### 取消右侧用量栏、回归官方圆圈额度、左侧滚动条顶格与零转圈发送
- **取消右侧用量栏并精修官方额度圆圈**：移除 327px 右侧 `.cd-rail` 边栏与顶栏多余开关，主对话区恢复完整宽阔的居中石墨画布；保留并打磨左下角官方双弧额度圆圈（`button[aria-label="Usage"]`）及官方额度弹层（`.compactRows-Ivn7on`）的深浅双色质感。
- **左侧滚动条顶格对齐**：将 `.Navigation-bibgtK` 设为从 `43px` 顶栏下缘开始的唯一纵向滚动容器并解除内层 `[data-app-action-sidebar-scroll]` 截断，彻底解决左侧进度条半截悬空在 `Space` 旁边的问题。
- **发送瞬间零转圈输出按钮**：在点击发送或回车瞬间挂上 `data-cd-sending="1"` 并同步接管 `button.size-token-button-composer[aria-busy="true"]`，隐藏 Codex 原生发送后等待转圈图标，0ms 直切反重力同款静态停止方钮（`■`）。

## [3.5.0] - 2026-12-13

### 消除弹窗双层套框与全档位推理动效（Fast / Pro / Ultra / 持续思考）适配
- **消除思考弹窗双层悬停框**：将外层 `.ViewToggle-pjFOrG`、`.FastModeToggle-qGLhyE`、`.ResetToDefault-niy99b` 悬停底色固定为透明，仅在内层 `.ViewToggleContent-W0th2p`、`.FastModeToggleContent-oM5Eti`、`.ResetToDefaultContent-WfiETy` 上呈现单层 `8px` 圆角柔和底色。
- **完整保留并重绘全部推理档位原生动效（深浅双色）**：
  - **Fast Mode 极速模式（`data-fast-mode="true"`）**：恢复 `.FastTrackParticles-a2HMle` 60fps 流动微粒子动画，重绘为暖陶渐变底轨（`#B55434 → #D97757`）配香槟象牙微光粒子。
  - **Pro / Max / Ultra 高阶档位（`data-maximum` / `data-merged-highlight` / `data-reasoning-effort="ultra"`）**：统一替换刺眼荧光紫为石墨暖玫陶色（深色 `#E28E70` / 浅色 `#B85332`）。
  - **Persistent 持续思考与轨道流光（`data-orbit="true"` / `.Fill-cLAqBM` / `.TintedMask-okl5cz` / `.TrackParticles-_dFYGl`）**：完整保留原生扫光遮罩与轨道星尘动画，重绘为暖陶—香槟金流光色阶（深色 `#B55434 → #D97757 → #E6A868` / 浅色 `#A94B2B → #C6613F → #C97D2E`）。
- **校准本地工作区 `Full access` 图标色阶**：调整为克制暖琥珀（深色 `#D4A15E` / 浅色 `#A6681B`）。

## [3.4.0] - 2026-12-13

### 消除发送瞬间白圆钮闪回与附件药丸区精修
- **锁死全部主发送按钮状态（`button.size-token-button-composer`）**：直接接管 Codex 主按钮组件的统一类名，完整覆盖发送、语音、停止、禁用、`aria-disabled="true"`、上传/提交加载态 `aria-busy="true"` 与排队/追问过渡态，彻底消除传图点击发送后短暂闪回原版白色圆钮的问题。
- **反重力级 `52×52` 无接缝圆角附件槽（对话页 + 首页、深浅双色）**：区分外层 `div.composer-attachment-surface`（`52×52`、`10px` 圆角）与内层 `span.composer-attachment-surface`（消除双层套边与直角裁切），通过 `-1px` 重叠消除附件区与输入行之间的阴影接缝，柔化上传骨架闪烁，修复原先暗色不可见的 `×` 移除按钮，并在图片粘贴瞬间 `rAF` 补挂药丸态杜绝 `122×122` 大方块闪现。

## [3.3.0] - 2026-12-13

### 1:1 框体尺寸对齐、思考弹窗全面修复与附件药丸模式
- **对齐反重力阅读栏与输入药丸比例（`733px` 正文 / `765px` 药丸）**：将 `--thread-content-max-width` 从 `733px` 校准至 `765px`（扣除 Codex 自身左右各 `16px` 内边距后，正文与用户气泡精确落为 `733px`），并让 `[data-thread-scroll-footer] [data-composer-placement="thread"]` 左右各对称外扩 `16px`，使输入框精确达到与反重力完全一致的 `765px`。
- **粘贴图片附件不再退出药丸模式（`data-cd-has-att="1"`）**：移除 `[data-visible-attachments]` 对药丸模式的阻断，附件直接融入 `#303030`（浅色 `#FFFFFF`）顶部无缝圆角槽位并将缩略图收紧为反重力同款 `56×56` `10px` 圆角方块，底部模型与发送按钮完全不跳动。
- **修复思考强度弹窗截断与蓝条闪烁**：将 `.ResetToDefault-niy99b`、`.FastModeToggle-qGLhyE`、`.ViewToggle-pjFOrG`、`.SliderKeyboardControl-wao2b_` 排除出菜单项横向内边距，彻底消除 `↻` 重置图标裁切与双层悬停框；用精确哈希类名重绘 `.Track-eoFI82`、`.Range-CJS9gM`、`.Fill-cLAqBM`、`.Thumb-hwJ5wX` 为暖陶色（`#C6613F` / `#D97757`）并隐藏 `.FastTrackParticles-a2HMle` 蓝色粒子；去掉展开态 `Select effort` 触发器的大块灰底。
- **修复右侧用量栏误读与残留噪音**：过滤 `"Select effort"` / `"Select model"` 等菜单提示文案（展开弹窗时实时读取 `.ViewToggleModelLabel-Ns2DVV` + `.ViewToggleEffortLabel-mpNoee` 并缓存 `lastValidModel`），切会话时自动清零 `Speed` 并设 `>= 10` token / `>= 3 tok/s` 降噪阈值，非对话页（`Dot` / `Plugins`）不再泄漏旧本地会话遥测，并在本地多轮会话 `lastUsage` 为 `0` 时自动启用 `~` 估算窗口。
- **修复云端文件卡片与侧栏底部残边**：直接命中 `.max-w-120 > .overflow-hidden` 将云端产物卡统一为 `#202020` / `#F4F3EE` `12px` 细边卡片；清除 `Invite team members` 按钮 `::before` 伪元素的 `inset` 阴影边框。

## [3.2.0] - 2026-12-13

### 逐像素同框观感校准（1:1 对齐反重力现役源码）
- **补齐 ChatGPT 云端会话正文排版（`.MarkdownRoot-rZKhxa`）**：将所有正文、标题、列表、项目符号、表格、行内代码与浅色 Markdown 规则从 `[data-turn-transcript]` 扩展至 `.MarkdownRoot-rZKhxa`，云端会话立即从 Codex 默认 `16px / 26px` 收拢为反重力同款 `15px / 24px` `#ECECEC` 书刊节奏。
- **对齐反重力 `14px / 34px` 舒展侧栏与无缝左上顶栏**：精确还原反重力 `14px / 34px` 行高与 `#E2E2E2` 导航 / `#C8C7C4` 会话色阶；去掉左上菜单栏底部分割线，将主顶栏分割线从 `#353535` 柔和至 `#262626`、主标题改为常规 `400` 字重；把底部 `Invite team members` 线框按钮改为无边框静默行。
- **底部发送钮改回反重力 `8px` 圆角方形**：将 Send / Start Voice / Stop 按钮从 `50%` 正圆统一改为反重力同款 `28×28`、`border-radius: 8px` 赤陶圆角方钮，并校准底部模型条 `#F3F3F3` / `#8E8E8E` 层次。
- **右侧用量栏完全对齐反重力 `20-usage-rail.js`**：将折叠箭头移至标题右侧（`Speed ›` / `Cache ›` / `Tokens ›`）使左侧文字严丝合缝对齐，`Model` 去掉加粗改为静默常规字重，折叠态 `Cache` 改为分级彩色纯文字。
- **静默化表格浮条与云端文件产物卡片**：将表格右上角悬浮操作条与云端 `.max-w-120` 产物卡片统一对齐为反重力 `#202020` / `#F4F3EE` 细边框哑光卡片。

## [3.1.0] - 2026-12-13

### 100% 对齐反重力（Antigravity Graphite）视觉与交互细节
- **彻底清零全站 Windows 原生 `▲`/`▼` 滚动条箭头**：全局重置继承态 `scrollbar-width: auto` 与 `scrollbar-color: auto`，修复 Chromium 121+ 因继承 `scrollbar-color` 导致左侧栏与 `Select model` 下拉列表回退 Windows 原生箭头的问题。
- **修复 `Select model` 发灰内盒与底部裁切**：清除内层 `ViewTrack-` / `ViewPanel-` / `Menu-` 半透明发灰叠加，统一为哑光 `#262626`（浅色 `#FFFFFF`），补齐底部滚动留白彻底消除最后一项模型被腰斩。
- **左侧栏（本地 + ChatGPT 云端会话）1:1 对齐反重力字号与质感**：在侧栏锁定 `--page-font-scale: 1`，将本地与云端 `[data-sidebar-archive-chatgpt-id]` 会话行及顶部导航全部统一为 `13px / 20px` ClearType、`30px` 行高与反重力色阶；禁掉悬停横向跑马灯偏移与重复副本，补齐右缘渐隐与悬停按钮不透明承托。
- **修复重开与折叠侧栏悬停窥视顶栏碰撞**：将 `padding-top: 43px` 无条件施加于 `[data-sidebar-navigation-root]`，将顶栏菜单层级提升至 `z-index: 60` 并覆盖展开/折叠/窥视三态不透明底色，新增冷启动 `syncShell()` 多点补挂，彻底告别 `ChatGPT` 与 `File Edit View Help` 重叠。
- **重构右侧用量栏紧凑排版并补齐云端会话实时遥测**：移除 `.cd-sec-quota-bottom` 的 `margin-top: auto` 消除中部大块黑洞，补齐 `Context` 与 `Usage` 头部迷你色条及标签对比度；ChatGPT 云端会话自动计算实时可见上下文/Token 估算（标注 `~`）、流式输出速率与 `ChatGPT 云端` 工作区标识。
- **修复工具状态行异常留白并对齐任务/审批卡片质感**：状态精灵挂载增加 `grid` 与 `space-between` 防护、精准原位替换原生工具图标（不再出现图标并排和横向空白）；任务/计划/审批/请求卡片统一对齐反重力 `#202020` / `#F4F3EE` `12px` 圆角细边框规范。

## [3.0.0] - 2026-12-13

### 视觉与全场景布局打磨（深色石墨 & 浅色暖纸）
- **折叠侧栏标题栏**：通过 `inset-inline-start: 248px` 彻底解决侧栏折叠后主标题与左上角菜单栏 `200px` 文字重叠问题。
- **首页 `Chat | Work` 与大标题**：修复切换指示条高度塌陷为 `2px` 细线的问题，首页欢迎标题升级为 `28px` 衬线字体。
- **`Changes` 分栏视图**：将右侧栏 `padding-inline-end: 327px` 从聊天单栏上移至整行工作区容器，并在分栏宽度 `< 1600px` 时自动让位，告别聊天区被挤压成窄条。
- **全屏设置页**：自动识别 `[data-settings-panel-slug]` 挂起 `html[data-cd-settings-page="1"]`，自动隐藏右侧用量栏与顶栏圆环并恢复设置导航高亮态。
- **搜索弹窗与滚动条**：消除 `Search ChatGPT` 内部双层边框嵌套；全站关闭 `scrollbar-width: thin` 并隐藏 `::-webkit-scrollbar-button`，彻底清除 Windows 11 原生 `▲`/`▼` 箭头。
- **原生浅色暖纸模式全补齐**：新增 19 组暖纸 `--syntax-*` 语法变量、浅色终端配色、五色语义 Markdown 警示块（保留彩色左竖条）、麦克风与回底按钮深色悬停、深炭色提示气泡，并移除对摘要面板的暴力全局覆写。

### 运行时引擎与遥测升级
- **性能优化器**：新增保持特异性的 `:is()` 选择器展开优化器（带 `sameMatches` DOM 一致性校验）与增量图片异步解码，并与 `:has(:focus-visible)` 焦点模态休眠协同运行。
- **全局观察器与多语言总线**：将唯一 `MutationObserver` 提升至 `document.documentElement`，原生响应 `<head>` 样式插入、`html[data-theme]` 与 `html[lang]` 变更，贯通 `_bus.fireLangHandlers()`。
- **长文本粘贴与消息动效**：新增真实可点击的 `.cd-paste-queue-send-btn` 发送覆层与 `Ctrl/Cmd+Enter` 发送；切会话升级为 `52ms` 高度稳定落位显示并提前折叠长气泡；支持块级换行提取、`execCommand` 复制回退与绿色已复制状态。
- **状态精灵与 `NEW` 分隔线**：加入 `isStreamingProse` 防护杜绝流式正文下幽灵「思考中」行；补齐 `pruneTracked()`、`data-cd-wm-held="1"`、切入运行中会话跳过 `grow`、`window.__cdDots` 诊断接口，以及真正基于指纹回溯与 `1000ms` 离开阈值的 `NEW` 分隔线。
- **极速隔离遥测**：动态发现最新 `state_*.sqlite`、尾部读取扩容至 `512KB`、按会话 `Map` 缓存并将轮询提速至 `1000ms`，首页与会话严格隔离不再残留上个会话数据。

### 开源工程与工具链
- 修复 `scripts/uninstall.mjs` 在 `--home` 沙箱测试中误触宿主 CDP 与开机自启的严重缺陷。
- 补齐 `LICENSE`（Apache-2.0）、`NOTICE`、`SECURITY.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md`、`.editorconfig`、`.gitattributes`、`.github/workflows/ci.yml`、双语 `README`/`CHANGELOG`、`scripts/update.mjs`、跨平台 `.sh`/CRLF `.bat` 启动封装、含隐私/五语/零注释检查的 `scripts/lint.mjs`、完整单测套件及 6 区域 + `Tracing.start` 压测脚本。

## [2.1.0] - 2026-12-13
- 修复胶囊输入框幽灵黑框、状态精灵图原生槽位挂载、侧栏底部实线与透明悬停按钮，以及模型/权限弹层防遮挡。

## [1.0.0] - 2026-12-13
- 首次发布适配 Codex Desktop 的石墨皮肤、单行标题栏、实时用量侧栏与零依赖本机 CDP 热注入守护进程。
