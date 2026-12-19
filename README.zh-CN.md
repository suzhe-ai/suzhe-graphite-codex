<p align="center">
  <img src="docs/banner.png" alt="苏哲 Graphite for Codex：中性石墨设计层 · ClearType 清晰排版 · 滚屏帧率 +59%" width="100%">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p align="center">
  <a href="https://github.com/suzhe-ai/suzhe-graphite-codex/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/suzhe-ai/suzhe-graphite-codex/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-0071e3"></a>
  <img alt="OpenAI Codex Desktop" src="https://img.shields.io/badge/Codex%20Desktop-Win%20%C2%B7%20macOS%20%C2%B7%20Linux-1d1d1f">
  <img alt="Version 6.2.2" src="https://img.shields.io/badge/version-6.2.2-6e6e73">
  <img alt="5 语种本地化" src="https://img.shields.io/badge/i18n-EN%20%C2%B7%20%E7%AE%80%20%C2%B7%20%E7%B9%81%20%C2%B7%20JA%20%C2%B7%20KO-4c8bf5">
  <img alt="Node.js 22+" src="https://img.shields.io/badge/node-%3E%3D22-3c873a">
  <img alt="深浅双色" src="https://img.shields.io/badge/theme-Dark%20%26%20Light-303030">
  <img alt="零 :has()、blur() 与 .5px 字号" src="https://img.shields.io/badge/CSS-0%20:has()%20%C2%B7%200%20blur()%20%C2%B7%200%20.5px%20font--size-c6613f">
</p>

<h1 align="center">苏哲 Graphite for Codex（suzhe-graphite-codex）</h1>

<p align="center">
  <b>面向 OpenAI Codex 桌面端的中性石墨设计层、零卡顿滚动与 Blink 渲染性能引擎，以及 DirectWrite ClearType 字体校准。</b><br>
  开源项目 <a href="https://github.com/suzhe-ai/suzhe-graphite">suzhe-graphite</a>（Google Antigravity）的姊妹适配版。自带零依赖本地回环 CDP 热注入守护进程（<code>scripts/daemon.mjs</code>）、模块化源码构建与门禁检查、自动化安装/CDP/升级测试、三系统 CI 及一键无损还原——<b>绝不修改 Codex 安装包或 <code>app.asar</code></b>。
</p>

<p align="center">
  <a href="#快速安装">快速安装</a> ·
  <a href="#方式一直接把链接发给-ai-agent-自动安装推荐">AI Agent 一键装</a> ·
  <a href="#为什么选择-suzhe-graphite-codex">核心对比</a> ·
  <a href="#核心工程文档">工程细节</a> ·
  <a href="#多平台支持矩阵">平台矩阵</a> ·
  <a href="#架构与安全保障">架构安全</a> ·
  <a href="#检查更新与升级">升级指南</a> ·
  <a href="#无损卸载">一键还原</a>
</p>

---

<p align="center">
  <img src="docs/compare.png" alt="OpenAI Codex 桌面端深色石墨与暖纸浅色全组件实机展示" width="100%">
  <br><sub>OpenAI Codex 桌面端（完整适配 <code>26.1215 / 26.1216</code>）搭载 <code>suzhe-graphite-codex 6.2.2</code> —— 左：深色石墨（<code>#191919</code> 纯净画布、单行 43px 顶栏、765px 悬浮胶囊输入框、紧凑圆点时间轴、原地变形卡片 A 与纯中性单色提问卡）；右：暖纸浅色（<code>#FAF9F6</code> 画布，覆盖对话、Home Work、设置页、PR Diff 与弹窗的全量对比度与边框校准）。</sub>
</p>

