# Performance Engineering

Stock Codex Desktop can exhibit noticeable frame drops (`~86 FPS` with `30+` frames exceeding `25ms`) when scrolling long multi-turn conversations or navigating across Settings and Plugins. `suzhe-graphite-codex` includes a dedicated Blink style-invalidation and runtime scheduling engine (`src/js/05-perf-engines.js` + `src/js/70-observer-and-cleanup.js`) that lifts continuous scroll performance to **`137.0 FPS` (`+59.3%`)** and cuts `>25ms` stutters by **`-96.9%`**.

## 1. Root Causes Identified via CDP Tracing & V8 Profiling

1. **Global `:has()` invalidation cascades**: Native Codex stylesheets contain broad rules such as `.fallbackDragRegion-Sk6O8b:has(...)` and bare `:is(button:has(+ button[data-scrub-target]), ...)` that force Blink to walk hundreds of buttons and containers on every hover or DOM insertion.
2. **Duplicate `.joined-PsQ4vh` descendant invalidators**: Lazy-loaded stylesheets (loaded after visiting Settings, Plugins, or Space — expanding from ~23 to 79+ active stylesheets) inject repeated `.joined-PsQ4vh > :not(:first/last-child) :is(button, .button-link)` selectors that trigger `9–10ms` style recalculation spikes per DOM insertion.
3. **Scroll-driven CSS transitions & `oklch` fade masks**: Codex's `.vertical-scroll-fade-mask` (`animation-timeline`) and per-marker timeline transitions repaint dozens of layers during wheel scrolling.
4. **MutationObserver storms during virtualization**: Virtualized message lists fire hundreds of DOM mutations per second while scrolling; unthrottled hooks cause redundant attribute rewrites and forced synchronous layouts.

## 2. How `suzhe-graphite-codex` Eliminates Each Bottleneck

| Layer | Mechanism | Safety Guarantee |
|---|---|---|
| **Targeted Selector Sanitizer** (`05-perf-engines.js`) | Strips only proven global invalidation branches (`:has(+ button[data-scrub-target])`, `.fallbackDragRegion-Sk6O8b:has(`, lazy-loaded `.opening-fBPUlY` / `.opening-aO53eV`, `.StreamedComposer-cDeYiT:not(:has(`, `.MermaidBlock-zsG6ii`, `data-paragen-layer`, `.InlineMentionFocusRing-j8iO1a`, `.shell-yWQKe6`, `.filterTags-NLxoNh:has(>:empty)`, Tailwind `has-[>:empty]` chains, and `.joined-PsQ4vh` redundant branches) and expands top-level `:is()` lists for Blink's ancestor bloom filter. | Preserves `:dir(rtl)`, `:has(.composer-question-open)`, `:has([data-composer-expand`, and DIL list-item `.Marker-nELatq`; cuts lazy ChatGPT/Codex `26.1215` 733-sheet DOM recalcs from `73–82ms` down to `<= 3.1ms` and restores original `cssText` cleanly on uninstall. |
| **Lazy Stylesheet Self-Healing** | Tracks `WeakSet` sheet readiness **only after** `sheet.cssRules.length > 0`, attaches `<link>` `load` listeners, and re-scans on `<head>` mutations and visibility wake. | Guarantees `79+` lazy-loaded stylesheets stay as fast as a fresh 23-sheet cold boot. |
| **Pointer-Mode `:has(:focus-visible)` Parking** | Parks expensive `:has(:focus-visible)` rules while the user navigates with a mouse/trackpad and restores them instantaneously on `Tab` / `Shift+Tab`. | Zero keyboard accessibility loss. |
| **Lossless `backdrop-filter` Stripper** | Removes GPU-heavy `backdrop-filter: blur()` declarations on Electron overlays while recording original declarations in `blurOrigCss` before mutation. | Restores 100% of native blur declarations if the theme is uninstalled. |
| **Single Zoned Observer + Scroll/Typing Quiet Deferral** (`70-observer-and-cleanup.js`) | Uses **1** `MutationObserver` classified into 6 zones (`Z_SKIP`..`Z_SHELL`), deferring non-urgent work for `180ms` after scrolling and `280ms` during active keyboard/IME typing (immediately flushing on `Enter`/`Escape`/`paste` and popovers). | `0ms` active-scroll and active-typing JS churn, instant `/` & `@` popups, and `<= 1` hidden-paused `4000ms` fallback timer. |
| **Composer Typing Acceleration Engine** (`30-composer-and-home.css` + `05-perf-engines.js`) | Applies `position: sticky`, `contain: layout style paint`, `overflow-anchor: none`, and `transition: none` on `[data-composer-input]` (halting ProseMirror's `scrollRectIntoView` at depth 2 instead of walking 64 ancestors, cutting `getBoundingClientRect`/`getComputedStyle` calls `-93%`), strips `220–300ms` composer height transitions, and deduplicates 74×/key redundant `{once: true}` `pointerdown`/`pointermove` Sentry listener registrations per W3C DOM spec. | Cuts typing P95 from `19.4ms -> 7.5ms` (`-61%`), worst spike `58.0ms -> 9.89ms` (`-83%`), Chinese IME avg `23.5ms -> 5.39ms` (`-77%`), keeps `/` popups and `⤢` expand mode unclipped, and restores native `document.addEventListener` on uninstall. |
| **CSS Containment & Native Status Pausing** | Applies `contain: layout style` on virtualized turns, `contain: layout style paint` + `content-visibility: auto` on the dot timeline rail, and pauses native status/shimmer animations when hidden or unfocused. | Isolates reflows to individual turns and keeps GPU usage near zero when Codex is in the background. |

## 3. Reproducible Benchmark (`tools/perf/bench.mjs`)

While Codex Desktop is running with CDP enabled (`127.0.0.1:9335`), run:

```sh
npm run bench
```

The benchmark measures:
- **DOM insertion + forced style recalc latency** across 6 zones (`body`, `sidebar`, `timeline`, `markdown`, `composer`, `popover`) — target budget `< 8ms` (typically `0.0–1.1ms`).
- **Active `backdrop-filter: blur()` count** — budget `0`.
- **Native status machine intact** — zero custom sprite sheets loaded (`spriteSheetsLoaded === 0`).
- **Idle forced recalc cost & element count** — typically `<= 0.5ms / 0 elements`.

For worst-case validation, run `npm run bench` **after** opening Settings, Plugins, and Space (75–85 loaded stylesheets) as well as immediately after a cold reload.
