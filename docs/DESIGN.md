# Design System & Typography Calibration

`suzhe-graphite-codex` brings the exact neutral graphite visual language, spacing geometry, and DirectWrite ClearType clarity of [`suzhe-graphite`](https://github.com/suzhe-ai/suzhe-graphite) to OpenAI Codex Desktop — while preserving Codex's native capabilities (model & reasoning tiers, Fast/Persistent animations, official Usage circle, Projects/Workspaces, Split-Pane Changes, and Interactive Request Cards).

## 1. Dual-Theme Neutral Surface Palette

Hierarchy is created strictly through opaque lightness steps — zero translucent glass blur (`0` active `backdrop-filter: blur()`), zero heavy drop shadows, and zero neon accents.

| Surface Role | Dark Graphite | Warm Paper Light | Usage |
|---|---|---|---|
| **Primary Canvas** (`--cd-surface-0`) | `#191919` | `#FAF9F6` | Main thread background, title bar, Settings canvas |
| **Sidebar / Recessed** (`--cd-surface-1`) | `#1F1F1F` | `#F2F0EA` | Left navigation panel, Settings sidebar, modal preview pane |
| **Dialog / Panel** (`--cd-surface-2`) | `#222222` | `#ECE9E1` | Modals, command menu, search dialog |
| **Elevated Control** (`--cd-surface-3`) | `#303030` | `#FFFFFF` | Floating pill composer, dropdown menus, popovers |
| **Interactive Request Card** | `#242424` | `#FFFFFF` | Structured question cards (`[data-composer-request-card]`) with monochrome `#EFEFEF`/`#191919` primary CTAs |
| **Card Surface** (`--cd-surface-card`) | `#202020` | `#F4F3EE` | Card A step-plan cards, Cloud artifact cards, Queued Messages |
| **User Bubble** (`--cd-surface-bubble`) | `#252525` | `#F0EEE7` | Borderless user prompt bubbles |
| **Code & Diff Surface** (`--cd-surface-code`) | `#1F1F1F` | `#F4F2EC` | Unified single-surface code blocks, inline PR/Diff cards & terminal output |
| **Selection Highlight** (`--cd-selection`) | `rgba(37, 125, 224, 0.35)` | `rgba(37, 125, 224, 0.20)` | Cross-repo crisp blue text selection matching `suzhe-graphite` |
| **Diff Add / Del** (`--cd-diff-add` / `--cd-diff-del`) | `#32D74B` / `#FF4D6A` | `#1E9E3C` / `#CD2054` | High-legibility inline PR/Diff review additions & deletions |
| **Primary Accent** (`--cd-accent`) | `#C6613F` / `#D97757` | `#C6613F` / `#B25232` | Terracotta Send CTA, active switches, Fast Mode lightning, unread dot, timeline active dot |
| **Stop Action** | `#EC5653` | `#DC3C3D` | Crisp squircle Stop button (`■`) |

## 2. Geometry & Proportions (1:1 Antigravity Parity)

- **Title Bar**: Single-row `43px` unified drag region on Windows/Linux (collapsing the duplicate menu strip cleanly into the sidebar top left, widening to `292px` when collapsed so German/French/Russian menu labels never clip). Native macOS traffic-light safe areas remain intact.
- **Left Sidebar**: `14px / 20px` typography at `34px` row height, unified across local workspaces and ChatGPT Cloud archives; hover marquee drift disabled in favor of smooth right-edge fades; top-aligned scrollbar starting cleanly at `y = 43px`.
- **Reading & Composer Column**: `733px` inner reading measure paired with a `765px` floating pill composer (`+16px` symmetric overhang on wide screens). Automatically yields to `100%` standard card layout when the right split-pane opens (`< 620px`) or when the user clicks `⤢` to expand the composer fullscreen.
- **Model & Permissions Footer**: Right-aligned inside a `34px` bottom row (`0.0px` vertical baseline alignment), displaying crisp primary-ink model name (`#F3F3F3` / `#1A1918`), secondary-ink reasoning effort (`#8E8E8E` / `#6B6760`), terracotta Fast/Persistent indicator (`⚡` / `↻` only when active), and calm neutral `Full access` shield.

## 3. Windows 1080p ClearType & Multi-Script Typography

On 96 DPI (`1×`) Windows monitors, Chromium silently degrades DirectWrite LCD subpixel text to muddy grayscale whenever text sits on a translucent layer, a `will-change: transform` layer, or fractional font sizes/weights.

`suzhe-graphite-codex` eliminates every trigger:
1. **Opaque backing & detached fade skirts**: Composer backdrop uses solid `--cd-surface-0` with an independent `::before` fade pseudo-element (`will-change: opacity`, never `transform`).
2. **Zero fractional font sizes & weights**: CI enforces `0` `.5px` `font-size` and `0` `font-weight: 450` declarations, paired with `font-synthesis: weight style` (matching Antigravity Graphite bold/italic weight fidelity on Windows) and `subpixel-antialiased` on Windows (`[data-codex-os="win32"]` & `html[data-cd-os="win"]`), while preserving `-webkit-font-smoothing: antialiased` on macOS Retina (`≥ 1.5dppx`).
3. **Script-aware CJK fallbacks**: Windows includes `Segoe UI Variable`, `Microsoft YaHei UI`, `Yu Gothic UI`, `Meiryo UI`, and `Malgun Gothic`; `html:lang(ja)` and `html:lang(ko)` prioritize native Japanese/Korean sans-serif stacks so kanji/hangul render with native proportions.
4. **Upright CJK italics**: `em` / `i` inside prose uses upright muted ink (`--cd-ink-italic`) to avoid synthetic oblique distortion on CJK glyphs.

## 4. Motion & Micro-Interactions

- **240Hz FLIP Bubble Launch**: Sent user messages glide from the composer's live bounding box with a spring curve (`430ms`), while up to 4 preceding turns smoothly glide upward to make room.
- **Native Codex Status Machine Preservation**: Codex's official status icons (`[data-activity-icon-slot]`, `.icon-cTqExe`, `.pulsing-dot`) and shimmer masks remain intact, with symmetric Dark (`#8C8C8C → #F5F5F5`) and Warm Paper Light (`#7C7870 → #1A1918`) shimmer contrast calibration and automatic background pause when hidden/unfocused.
- **2× Supersampled Comet Ring & Card A In-Place Check-Draw**: Sidebar active loaders and Card A in-progress steps render a `28×28px` conic-gradient arc scaled down via `scale(0.5)` to eliminate 1× aliasing; Card A morphs rows in place without DOM wipes and plays a `180ms` `cd-epitaxy-check-draw` spring when a step transitions to `completed`.
- **Window Visibility, Color-Scheme & Accessibility**: Background/unfocused windows pause infinite animations cleanly without freezing modal entry opacity (`opacity: 1` guaranteed on hidden-window dialogs), `iframe` embeds lock `color-scheme: dark|light` to prevent white scrollbars, and `@media (prefers-reduced-motion: reduce)` disables all decorative motion.