> [!NOTE]
> **独立开源声明**：本项目由 [苏哲 AI](https://suzhe.ai) 维护，与 OpenAI、Anthropic 均无关联。视觉层级与交互质感 1:1 对齐我们已开源的 [`suzhe-graphite`](https://github.com/suzhe-ai/suzhe-graphite)。**全程零第三方字体、零品牌素材、零外发遥测、零本地 SQLite 读取、零私有配置残留。**

## 一眼看懂：关键实测指标

以下性能数据采集自 Windows 11（`1920×1080` 1× 缩放、240Hz 显示器）真实 592 轮 / 2,904 节点超长会话；静态门禁由 `npm run check` 在三系统 CI 自动核验：

| 维度 | 实测结果 | 说明 |
|---|---|---|
| **长会话连续滚轮帧率** | **`86.0 → 137.0 FPS`（`+59.3%`）** | `P95` 帧耗时 `35.5 → 18.0ms`（`-49.3%`），**`>25ms` 明显卡顿 `32 → 1`（`-96.9%`）** |
| **DOM 插入与样式重算** | **全 6 区 `0.0 – 0.4 ms`** | `body 0ms`、`sidebar 0ms`、`mainPane 0ms`、`timeline 0.3ms`、`markdown 0.4ms`、`composer 0ms`（`contain: strict` + 收编 `227` 条 `:has()`，`npm run bench` 可复现） |
| **连续打字热路径** | **`0.03 ms` 重算 · `0.09 ms/键` JS CPU** | 无溢出 `scrollToSelection()` 短路 + 4 桶单派发 `keydown` 复接器（原生监听 `168 → 13`，`-92.3%`）+ `Target.setAutoAttach` 预注 |
| **静态 CSS 硬门禁** | **`0` `:has()` · `0` `blur()` · `0` `.5px` 字号** | `src/css/` 共 7 个模块（构建为 `theme/custom.css`），零 `font-weight: 450`、零注释、括号严格配平、完整保留官方原生状态机 |
| **运行时调度开销** | **`1` Observer + `1` 定时任务** | `src/js/` 共 8 个模块（`theme/custom.js` `241 KB`）挂载于单总线 `_bus`，切后台自动暂停；`0` 后台 SQLite/磁盘遥测轮询 |
| **深浅双色与五语兼容** | **深/浅全校准 · 5 语种（`en` / `zh-CN` / `zh-TW` / `ja` / `ko`）** | 侧栏置顶/归档、点状时间轴、推荐微胶囊与长粘贴防语音误触均采用结构选择器，完整保留 `:dir(rtl)` 右到左语言排版 |
| **自动化质量保障** | **50 项 `node:test` · 三系统 CI** | `build:check`、`lint`（隐私、零注释、五语占位符对齐）、`26.1215` 哈希与零模糊不变量、沙箱安装/卸载、可选 `AGENTS.md` 字节级备份还原、代理环境变量继承、Mock CDP 守护与 SHA-256 ZIP 升级防篡改在 Ubuntu / macOS (`macos-15-intel`) / Windows 并行运行 |

## 为什么选择 suzhe-graphite-codex？

| 场景 / 痛点 | 原版 Codex 桌面端 | `suzhe-graphite-codex 6.2.2` |
|---|---|---|
| **长会话上下滑动卡顿掉帧** | 全局 `:has()` 失效链、重复 `.joined-PsQ4vh` 后代选择器与逐帧 `oklch` 滚屏遮罩导致仅 ~86 FPS 且频繁卡顿 | **深度 Blink 性能引擎 + 分区观察器**：精准清洗全局失效分支（含懒加载样式表），加入 CSS Containment，实测提升至 **137 FPS（卡顿 -96.9%）** |
| **左侧 640px 超长密齿时间轴** | 592 条横杠顶天立地且滚屏时持续触发 transition | **反重力同款紧凑圆点脊柱（`224×20px`）**：`4×4px` 细密圆点、`4×11px` 书签胶囊、暖陶当前点与单层 0ms 悬停预览卡 |
| **双额头顶栏与发送转圈延迟** | 菜单行叠标题栏；底栏模型与权限位差不齐；发送后转圈闪回白圆钮 | **Win/Linux 单行 `43px` 融合顶栏**（macOS 保留红绿灯安全区）、底栏 **`0.0px` 齐平**的白+灰模型与中性 `Full access`、发送瞬间 `0ms` 切红方止停钮 |
| **Windows 1080p 字体发虚发糊** | 半透明叠层、小数权重与 Codex 自带 `font-synthesis: none` 导致中文粗细发虚 | **100% 对齐反重力 ClearType 校准**：不透明纯色承托、全站整数字号、`font-synthesis: weight style`、对齐深色字阶，并独立校准 `:lang(ja)` / `:lang(ko)` 字体栈 |
| **全屏展开输入框与右侧分栏错位** | 展开 `⤢` 后胶囊样式拉扯留出巨型空洞；打开右侧 `Show tabs` 窄栏溢出 | **实时容器宽与展开态感知**：点击 `⤢` 全屏展开或进入 `< 620px` 右侧分栏立即优雅退出胶囊态，文本与按钮零错位、零溢出 |
| **长文粘贴淹没输入框 & 排队卡杂乱** | 粘贴数千行直接撑爆编辑器；排队消息与 `[TIP]` 条视觉割裂 | **防丢字 `.txt` 长粘贴卡片与预览弹窗**（支持任意语言不误启语音）+ 反重力同款石墨排队卡与极简 `[TIP]` 提示条 |
| **手改 `app.asar` 每次更新即失效** | 修改官方包破坏签名且更新后全丢 | **零侵入回环 CDP 守护进程（`127.0.0.1:9335`）**：跨更新稳定生效，自动兼容热重载与休眠唤醒，绝不污染 `127.0.0.1` 本地开发页 |

## 快速安装

**前置要求**：[Node.js 22+](https://nodejs.org/)（仅使用内置 `WebSocket` 与 `fetch`，**无需 `npm install` 任何第三方依赖**）。

### 方式一：直接把链接发给 AI Agent 自动安装（推荐）

把下面这段话直接发给 Codex、Antigravity、Claude Code 或 Cursor：

```text
请帮我为本机 OpenAI Codex 桌面端安装 https://github.com/suzhe-ai/suzhe-graphite-codex ：
1. 克隆或下载仓库后运行 `node scripts/install.mjs --lang zh`。
2. 如果原版 Codex 正在运行（或缩在系统托盘）且未开启 CDP 端口 9335，请提醒我先彻底退出 Codex，再通过桌面「Codex (Graphite)」快捷方式或 `node scripts/launch-codex.mjs --restart` 启动。
3. 严禁修改 Codex 安装包或 app.asar。
```

### 方式二：双击脚本 / 终端一键安装

```sh
git clone https://github.com/suzhe-ai/suzhe-graphite-codex.git
cd suzhe-graphite-codex
```

- **Windows**：直接双击 `install.bat`，或在终端运行 `node scripts/install.mjs --lang zh`。
- **macOS / Linux**：终端运行 `./install.sh` 或 `node scripts/install.mjs --lang zh`。

> [!IMPORTANT]
> **重启不掉回原版的双保险方案（必看）**：
> 反重力每次启动会自己原生打开 `DevToolsActivePort`，而微软商店版 OpenAI Codex 开启了 `app.asar` 完整性与 `NODE_OPTIONS` 熔断锁，必须以 `--remote-debugging-port=9335` 启动才能无损挂皮。`v6.1.0` 通过**双保险**彻底解决重启掉回原版问题：
> 1. **日常零闪烁主入口（Windows 强烈推荐）**：安装器生成的桌面/开始菜单 **`Codex (Graphite)`** 快捷方式已改为**直接指向版本无关的官方 MSIX 别名并锁死官方配置目录**（`%LOCALAPPDATA%\Microsoft\WindowsApps\chatgpt-desktop.exe --user-data-dir="%APPDATA%\Codex\web\Codex" --remote-debugging-port=9335 --remote-debugging-address=127.0.0.1`，彻底去掉 `wscript.exe` 中转且绝不分裂影子目录）。只需**右键「固定到任务栏」替换旧的官方固定图标**——此后每次点击任务栏 **`139ms` 端口就绪、首帧直出石墨皮肤、彻底零二次闪退、与官方纯白 GPT 图标自动合一**（关进托盘后再点系统原版开始菜单也会 0ms 原地唤起已挂皮肤的同一窗口），且微软商店以后每次自动更新 Codex 都**永不失效**。
> 2. **后台零 CPU 自动接管兜底（`autoAdopt: true` 默认开启）**：万一不小心点了旧的开始菜单项、右键目录打开，或 Codex 自己触发了「更新并重启」，后台基于内核 `fs.watch` 的零空闲 CPU 守护进程会自动接管 `90s` 内新拉起的原版进程并切回带皮肤窗口（带 60s 内 3 次 / 5 分钟熔断保护；如需关闭可在 `~/.codex/suzhe-graphite/user/config.json` 设 `"autoAdopt": false` 或加 `--no-auto-adopt`）。
> 3. **首次安装时如果原版 Codex 已打开**：运行 `node scripts/launch-codex.mjs --restart`（或右键系统托盘彻底退出旧原版 Codex 后再点 **`Codex (Graphite)`**）。

### 常用命令行参数

| 命令 | 用途 |
|---|---|
| `node scripts/install.mjs --dry-run --lang zh` | 演练安装路径与端口，**零磁盘写入** |
| `node scripts/install.mjs --with-prompt --lang zh` | 可选：同步安装中文 `prompts/AGENTS.md` 到 `~/.codex/AGENTS.md`（先字节级备份原文件，卸载精确还原；默认不安装） |
| `node scripts/install.mjs --with-prompt --prompt-lang en` | 可选：同步安装英文 `prompts/AGENTS.en.md` 到 `~/.codex/AGENTS.md`（等价 `npm run install-full:en`） |
| `node scripts/install.mjs --port 9444 --lang zh` | 指定自定义本机 CDP 端口（后续升级自动沿用） |
| `node scripts/install.mjs --no-shortcuts --no-autostart` | 仅安装皮肤与守护脚本，不创建快捷方式与开机自启 |
| `node scripts/daemon.mjs --no-auto-adopt` | 禁用原版裸启自动接管（也可在 `config.json` 设 `"autoAdopt": false`） |
| `node scripts/launch-codex.mjs --restart` | 干净重启未开启 CDP 的 Codex 进程并挂载皮肤（自动补全本机代理环境变量与 `127.0.0.1` 回环豁免） |
| `node scripts/launch-codex.mjs --force-restart` | 强制重启已运行的 Codex 并重新热注入皮肤 |
| `node scripts/launch-codex.mjs --dry-run` | 以 JSON 打印解析后的可执行文件、启动参数与代理环境变量（零启动） |
| `node scripts/launch-codex.mjs --exe "<路径>"` | 指定自定义 Codex 可执行文件路径（或设置环境变量 `CODEX_GRAPHITE_EXE`） |

## 核心工程文档

- **架构与热注入机制**：参见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)（守护进程生命周期、`app://-/index.html` 精准隔离、`mtime+size` 缓存、休眠断连自愈与全部 15 个源码模块清单）。
- **视觉规范与字体校准**：参见 [docs/DESIGN.md](docs/DESIGN.md)（深色石墨 `#191919` / 暖纸浅色 `#FAF9F6` 色表、`733px / 765px` 比例对齐、Windows ClearType 与中日韩字体栈）。
- **性能排查与压测方法**：参见 [docs/PERFORMANCE.md](docs/PERFORMANCE.md)（Blink 选择器失效根因、懒加载样式表自愈与 `npm run bench` 复现步骤）。

## 多平台支持矩阵

| 系统平台 | 单行 `43px` 顶栏 | 开机自启与启动器 | 验证状态 |
|---|---|---|---|
| **Windows 11 / 10（x64 / ARM64）** | 单行 `43px` 拖动区 + 停靠三键 | 直连官方 MSIX 别名快捷方式（`chatgpt-desktop.exe`，可固定任务栏合并纯白原版图标、零二次闪退）+ 零 CPU `fs.watch` `autoAdopt` 自动兜底 + Startup 守护自启 | 实机全场景通过（`1920×1080` 1× 与 HiDPI、深浅双色）+ CI |
| **macOS（Apple Silicon / Intel）** | 自动保留原生红绿灯安全区 | `launchctl bootstrap/load` 注册 `LaunchAgent` + `Codex.app` 启动器（继承代理环境） | 三系统 CI（`macos-15-intel`）自动验证，欢迎社区提交 Retina 反馈 |
| **Linux（X11 / Wayland）** | `>= 980px` 启用单行顶栏 / 窄窗优雅回退 | XDG `~/.config/autostart/suzhe-graphite-codex.desktop` + `codex` 多路径探测 | 三系统 CI（`ubuntu-latest`）自动验证，欢迎社区反馈 |

## 架构与安全保障

- **运行时 100% 本地离线**：零外发网络请求、零统计上报、零远端字体/图标、零读取本地 SQLite 或聊天记录文件。
- **严格回环与目标隔离**：`scripts/daemon.mjs` 仅连接 `127.0.0.1` 且只向 `app://-/index.html` 注入，绝不触碰你在本地运行的 `127.0.0.1:*` 开发页面或独立弹窗。
- **零侵入官方程序**：绝不改写 `OpenAI.Codex` MSIX、`app.asar` 或 `webview.asar`，所有文件集中存放于 `~/.codex/suzhe-graphite/`。
- **完整安全策略**：参见 [SECURITY.md](SECURITY.md)。

## 检查更新与升级

皮肤在后台**从不自动联网**。需要检查或升级新版时手动执行：

```sh
node scripts/update.mjs --check --lang zh    # 仅检查版本（零写入）
node scripts/update.mjs --dry-run --lang zh  # 下载并校验 SHA-256 后演练（零写入）
node scripts/update.mjs --lang zh            # 下载、校验 SHA-256、自动备份并覆盖升级
```

也可以直接双击 `update.bat`（Windows）或运行 `./update.sh`（macOS / Linux），支持透传 `--port`、`--with-prompt`、`--prompt-lang en`、`--skip-prompt`、`--no-shortcuts`、`--no-autostart`。

## 无损卸载

一键卸载开机自启、安全停止守护进程、实时还原打开中的 Codex 窗口、清理快捷方式并恢复首次安装前的原始状态（仅在安装时显式传过 `--with-prompt` 才会字节级还原或清理 `~/.codex/AGENTS.md`，默认绝不改动现有规则文件）：

- **Windows**：双击 `uninstall.bat` 或运行 `node scripts/uninstall.mjs --lang zh`
- **macOS / Linux**：运行 `./uninstall.sh` 或 `node scripts/uninstall.mjs --lang zh`

如需恢复指定时间戳的升级前快照，可追加 `--backup <目录>`。

## 仓库目录

```text
suzhe-graphite-codex/
├── .github/workflows/ci.yml     三系统 GitHub Actions 工作流（Ubuntu / macOS / Windows · Node 22）
├── src/
│   ├── manifest.json            确定性模块拼接清单
│   ├── css/                     7 个 CSS 源码模块（深浅双色、零 :has()、零 blur()、零 .5px 字号）
│   └── js/                      8 个 JS 源码模块（5 语种本地化、单 Observer + 单定时器）
├── theme/
│   ├── custom.css               构建后设计层（随仓库提交，零依赖即装即用）
│   ├── custom.js                构建后运行时层（随仓库提交，零依赖即装即用）
│   └── config.recommended.json  默认推荐运行时配置
├── prompts/
│   ├── AGENTS.md                可选配套 Codex 全局协作规则（中文；--with-prompt）
│   └── AGENTS.en.md             可选配套 Codex 全局协作规则（英文；--prompt-lang en）
├── scripts/
│   ├── build.mjs                拼接 src/ → theme/（支持 --check）
│   ├── lint.mjs                 静态硬约束、5 语种一致性、产物同步、链接、换行符与隐私检查
│   ├── daemon.mjs               自研零依赖本地回环 CDP 热注入与 autoAdopt 守护进程
│   ├── launch-codex.mjs         跨平台回环启动器（代理环境变量合成、--restart / --dry-run）
│   ├── install.mjs              自动备份、快捷方式/自启部署、可选双语 AGENTS.md 安装
│   ├── update.mjs               手动 GitHub Release 检查与 SHA-256 校验升级器
│   └── uninstall.mjs            基于 manifest.json 的字节级无损还原与实时清理
├── tests/
│   ├── lifecycle-and-cdp.test.mjs  19 项安装/卸载、AGENTS.md 还原、代理合成、CDP 与升级器单测
│   └── theme-invariants.test.mjs   28 项 CSS/JS 视觉、动效、26.1215 哈希与性能不变量单测
└── tools/perf/bench.mjs         6 区 DOM 插入延迟与零模糊 CDP 压测工具
```

## 交流与社区

| | |
|---|---|
| 官网 | [suzhe.ai](https://suzhe.ai) |
| Telegram 交流群 | [t.me/suzheaichat](https://t.me/suzheaichat) |
| Telegram 官方频道 | [t.me/suzheaichannel](https://t.me/suzheaichannel) |
| Telegram 联系苏哲 | [@RJ_HeatDeath](https://t.me/RJ_HeatDeath) |
| QQ 群 | 1131825420 |

欢迎提交 Issue 与 Pull Request（特别欢迎 macOS、Linux 与 4K 高分屏实机截图反馈）。

## 开源协议

Apache License 2.0 —— 详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
