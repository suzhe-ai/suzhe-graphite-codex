  (function initPerfEngines() {
    const perfStats = (window.__cdxPerfStats = {
      focusRulesParked: 0,
      focusMode: "pointer",
      globalInvalidatorsParked: 0,
      rtlRulesParked: 0,
      animTimelineParked: 0,
      backdropBlurStripped: 0,
      isRulesOptimized: 0,
      isRulesSkipped: 0,
      isRulesFailed: 0,
      asyncImagesMarked: 0,
      sheetsScanned: 0,
      dedupedPointerListeners: 0,
      overlayQsCached: 0,
      codeBlockQsCached: 0,
      typingListenersGated: 0,
      txEventsCoalesced: 0,
      scrollSelSkipped: 0,
      heightAnimsSkipped: 0,
      viewTransitionsBypassed: 0,
      getAnimsBypassed: 0,
      platformRulesParked: 0,
      presetRulesParked: 0
    });
    window.__cdSelOpt = perfStats;

    const origStartVT = typeof document.startViewTransition === "function" ? document.startViewTransition : null;
    if (origStartVT) {
      document.startViewTransition = function (arg) {
        perfStats.viewTransitionsBypassed++;
        if (arg && typeof arg === "object" && typeof arg.update === "function") {
          throw new DOMException("Skipped", "InvalidStateError");
        }
        if (typeof arg === "function") {
          let p;
          try {
            p = Promise.resolve(arg());
          } catch (err) {
            p = Promise.reject(err);
          }
          p.catch(() => {});
          return {
            updateCallbackDone: p,
            ready: p,
            finished: p,
            skipTransition() {},
            types: new Set()
          };
        }
        return origStartVT.apply(this, arguments);
      };
    }

    const origElGetAnimations = Element.prototype.getAnimations;
    if (typeof origElGetAnimations === "function") {
      Element.prototype.getAnimations = function (opts) {
        if (
          (!opts || !opts.subtree) &&
          this &&
          this.classList &&
          (this.classList.contains("region-l0nj51") ||
            this.hasAttribute("data-turn-activity-window") ||
            this.hasAttribute("data-radix-menu-content") ||
            this.hasAttribute("data-radix-popover-content") ||
            this.hasAttribute("data-radix-tooltip-content"))
        ) {
          perfStats.getAnimsBypassed++;
          return [];
        }
        return origElGetAnimations.apply(this, arguments);
      };
    }

    const hasFocusVisibleHas = (sel) => {
      let from = 0;
      for (;;) {
        const at = sel.indexOf(":has(", from);
        if (at < 0) return false;
        let depth = 0;
        let end = -1;
        for (let i = at + 4; i < sel.length; i++) {
          if (sel[i] === "(") depth++;
          else if (sel[i] === ")" && --depth === 0) {
            end = i;
            break;
          }
        }
        if (end < 0) return false;
        if (sel.slice(at, end).includes("focus-visible")) return true;
        from = at + 5;
      }
    };

    const PLACEHOLDER = "cd-z{}";
    const NESTED_PLACEHOLDER = "&:is(cd-z){}";
    const getPlaceholder = (container) => (container && container.selectorText ? NESTED_PLACEHOLDER : PLACEHOLDER);
    const MAX_VARIANTS = 24;
    const seenFocusSheets = new WeakSet();
    const seenOptSheets = new WeakSet();
    const focusRecords = [];
    const globalInvRecords = [];
    const rtlRecords = [];
    const presetRecords = [];
    const animTlRecords = [];
    const blurRecords = [];
    const blurOrigCss = new WeakMap();
    const optRecords = [];
    const forcedColorsActive = Boolean(window.matchMedia && window.matchMedia("(forced-colors: active)").matches);
    let mode = "keyboard";

    const stripBareButtonHas = (rule, container) => {
      const sel = rule.selectorText || "";
      if (!/button:has\(\s*[+~]/i.test(sel)) return null;
      let rewritten = sel;
      let cursor = 0;
      for (;;) {
        const at = rewritten.toLowerCase().indexOf(":is(", cursor);
        if (at < 0) break;
        const close = matchParen(rewritten, at + 3);
        if (close < 0) break;
        const inner = rewritten.slice(at + 4, close);
        if (/button:has\(\s*[+~]/i.test(inner)) {
          const keptInner = splitTop(inner).filter((s) => s && !/button:has\(\s*[+~]/i.test(s));
          if (keptInner.length === 1) {
            rewritten = rewritten.slice(0, at) + keptInner[0] + rewritten.slice(close + 1);
            cursor = at + keptInner[0].length;
            continue;
          }
          if (keptInner.length > 1) {
            const rep = `:is(${keptInner.join(", ")})`;
            rewritten = rewritten.slice(0, at) + rep + rewritten.slice(close + 1);
            cursor = at + rep.length;
            continue;
          }
        }
        cursor = close + 1;
      }
      if (rewritten !== sel && !/button:has\(\s*[+~]/i.test(rewritten)) {
        return `${rewritten} { ${rule.style.cssText} }`;
      }
      const kept = splitTop(rewritten).filter((s) => s && !/button:has\(\s*[+~]/i.test(s));
      if (!kept.length) return getPlaceholder(container);
      return `${kept.join(", ")} { ${rule.style.cssText} }`;
    };

    const stripJoinedDescendant = (rule, container) => {
      const sel = rule.selectorText || "";
      const joinedRe = /\.joined-PsQ4vh\s*>\s*(?::not\(:(?:first|last)-child\)\s+|:is\([^)]*\):not\(:(?:first|last)-child\))/i;
      if (!joinedRe.test(sel)) return null;
      const kept = splitTop(sel).filter((s) => s && !joinedRe.test(s));
      if (!kept.length) return getPlaceholder(container);
      return `${kept.join(", ")} { ${rule.style.cssText} }`;
    };

    const stripKnownSafeHasBranch = (rule) => {
      const sel = rule.selectorText || "";
      const parts = splitTop(sel);
      if (parts.length < 2) return null;
      const kept = parts.filter((p) => !p.includes(":has("));
      if (!kept.length || kept.length === parts.length) return null;
      return `${kept.join(", ")} { ${rule.style.cssText} }`;
    };

    const isGlobalHasInvalidator = (sel) => {
      if (!sel) return false;
      if (/\.joined-PsQ4vh\s*>\s*(?::not\(:(?:first|last)-child\)\s+|:is\([^)]*\):not\(:(?:first|last)-child\))/i.test(sel)) return true;
      if (/\.(?:Marker-yc4AoL|Marker-Ej0eAx)\b/.test(sel)) return true;
      if (!sel.includes(":has(")) return false;
      if (/button:has\(\s*[+~]/i.test(sel)) return true;
      if (/data-content-search-turn-key\]:not\(:has\(/.test(sel)) return true;
      if (/fallbackDragRegion-Sk6O8b:has\(/.test(sel)) return true;
      if (/group\\\/thread-scroll-layout\)?:has\(/.test(sel)) return true;
      if (/:has\(\[data-compact-status-slot-clearance\]\)/.test(sel)) return true;
      if (/data-thread-floating-chat-actions\]\)\s+\.thread-scroll-container/.test(sel)) return true;
      if (/data-thread-scroll-footer[^\]]*\]:focus-within/.test(sel)) return true;
      if (/\[data-app-shell-workspace\]:has\(\[data-app-shell-rail-header-divider\]/.test(sel)) return true;
      if (/\[data-app-shell-main-pane\]:has\(\[data-pip-obstacle/.test(sel)) return true;
      if (/\.opening-(?:fBPUlY|aO53eV)(?::has\(|\s+:has\()|data-chatgpt-agent-turn-start/.test(sel)) return true;
      if (/\.toolbar-R3pcIh:has\(button\)\s*~\s*div\s+\.thread-scroll-container/.test(sel)) return true;
      if (/^(?:[^\s,{]+)?(?::not\()?:has\(div:not\(\[role="group"\]\)\)/.test(sel.trim())) return true;
      if (/^&:has\(\s*>\s*:not\(:empty\)\s*\)$/.test(sel.trim())) return true;
      if (/^&:has\(:active\)$/.test(sel.trim())) return true;
      if (/\.ViewControls-Qvy4rg:has\(\s*>\s*\.HeaderShortcuts-bZb9rG/.test(sel)) return true;
      if (/\.PendingHomeComposer-IU69SR:not\(:has\(/.test(sel)) return true;
      if (/data-flight-|Passengers-|data-d-component|data-d-stream-run|data-d-container=|data-d-dividers|data-d-marker|Content-pbFzlL:has\(|mapboxgl-|data-stripe-checkout-dialog/.test(sel)) return true;
      if (/\.group-lJOwIE\s+:where\(span,\s*div\)\):has\(/.test(sel)) return true;
      if (/^body:has\(\.business-nudge-card\)/i.test(sel.trim())) return true;
      if (/space-preview-paper:has\(\s*>\s*div\[inert\]\)/i.test(sel)) return true;
      if (/^&:not\(:has\(button:active\)\)$/i.test(sel.trim()) || /SelectControl-HYlymt.*:not\(:has\(button:active\)\)/.test(sel)) return true;
      if (/:has\(\.composer-question-open\)|:has\(\[data-composer-expand-toggle\]\)|:has\(\[data-composer-expandable\]\)/.test(sel)) return true;
      if (/transcriptContent-l_FOQD:has\(\[data-thread-reading-passage\]\)/.test(sel)) return true;
      if (/footer-A8ZvKV:has\(\[(?:data-thread-composer-backdrop|data-thread-footer-player)\]/.test(sel)) return true;
      if (/printDocument-v_w5Ax/.test(sel)) return true;
      if (/group-has-\\\[\\:disabled\\\]/.test(sel)) return true;
      if (/has-\\\[\\\[data-thread-focus-mode\\\]\\\]/.test(sel)) return true;
      if (/thread-composer-column:has\(\[data-composer-match-home-size\]\)/.test(sel)) return true;
      if (/ComposerLayoutBody-uBBf1A:has\(/.test(sel)) return true;
      if (/(?:DefaultSurface-CzJdYN|HomeDefaultSurface-TqUksh)[^:]*\[data-composer-layout="single-line"\]:has\(/.test(sel)) return true;
      if (/^:where\(\.messaging-root\)/.test(sel.trim())) return true;
      if (/\.MultilineInput-YBUsW7\b.*:has\(/.test(sel)) return true;
      if (/FooterActions-YmzKe5:has\(\[data-dictation-button\]\)/.test(sel)) return true;
      if (/composerHorizontalRules-ykRxKL.*\.ProseMirror.*:has\(/.test(sel)) return true;
      if (/(?:attached-uA8vni|rail-HBgXIR|item-pgg3ON)/.test(sel)) return true;
      if (/^&:has\(\s*>\s*\[data-composer-rail-/.test(sel.trim())) return true;
      if (/^&:not\(:has\(button\)\)$/.test(sel.trim())) return true;
      if (/\[data-floating-navigation-rail-list\]/.test(sel)) return true;
      if (/\[data-virtualized-turn\]:has\(\.exiting-UaExOD/.test(sel)) return true;
      if (/\.Material-oi9n4Q\[data-avatar-overlay-material-variant=/.test(sel)) return true;
      if (/\.label-Dy1QlV:has\(\s*>\s*\[data-viewer-header-collapsed\]\)/.test(sel)) return true;
      if (/\.StreamedComposer-cDeYiT:not\(:has\(/.test(sel)) return true;
      if (/\.(?:MermaidBlock-zsG6ii|MermaidWideBlock-RqYZqT)|data-paragen-layer/.test(sel)) return true;
      if (/\.InlineMentionFocusRing-j8iO1a/.test(sel)) return true;
      if (/\.shell-yWQKe6.*:has\(\.(?:navigation-AqGYXP|viewControls-ty6WO3):empty\)|\.filterTags-NLxoNh:has\(\s*>\s*:empty\)/.test(sel)) return true;
      if (/\.has-\\\[(?:\\>div\\:empty|\\>span\\:empty|\\>\\:first-child\\:empty|\\>\\:nth-child\\\(2\\\)\\:empty|\\\[data-markdown-text-style)/.test(sel)) return true;
      if (
        /shopping-product|vto-product|bank-verification|contact-setup|email-shortcut|paired-messaging|slack-approval|realtime-voice-thread|shop-overlay|homepage-takeover|sites-project-mention|home-composer-centered|home-composer-thread-row|DockedFooter-|sweptChevron-|outgoing-cTXAGH|hoverActions-JZ2s9O|row-_z4Vo0|divider-nxTXf9|interactive-JJMtbj|editor-jMsqTn|content-mUPWP6|shell-yWQKe6|portal-USoYOs|pane-sTypMG|header-LjJHnp|ProseMirror-selectednode|compactMessageBubble-|feedCard-|previewSpace-|Root-MhaajB\[data-css-animations="true"\]:has|Container-qxn8NG|data-business-pricing|data-orbit-|message-bubble|SingleLineFooter-|ComposerModeSurface-|CompactInput-|data-fit-line|paused-v43S9o|data-d-image-loading|data-d-progressive-settled|LoadingSurface-|Trigger-j_CzXe|eventBody-W4_R3X:has\(|PageTemplateThumbnail-vNCuLD|data-composer-surface-variant="inline"|toolbarButton-QocCA7|data-inspector-field-label|sections-k_RIHc\s*>|footer-F4J4X0:has\(|browseApps-HVmN6s\s+:has\(|data-facepile-avatar|spaceMembers-djoYzo:has\(|flatHome-cqAotE\s+\[data-sticky\]|standalone-WBQC54\s+\[data-sticky\]/.test(
          sel
        )
      ) {
        return true;
      }
      if (
        /(?:\.|\\:)(?:group-has-|group-not-has-|peer-has-|peer-not-has-|has-data-\[|not-has-data-\[|has-aria-\[|not-has-aria-\[|has-checked[:\\]|not-has-checked[:\\]|has-disabled[:\\]|not-has-disabled[:\\]|group-\\\[[^\s,{]*\\:has\\\()/.test(
          sel
        )
      ) {
        return true;
      }
      if (
        /(?:(?:\.|\\:)(?:has|not-has)-\\\[|\.\\\[\\&[^\s,{]*\\:has\\\()/.test(sel) &&
        !sel.includes("not-has-\\[button\\]\\:hidden") &&
        !sel.includes("data-app-shell-workspace-layout-toggle") &&
        !/(?:\.|\\:)(?:has|not-has)-\\\[\\>svg/.test(sel)
      ) {
        return true;
      }
      return false;
    };

    const isRtlDocument = () =>
      Boolean(
        (_rootEl && (_rootEl.dir === "rtl" || _rootEl.getAttribute("dir") === "rtl")) ||
          (document.body && document.body.dir === "rtl")
      );

    const curWinType = (_rootEl && _rootEl.getAttribute("data-codex-window-type")) || "";
    const curCodexOs = (_rootEl && _rootEl.getAttribute("data-codex-os")) || "";

    const isDeadPlatformBranch = (part) => {
      if (!part) return false;
      if (
        curWinType === "electron" &&
        /\[data-codex-window-type="(?:browser|extension)"\]/.test(part) &&
        !part.includes('[data-codex-window-type="electron"]')
      ) {
        return true;
      }
      if (
        curCodexOs === "win32" &&
        /\[data-codex-os="(?:darwin|linux)"\]/.test(part) &&
        !part.includes('[data-codex-os="win32"]')
      ) {
        return true;
      }
      if (
        curCodexOs === "darwin" &&
        /\[data-codex-os="(?:win32|linux)"\]/.test(part) &&
        !part.includes('[data-codex-os="darwin"]')
      ) {
        return true;
      }
      return false;
    };

    const isUnusedDirOrForced = (sel) => {
      if (!sel) return false;
      if (!isRtlDocument() && sel.includes(":dir(rtl)")) return true;
      if (!forcedColorsActive && /forced-colors/i.test(sel)) return true;
      if (
        (curWinType === "electron" && (sel.includes('"browser"') || sel.includes('"extension"'))) ||
        (curCodexOs === "win32" && (sel.includes('"darwin"') || sel.includes('"linux"'))) ||
        (curCodexOs === "darwin" && (sel.includes('"win32"') || sel.includes('"linux"')))
      ) {
        const parts = splitTop(sel);
        if (parts.length > 0 && parts.every(isDeadPlatformBranch)) {
          perfStats.platformRulesParked++;
          return true;
        }
      }
      return false;
    };

    const extractAppearancePresets = (sel) => {
      if (!sel || !sel.includes("data-appearance-preset=")) return null;
      const parts = splitTop(sel);
      if (!parts.length) return null;
      const all = [];
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p.includes("data-appearance-preset=") || p.includes(":not([data-appearance-preset")) return null;
        const ms = p.match(/\[data-appearance-preset=["']?([a-z0-9_-]+)["']?\]/gi);
        if (!ms || !ms.length) return null;
        for (let j = 0; j < ms.length; j++) {
          const val = ms[j].replace(/^\[data-appearance-preset=["']?/i, "").replace(/["']?\]$/, "");
          if (val && !all.includes(val)) all.push(val);
        }
      }
      return all.length ? all : null;
    };

    const isScrollAnimTimelineRule = (r) => {
      const sel = r.selectorText || "";
      const txt = (r.style && r.style.cssText) || "";
      const raw = r.cssText || "";
      if (!txt.includes("animation-timeline") && !raw.includes("animation-timeline")) return false;
      return /vertical-scroll-fade-mask|horizontal-scroll-fade-mask|loading-shimmer-mask|FadeListDecoration-|LoadingResultsShimmer-|TableScroller-|clipWindow-kCjn4E|clipContent-MB0qeA|heading-z8hCWE|StickyClipWindow-xQzHFl|StickyClipContent-uKy9dh/.test(sel);
    };

    const hasBackdropBlur = (r) => {
      const st = r.style;
      if (!st) return false;
      const v = st.getPropertyValue("backdrop-filter") || st.getPropertyValue("-webkit-backdrop-filter") || "";
      return /blur\(/i.test(v);
    };

    const pointerText = (rule) => {
      const sel = rule.selectorText || "";
      const kept = splitTop(sel).filter((p) => p && !hasFocusVisibleHas(p));
      if (kept.length > 0 && kept.length < splitTop(sel).length) {
        return `${kept.join(", ")} { ${rule.style.cssText} }`;
      }
      return null;
    };

    const collectFocus = (container) => {
      const rules = container.cssRules;
      if (!rules) return;
      for (let i = 0; i < rules.length; i++) {
        const r = rules[i];
        if (r.selectorText) {
          if (isUnusedDirOrForced(r.selectorText)) {
            rtlRecords.push({ container, original: r.cssText, rule: r, parked: false });
            continue;
          }
          const presets = extractAppearancePresets(r.selectorText);
          if (presets) {
            presetRecords.push({ container, original: r.cssText, rule: r, presets, parked: false });
            continue;
          }
          if (isGlobalHasInvalidator(r.selectorText)) {
            const forceFullPark = /\.(?:Marker-yc4AoL|Marker-Ej0eAx)\b|\[data-floating-navigation-rail-list\]/.test(r.selectorText);
            globalInvRecords.push({
              container,
              original: r.cssText,
              replacement: forceFullPark
                ? getPlaceholder(container)
                : stripBareButtonHas(r, container) ||
                  stripJoinedDescendant(r, container) ||
                  stripKnownSafeHasBranch(r) ||
                  getPlaceholder(container),
              rule: r,
              parked: false
            });
            continue;
          }
          if (isScrollAnimTimelineRule(r)) {
            animTlRecords.push({ container, original: r.cssText, rule: r, parked: false });
            continue;
          }
          if (hasFocusVisibleHas(r.selectorText)) {
            focusRecords.push({ container, original: r.cssText, pointer: pointerText(r), rule: r, state: "keyboard" });
            continue;
          }
          if (hasBackdropBlur(r)) {
            blurOrigCss.set(r, r.cssText);
            blurRecords.push({
              rule: r,
              bf: r.style.getPropertyValue("backdrop-filter"),
              bfPrio: r.style.getPropertyPriority("backdrop-filter"),
              wbf: r.style.getPropertyValue("-webkit-backdrop-filter"),
              wbfPrio: r.style.getPropertyPriority("-webkit-backdrop-filter"),
              stripped: false
            });
          }
        }
        if (r.cssRules && r.cssRules.length) collectFocus(r);
      }
    };

    const swapTo = (rec, text) => {
      const idx = Array.prototype.indexOf.call(rec.container.cssRules, rec.rule);
      if (idx < 0) return false;
      try {
        rec.container.insertRule(text, idx + 1);
        rec.container.deleteRule(idx);
        rec.rule = rec.container.cssRules[idx];
        return true;
      } catch {
        return false;
      }
    };

    const applyFocusRec = (rec) => {
      if (rec.state === mode || !rec.rule) return;
      if (swapTo(rec, mode === "pointer" ? rec.pointer || getPlaceholder(rec.container) : rec.original)) {
        rec.state = mode;
      }
    };

    const setMode = (next) => {
      if (next === mode) return;
      mode = next;
      let parked = 0;
      for (let i = 0; i < focusRecords.length; i++) {
        applyFocusRec(focusRecords[i]);
        if (focusRecords[i].state === "pointer") parked++;
      }
      perfStats.focusRulesParked = parked;
      perfStats.focusMode = next;
      _rootEl.setAttribute("data-cd-input", next);
    };

    const isIdent = (c) => /[A-Za-z0-9_\-\u00a0-\uffff\\]/.test(c);
    const scanTop = (s, onTop) => {
      let depth = 0;
      let quote = "";
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (quote) {
          if (c === "\\") i++;
          else if (c === quote) quote = "";
          continue;
        }
        if (c === "\\") {
          i++;
          continue;
        }
        if (c === '"' || c === "'") quote = c;
        else if (c === "(" || c === "[") depth++;
        else if (c === ")" || c === "]") depth--;
        else if (depth === 0 && onTop(c, i) === false) return;
      }
    };
    const splitTop = (s) => {
      const parts = [];
      let last = 0;
      scanTop(s, (c, i) => {
        if (c === ",") {
          parts.push(s.slice(last, i).trim());
          last = i + 1;
        }
      });
      parts.push(s.slice(last).trim());
      return parts.filter(Boolean);
    };
    const matchParen = (s, open) => {
      let depth = 0;
      let quote = "";
      for (let i = open; i < s.length; i++) {
        const c = s[i];
        if (quote) {
          if (c === "\\") i++;
          else if (c === quote) quote = "";
          continue;
        }
        if (c === "\\") {
          i++;
          continue;
        }
        if (c === '"' || c === "'") quote = c;
        else if (c === "(") depth++;
        else if (c === ")" && --depth === 0) return i;
      }
      return -1;
    };
    const isComplex = (s) => {
      let complex = false;
      scanTop(s.trim(), (c) => {
        if (/[\s>+~]/.test(c)) {
          complex = true;
          return false;
        }
      });
      return complex;
    };
    const LEGACY_PE = /^(before|after|first-line|first-letter)$/i;
    const addSpec = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const cmpSpec = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
    const maxSpec = (list) => list.map(calcSpec).reduce((m, s) => (cmpSpec(s, m) > 0 ? s : m), [0, 0, 0]);
    function calcSpec(s) {
      let r = [0, 0, 0];
      let i = 0;
      const readIdent = () => {
        const start = i;
        while (i < s.length && isIdent(s[i])) i += s[i] === "\\" ? 2 : 1;
        return s.slice(start, i);
      };
      while (i < s.length) {
        const c = s[i];
        if (c === "#") {
          i++;
          readIdent();
          r = addSpec(r, [1, 0, 0]);
        } else if (c === ".") {
          i++;
          readIdent();
          r = addSpec(r, [0, 1, 0]);
        } else if (c === "[") {
          let quote = "";
          for (i++; i < s.length; i++) {
            const ch = s[i];
            if (quote) {
              if (ch === "\\") i++;
              else if (ch === quote) quote = "";
            } else if (ch === '"' || ch === "'") quote = ch;
            else if (ch === "]") break;
          }
          i++;
          r = addSpec(r, [0, 1, 0]);
        } else if (c === ":") {
          const pe = s[i + 1] === ":";
          i += pe ? 2 : 1;
          const name = readIdent().toLowerCase();
          let args = null;
          if (s[i] === "(") {
            const close = matchParen(s, i);
            if (close < 0) throw new Error("paren");
            args = s.slice(i + 1, close);
            i = close + 1;
          }
          if (pe || LEGACY_PE.test(name)) r = addSpec(r, [0, 0, 1]);
          else if (name === "where") void 0;
          else if (name === "is" || name === "not" || name === "has" || name === "matches" || name === "-webkit-any") {
            r = addSpec(r, maxSpec(splitTop(args || "")));
          } else if ((name === "nth-child" || name === "nth-last-child") && args && / of /i.test(args)) {
            r = addSpec(addSpec(r, [0, 1, 0]), maxSpec(splitTop(args.split(/ of /i)[1])));
          } else r = addSpec(r, [0, 1, 0]);
        } else if (c === "*") i++;
        else if (isIdent(c)) {
          readIdent();
          r = addSpec(r, [0, 0, 1]);
        } else i++;
      }
      return r;
    }
    const padSpec = (d) => ":not(#__cd_z)".repeat(d[0]) + ":not(.__cd_z)".repeat(d[1]) + ":not(cd-z)".repeat(d[2]);
    const expandOnce = (sel) => {
      let at = -1;
      scanTop(sel, (c, i) => {
        if (c === ":" && sel[i - 1] !== ":" && /^:is\(/i.test(sel.slice(i, i + 4))) {
          at = i;
          return false;
        }
      });
      if (at < 0) return [sel];
      const open = at + 3;
      const close = matchParen(sel, open);
      if (close < 0) return null;
      const pre = sel.slice(0, at);
      const post = sel.slice(close + 1);
      const args = splitTop(sel.slice(open + 1, close));
      if (!args.length) return null;
      const freeLeft = !pre || /[\s>+~]$/.test(pre);
      const freeRight = !post || /^[\s>+~]/.test(post) || post.startsWith("::");
      const target = maxSpec(args);
      if (args.some(isComplex)) {
        if (!freeLeft) return null;
        if (pre.trim()) {
          if (/[>+~]\s*$/.test(pre)) return null;
          const p = pre.trim();
          if (isComplex(p) || !/^(html|body)(?![\w-])/i.test(p)) return null;
        }
      }
      const out = [];
      for (const arg of args) {
        const s = calcSpec(arg);
        const d = [target[0] - s[0], target[1] - s[1], target[2] - s[2]];
        if (d.some((x) => x < 0)) return null;
        let body = arg;
        if (arg === "*") body = freeLeft && freeRight ? "*" : "";
        else if (!freeLeft && /^[A-Za-z_\-\\*]/.test(arg)) return null;
        if (!body && !pre && !post) body = "*";
        out.push(pre + body + padSpec(d) + post);
      }
      return out;
    };
    const expandAll = (sel) => {
      let list = [sel];
      for (let round = 0; round < 4; round++) {
        const next = [];
        let changed = false;
        for (const s of list) {
          const r = expandOnce(s);
          if (r === null) return null;
          if (r.length !== 1 || r[0] !== s) changed = true;
          next.push(...r);
          if (next.length > MAX_VARIANTS) return null;
        }
        list = next;
        if (!changed) break;
      }
      return list;
    };
    const PE_RE = /::?(before|after|first-line|first-letter|marker|placeholder|selection|backdrop|file-selector-button|-webkit-[\w-]+|highlight\([^)]*\)|part\([^)]*\)|slotted\([^)]*\))/gi;
    const sameMatches = (a, b) => {
      try {
        const x = document.querySelectorAll(a.replace(PE_RE, ""));
        const y = document.querySelectorAll(b.replace(PE_RE, ""));
        if (x.length !== y.length) return false;
        const set = new Set(x);
        for (const el of y) if (!set.has(el)) return false;
        return true;
      } catch {
        return false;
      }
    };

    const optQueue = [];
    const optPending = [];
    let optScheduled = false;
    let optTimer = 0;

    const collectOpt = (container, items) => {
      const rules = container.cssRules;
      if (!rules) return;
      for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        const hasChildren = Boolean(rule.cssRules && rule.cssRules.length);
        if (rule.selectorText && !hasChildren) {
          const sel = rule.selectorText;
          if (!sel.includes("&") && /:is\(/i.test(sel) && !/:is\(\s*:where\(/i.test(sel) && !sel.includes(":has(") && !hasFocusVisibleHas(sel)) {
            items.push([container, rule]);
          }
        }
        if (hasChildren) collectOpt(rule, items);
      }
    };

    const prepareOptRule = (container, rule) => {
      const idx = Array.prototype.indexOf.call(container.cssRules, rule);
      if (idx < 0) return;
      const sel = rule.selectorText;
      const origCss = blurOrigCss.get(rule) || rule.cssText;
      const items = splitTop(sel);
      const outItems = [];
      for (const it of items) {
        let r = null;
        try {
          r = expandAll(it);
        } catch {
          r = null;
        }
        if (!r) {
          perfStats.isRulesSkipped++;
          return;
        }
        outItems.push(...r);
      }
      if (!outItems.length) return;
      const newSel = [...new Set(outItems)].join(", ");
      if (newSel === sel) return;
      if (!sameMatches(sel, newSel)) {
        perfStats.isRulesFailed++;
        return;
      }
      optPending.push({ container, rule, origCss, newCss: `${newSel} { ${rule.style.cssText} }` });
    };

    const commitOptPending = () => {
      for (let i = 0; i < optPending.length; i++) {
        const item = optPending[i];
        const idx = Array.prototype.indexOf.call(item.container.cssRules, item.rule);
        if (idx < 0) continue;
        try {
          item.container.insertRule(item.newCss, idx + 1);
        } catch {
          perfStats.isRulesFailed++;
          continue;
        }
        item.container.deleteRule(idx);
        const nextRule = item.container.cssRules[idx];
        if (nextRule) optRecords.push({ container: item.container, original: item.origCss, rule: nextRule });
        perfStats.isRulesOptimized++;
      }
      optPending.length = 0;
    };

    const runOptSlice = () => {
      optScheduled = false;
      optTimer = 0;
      if (window.__cdxPatchGen && _bus.gen && window.__cdxPatchGen !== _bus.gen) {
        optQueue.length = 0;
        optPending.length = 0;
        return;
      }
      if (
        (typeof _bus.isInteractionQuiet === "function" && _bus.isInteractionQuiet()) ||
        (typeof _bus.isStyleQuiet === "function" && _bus.isStyleQuiet())
      ) {
        optScheduled = true;
        optTimer = window.setTimeout(runOptSlice, 320);
        return;
      }
      const t0 = performance.now();
      while (optQueue.length) {
        if (performance.now() - t0 > 6) break;
        const [container, rule] = optQueue.shift();
        try {
          prepareOptRule(container, rule);
        } catch {}
      }
      if (optQueue.length) {
        scheduleOpt();
        return;
      }
      if (optPending.length) commitOptPending();
    };

    const scheduleOpt = () => {
      if (optScheduled) return;
      optScheduled = true;
      optTimer = window.setTimeout(runOptSlice, 10);
    };

    const hookedLinks = new WeakSet();
    const linkListeners = [];
    let linkDeferTimer = 0;
    const onLinkLoad = () => {
      if (window.__cdxPatchGen !== _bus.gen) return;
      if (
        (typeof _bus.isInteractionQuiet === "function" && _bus.isInteractionQuiet()) ||
        (typeof _bus.isStyleQuiet === "function" && _bus.isStyleQuiet())
      ) {
        if (linkDeferTimer) window.clearTimeout(linkDeferTimer);
        linkDeferTimer = window.setTimeout(() => {
          linkDeferTimer = 0;
          onLinkLoad();
        }, 280);
        return;
      }
      scanSheets();
    };
    const watchStyleLinks = () => {
      const links = document.querySelectorAll('link[rel="stylesheet"]');
      for (let i = 0; i < links.length; i++) {
        const lk = links[i];
        if (hookedLinks.has(lk)) continue;
        hookedLinks.add(lk);
        lk.addEventListener("load", onLinkLoad, { once: true });
        linkListeners.push(lk);
      }
    };

    const syncPresetRecords = () => {
      const curPreset = (_rootEl && _rootEl.getAttribute("data-appearance-preset")) || "";
      let pParked = 0;
      for (let i = 0; i < presetRecords.length; i++) {
        const rec = presetRecords[i];
        const shouldPark = Boolean(curPreset && !rec.presets.includes(curPreset));
        if (shouldPark && !rec.parked) {
          if (swapTo(rec, getPlaceholder(rec.container))) rec.parked = true;
        } else if (!shouldPark && rec.parked) {
          if (swapTo(rec, rec.original)) rec.parked = false;
        }
        if (rec.parked) pParked++;
      }
      perfStats.presetRulesParked = pParked;
    };

    const scanSheets = () => {
      if (window.__cdxPatchGen && _bus.gen && window.__cdxPatchGen !== _bus.gen) return;
      if (typeof _bus.isStyleQuiet === "function" && _bus.isStyleQuiet()) {
        if (linkDeferTimer) window.clearTimeout(linkDeferTimer);
        linkDeferTimer = window.setTimeout(() => {
          linkDeferTimer = 0;
          scanSheets();
        }, 280);
        return;
      }
      watchStyleLinks();
      let addedFocus = false;
      for (let i = 0; i < document.styleSheets.length; i++) {
        const sheet = document.styleSheets[i];
        if (sheet.ownerNode && sheet.ownerNode.id === "suzhe-codex-graphite-style") continue;
        let rulesLen = 0;
        try {
          rulesLen = sheet.cssRules ? sheet.cssRules.length : 0;
        } catch {
          continue;
        }
        if (rulesLen <= 0) continue;
        if (!seenFocusSheets.has(sheet)) {
          try {
            collectFocus(sheet);
            seenFocusSheets.add(sheet);
            addedFocus = true;
            perfStats.sheetsScanned++;
          } catch {}
        }
        if (!seenOptSheets.has(sheet)) {
          try {
            const items = [];
            collectOpt(sheet, items);
            seenOptSheets.add(sheet);
            for (let k = items.length - 1; k >= 0; k--) optQueue.push(items[k]);
          } catch {}
        }
      }
      if (addedFocus) {
        let rtlParked = 0;
        for (let i = 0; i < rtlRecords.length; i++) {
          const rec = rtlRecords[i];
          if (!rec.parked && swapTo(rec, getPlaceholder(rec.container))) rec.parked = true;
          if (rec.parked) rtlParked++;
        }
        perfStats.rtlRulesParked = rtlParked;
        let gParked = 0;
        for (let i = 0; i < globalInvRecords.length; i++) {
          const rec = globalInvRecords[i];
          if (!rec.parked && swapTo(rec, rec.replacement || getPlaceholder(rec.container))) rec.parked = true;
          if (rec.parked) gParked++;
        }
        perfStats.globalInvalidatorsParked = gParked;
        let tlParked = 0;
        for (let i = 0; i < animTlRecords.length; i++) {
          const rec = animTlRecords[i];
          if (!rec.parked && swapTo(rec, getPlaceholder(rec.container))) rec.parked = true;
          if (rec.parked) tlParked++;
        }
        perfStats.animTimelineParked = tlParked;
        let blurDone = 0;
        for (let i = 0; i < blurRecords.length; i++) {
          const rec = blurRecords[i];
          if (!rec.stripped) {
            try {
              rec.rule.style.setProperty("backdrop-filter", "none", "important");
              rec.rule.style.setProperty("-webkit-backdrop-filter", "none", "important");
              rec.stripped = true;
            } catch {}
          }
          if (rec.stripped) blurDone++;
        }
        perfStats.backdropBlurStripped = blurDone;
        let parked = 0;
        for (let i = 0; i < focusRecords.length; i++) {
          applyFocusRec(focusRecords[i]);
          if (focusRecords[i].state === "pointer") parked++;
        }
        perfStats.focusRulesParked = parked;
      }
      syncPresetRecords();
      if (optQueue.length) scheduleOpt();
    };

    const markAsyncImages = (root) => {
      const scope = root && root.nodeType === 1 ? root : document;
      if (scope !== document) {
        if (scope.tagName === "IMG") {
          if (scope.getAttribute("decoding") !== "async" && scope.closest && scope.closest("[data-turn-transcript]")) {
            scope.setAttribute("decoding", "async");
            perfStats.asyncImagesMarked++;
          }
          return;
        }
        if (!scope.querySelectorAll) return;
        const inTranscript = Boolean(scope.closest && scope.closest("[data-turn-transcript]"));
        const sel = inTranscript ? 'img:not([decoding="async"])' : '[data-turn-transcript] img:not([decoding="async"])';
        const imgs = scope.querySelectorAll(sel);
        for (let i = 0; i < imgs.length; i++) {
          imgs[i].setAttribute("decoding", "async");
          perfStats.asyncImagesMarked++;
        }
        return;
      }
      const imgs = document.querySelectorAll('[data-turn-transcript] img:not([decoding="async"])');
      for (let i = 0; i < imgs.length; i++) {
        imgs[i].setAttribute("decoding", "async");
        perfStats.asyncImagesMarked++;
      }
    };

    const onKey = (ev) => {
      if (ev.key === "Tab") setMode("keyboard");
    };
    const onPointer = () => setMode("pointer");

    const origDocAdd = document.addEventListener;
    const origDocRem = document.removeEventListener;
    const origDocQS = Document.prototype.querySelector;
    const origElQS = Element.prototype.querySelector;
    const OVERLAY_QS_SEL = '[role="dialog"][data-state="open"]:not([aria-modal="false"]), [role="menu"][data-state="open"], [role="listbox"][data-state="open"]';
    const CODE_BLOCK_SEL = "[data-composer-code-block]";
    let overlayCacheDirty = true;
    let overlayCacheOpen = false;
    let codeBlockCacheDirty = true;
    let codeBlockCacheHas = false;

    const isOverlayOpenFast = () => {
      if (overlayCacheDirty) {
        overlayCacheOpen = Boolean(origDocQS.call(document, OVERLAY_QS_SEL));
        overlayCacheDirty = false;
      }
      return overlayCacheOpen;
    };
    _bus.isOverlayOpen = isOverlayOpenFast;
    _bus.invalidateOverlayCache = () => {
      overlayCacheDirty = true;
    };
    _bus.invalidateCodeBlockCache = () => {
      codeBlockCacheDirty = true;
    };

    let activePmEd = null;
    const onPmFocusIn = (ev) => {
      const t = ev.target;
      activePmEd = t && t.closest ? t.closest(".ProseMirror[contenteditable='true']") : null;
    };
    const onPmFocusOut = (ev) => {
      if (activePmEd && (ev.target === activePmEd || (ev.target && activePmEd.contains(ev.target)))) {
        activePmEd = null;
      }
    };
    let lastPlainEv = null;
    let lastPlainRes = false;
    const isPlainComposerKey = (ev) => {
      if (!ev) return false;
      if (ev === lastPlainEv) return lastPlainRes;
      let res = false;
      if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        const t = ev.target;
        const inPm = Boolean(
          t &&
            ((activePmEd && (t === activePmEd || activePmEd.contains(t))) ||
              (t.closest && t.closest(".ProseMirror[contenteditable='true']")))
        );
        if (inPm) {
          const k = ev.key || "";
          const c = ev.code || "";
          if (
            k !== "Escape" &&
            k !== "Tab" &&
            k !== "Enter" &&
            k !== "/" &&
            k !== "@" &&
            k !== "$" &&
            k !== ">" &&
            k !== ":" &&
            !k.startsWith("Arrow") &&
            c !== "Enter" &&
            c !== "NumpadEnter" &&
            c !== "Escape" &&
            c !== "Tab" &&
            !c.startsWith("Arrow") &&
            !isOverlayOpenFast()
          ) {
            res = k.length === 1 || k === "Backspace" || k === "Delete" || k === "Process" || Boolean(ev.isComposing);
          }
        }
      }
      lastPlainEv = ev;
      lastPlainRes = res;
      return res;
    };
    _bus.isPlainComposerKey = isPlainComposerKey;

    Document.prototype.querySelector = function (sel) {
      if (sel === OVERLAY_QS_SEL && this === document && !isOverlayOpenFast()) {
        perfStats.overlayQsCached++;
        return null;
      }
      return origDocQS.call(this, sel);
    };
    Element.prototype.querySelector = function (sel) {
      if (sel === CODE_BLOCK_SEL) {
        if (codeBlockCacheDirty) {
          codeBlockCacheHas = Boolean(origElQS.call(this, CODE_BLOCK_SEL));
          codeBlockCacheDirty = false;
        }
        if (!codeBlockCacheHas) {
          perfStats.codeBlockQsCached++;
          return null;
        }
      }
      return origElQS.call(this, sel);
    };

    const unwrapSentryFn = (fn) => {
      let cur = fn;
      for (let i = 0; i < 4 && typeof cur === "function" && typeof cur.__sentry_original__ === "function" && cur.__sentry_original__ !== cur; i++) {
        cur = cur.__sentry_original__;
      }
      return cur;
    };
    const origETAdd = EventTarget.prototype.addEventListener;
    const origETRem = EventTarget.prototype.removeEventListener;
    const rawETAdd = window.__cdxRawETAdd || unwrapSentryFn(origETAdd);
    const rawETRem = window.__cdxRawETRem || unwrapSentryFn(origETRem);
    const prebootActive = Boolean(window.__cdxPrebootActive);
    window.__cdxIsPlainKey = isPlainComposerKey;
    const gatedKdMap = new WeakMap();
    const shouldGateGlobalKd = (target, type, fn) => {
      if (type !== "keydown" || typeof fn !== "function") return false;
      if (target !== window && target !== document) return false;
      if (fn.__cdxInternal) return false;
      return true;
    };
    const parseKdMuxOpts = (opts) => {
      if (opts == null || typeof opts === "boolean") {
        return { capture: Boolean(opts), once: false, simple: true };
      }
      if (typeof opts === "object") {
        if (opts.signal || opts.passive) {
          return { capture: Boolean(opts.capture), once: Boolean(opts.once), simple: false };
        }
        return { capture: Boolean(opts.capture), once: Boolean(opts.once), simple: true };
      }
      return { capture: false, once: false, simple: true };
    };
    const makeMuxBucket = (target, capture) => {
      const bucket = { target, capture, list: [], installed: false, dispatch: null };
      bucket.dispatch = function (ev) {
        if (isPlainComposerKey(ev)) {
          perfStats.typingListenersGated += bucket.list.length;
          return;
        }
        const snap = bucket.list.slice();
        if (!snap.length) return;
        let stoppedImm = false;
        const origStopImm = ev.stopImmediatePropagation;
        const hadOwnStopImm = Object.prototype.hasOwnProperty.call(ev, "stopImmediatePropagation");
        ev.stopImmediatePropagation = function () {
          stoppedImm = true;
          return origStopImm.call(this);
        };
        try {
          for (let i = 0; i < snap.length; i++) {
            if (stoppedImm) break;
            const it = snap[i];
            const idx = bucket.list.indexOf(it);
            if (idx < 0) continue;
            if (it.once) bucket.list.splice(idx, 1);
            try {
              it.raw.call(bucket.target, ev);
            } catch (err) {
              if (typeof reportError === "function") reportError(err);
            }
          }
        } finally {
          if (hadOwnStopImm) ev.stopImmediatePropagation = origStopImm;
          else delete ev.stopImmediatePropagation;
        }
      };
      bucket.dispatch.__cdxInternal = true;
      return bucket;
    };
    const localMuxBuckets = [
      makeMuxBucket(window, true),
      makeMuxBucket(window, false),
      makeMuxBucket(document, true),
      makeMuxBucket(document, false)
    ];
    const pickMuxBucket = (target, capture) => {
      if (target === window) return capture ? localMuxBuckets[0] : localMuxBuckets[1];
      if (target === document) return capture ? localMuxBuckets[2] : localMuxBuckets[3];
      return null;
    };
    const localMuxAdd = (target, origFn, cleanFn, opts) => {
      const p = parseKdMuxOpts(opts);
      if (!p.simple) return false;
      const b = pickMuxBucket(target, p.capture);
      if (!b) return false;
      for (let i = 0; i < b.list.length; i++) {
        if (b.list[i].raw === cleanFn || b.list[i].orig === origFn) return true;
      }
      b.list.push({ orig: origFn, raw: cleanFn, once: p.once });
      if (!b.installed) {
        b.installed = true;
        rawETAdd.call(b.target, "keydown", b.dispatch, b.capture);
      }
      return true;
    };
    const localMuxRem = (target, origFn, cleanFn, opts) => {
      const cap = typeof opts === "boolean" ? opts : Boolean(opts && opts.capture);
      const b = pickMuxBucket(target, cap);
      if (!b) return false;
      let removed = false;
      for (let i = b.list.length - 1; i >= 0; i--) {
        if (b.list[i].orig === origFn || b.list[i].raw === cleanFn) {
          b.list.splice(i, 1);
          removed = true;
        }
      }
      return removed;
    };
    const wrapGlobalKd = (fn) => {
      let w = gatedKdMap.get(fn);
      if (!w) {
        w = function (ev) {
          if (isPlainComposerKey(ev)) {
            perfStats.typingListenersGated++;
            return;
          }
          return fn.call(this, ev);
        };
        gatedKdMap.set(fn, w);
      }
      return w;
    };
    const sentryOverPreboot = Boolean(prebootActive && origETAdd && origETAdd.__sentry_original__);
    if (!prebootActive) {
      EventTarget.prototype.addEventListener = function (type, fn, opts) {
        const cleanFn = unwrapSentryFn(fn);
        if (shouldGateGlobalKd(this, type, cleanFn)) {
          if (localMuxAdd(this, fn, cleanFn, opts)) return;
          return rawETAdd.call(this, type, wrapGlobalKd(cleanFn), opts);
        }
        return rawETAdd.call(this, type, cleanFn, opts);
      };
      EventTarget.prototype.removeEventListener = function (type, fn, opts) {
        const cleanFn = unwrapSentryFn(fn);
        if (type === "keydown" && (this === window || this === document)) {
          localMuxRem(this, fn, cleanFn, opts);
        }
        const w = typeof cleanFn === "function" ? gatedKdMap.get(cleanFn) : null;
        if (w) rawETRem.call(this, type, w, opts);
        if (cleanFn !== fn) rawETRem.call(this, type, cleanFn, opts);
        return origETRem.call(this, type, fn, opts);
      };
    } else if (sentryOverPreboot) {
      EventTarget.prototype.addEventListener = origETAdd.__sentry_original__;
    }

    const activeOncePtr = { pointerdown: new WeakSet(), pointermove: new WeakSet() };
    const wrappedOncePtr = { pointerdown: new WeakMap(), pointermove: new WeakMap() };
    const isOnceCapturePtr = (type, fn, opts) =>
      (type === "pointerdown" || type === "pointermove") &&
      typeof fn === "function" &&
      Boolean(opts && typeof opts === "object" && opts.once && opts.capture);
    document.addEventListener = function (type, fn, opts) {
      if (isOnceCapturePtr(type, fn, opts)) {
        const set = activeOncePtr[type];
        if (set.has(fn)) {
          perfStats.dedupedPointerListeners++;
          return;
        }
        set.add(fn);
        let w = wrappedOncePtr[type].get(fn);
        if (!w) {
          w = function (ev) {
            set.delete(fn);
            return fn.call(this, ev);
          };
          wrappedOncePtr[type].set(fn, w);
        }
        return rawETAdd.call(this, type, w, opts);
      }
      const cleanFn = unwrapSentryFn(fn);
      if (shouldGateGlobalKd(this, type, cleanFn)) {
        if (prebootActive && typeof window.__cdxPrebootMuxAdd === "function") {
          if (window.__cdxPrebootMuxAdd(this, fn, cleanFn, opts)) return;
        } else if (localMuxAdd(this, fn, cleanFn, opts)) {
          return;
        }
        return rawETAdd.call(this, type, wrapGlobalKd(cleanFn), opts);
      }
      return rawETAdd.call(this, type, cleanFn, opts);
    };
    document.removeEventListener = function (type, fn, opts) {
      if ((type === "pointerdown" || type === "pointermove") && typeof fn === "function") {
        activeOncePtr[type].delete(fn);
        const w = wrappedOncePtr[type].get(fn);
        if (w) return rawETRem.call(this, type, w, opts);
      }
      const cleanFn = unwrapSentryFn(fn);
      if (type === "keydown") {
        if (prebootActive && typeof window.__cdxPrebootMuxRem === "function") {
          window.__cdxPrebootMuxRem(this, fn, cleanFn, opts);
        } else {
          localMuxRem(this, fn, cleanFn, opts);
        }
      }
      const gw = typeof cleanFn === "function" ? gatedKdMap.get(cleanFn) : null;
      if (gw) rawETRem.call(this, type, gw, opts);
      if (cleanFn !== fn) rawETRem.call(this, type, cleanFn, opts);
      return origDocRem.call(this, type, fn, opts);
    };

    const appRootEl = document.getElementById("root") || document.body;
    const stopPlainTypingBubble = (ev) => {
      if (ev.type === "input") {
        const t = ev.target;
        if (t && t.closest && t.closest(".ProseMirror[contenteditable='true']") && !isOverlayOpenFast()) {
          ev.stopPropagation();
        }
        return;
      }
      if (isPlainComposerKey(ev)) {
        ev.stopPropagation();
      }
    };
    stopPlainTypingBubble.__cdxInternal = true;
    const onGlobalOverlayInvalidate = () => {
      overlayCacheDirty = true;
    };
    onGlobalOverlayInvalidate.__cdxInternal = true;
    if (appRootEl) {
      rawETAdd.call(appRootEl, "keydown", stopPlainTypingBubble, false);
      rawETAdd.call(appRootEl, "keyup", stopPlainTypingBubble, false);
      rawETAdd.call(appRootEl, "keypress", stopPlainTypingBubble, false);
      rawETAdd.call(appRootEl, "input", stopPlainTypingBubble, false);
    }
    rawETAdd.call(document, "pointerdown", onGlobalOverlayInvalidate, { capture: true, passive: true });
    rawETAdd.call(document, "focusin", onPmFocusIn, { capture: true, passive: true });
    rawETAdd.call(document, "focusout", onPmFocusOut, { capture: true, passive: true });
    onKey.__cdxInternal = true;

    const origElAnimate = Element.prototype.animate;
    if (typeof origElAnimate === "function") {
      Element.prototype.animate = function (keyframes, options) {
        if (
          Array.isArray(keyframes) &&
          keyframes.length === 2 &&
          keyframes[0] &&
          keyframes[1] &&
          "height" in keyframes[0] &&
          "height" in keyframes[1] &&
          Object.keys(keyframes[0]).length === 1 &&
          Object.keys(keyframes[1]).length === 1 &&
          this &&
          ((this.matches &&
            this.matches("[data-composer-body], .AnimateBodyHeight-xUmoaD, .InterpolateBodyHeight-Zv4Pa4")) ||
            (this.closest &&
              this.closest("[data-composer-layout], [data-composer-body], [data-thread-scroll-footer], [data-composer-rail]")))
        ) {
          perfStats.heightAnimsSkipped++;
          const nextOpts = typeof options === "object" && options !== null ? Object.assign({}, options, { duration: 0 }) : 0;
          return origElAnimate.call(this, keyframes, nextOpts);
        }
        return origElAnimate.call(this, keyframes, options);
      };
    }

    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, { capture: true, passive: true });
    _bus.styleHandlers.push(scanSheets);
    _bus.visHandlers.push(scanSheets);
    _bus.slowTicks.push(() => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      if (typeof _bus.isInteractionQuiet === "function" && _bus.isInteractionQuiet()) return;
      scanSheets();
    });
    _bus.markAsyncImages = markAsyncImages;
    const perfBootTimers = [];
    const runBootScan = () => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      if (typeof _bus.isInteractionQuiet === "function" && _bus.isInteractionQuiet()) {
        perfBootTimers.push(window.setTimeout(runBootScan, 300));
        return;
      }
      scanSheets();
    };

    onClean(() => {
      for (let i = 0; i < perfBootTimers.length; i++) window.clearTimeout(perfBootTimers[i]);
      perfBootTimers.length = 0;
      if (linkDeferTimer) window.clearTimeout(linkDeferTimer);
      if (optTimer) window.clearTimeout(optTimer);
      optScheduled = false;
      optQueue.length = 0;
      optPending.length = 0;
      for (let i = 0; i < linkListeners.length; i++) {
        try {
          linkListeners[i].removeEventListener("load", onLinkLoad);
        } catch {}
      }
      linkListeners.length = 0;
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      if (appRootEl) {
        rawETRem.call(appRootEl, "keydown", stopPlainTypingBubble, false);
        rawETRem.call(appRootEl, "keyup", stopPlainTypingBubble, false);
        rawETRem.call(appRootEl, "keypress", stopPlainTypingBubble, false);
        rawETRem.call(appRootEl, "input", stopPlainTypingBubble, false);
      }
      rawETRem.call(document, "pointerdown", onGlobalOverlayInvalidate, true);
      rawETRem.call(document, "focusin", onPmFocusIn, true);
      rawETRem.call(document, "focusout", onPmFocusOut, true);
      activePmEd = null;
      lastPlainEv = null;
      try {
        delete window.__cdxIsPlainKey;
        if (origStartVT) document.startViewTransition = origStartVT;
        if (typeof origElGetAnimations === "function") Element.prototype.getAnimations = origElGetAnimations;
        Document.prototype.querySelector = origDocQS;
        Element.prototype.querySelector = origElQS;
        if (typeof origElAnimate === "function") Element.prototype.animate = origElAnimate;
        if (!prebootActive || sentryOverPreboot) {
          EventTarget.prototype.addEventListener = origETAdd;
          EventTarget.prototype.removeEventListener = origETRem;
        }
        document.addEventListener = origDocAdd;
        document.removeEventListener = origDocRem;
        for (let i = 0; i < localMuxBuckets.length; i++) {
          const b = localMuxBuckets[i];
          if (b.installed) {
            rawETRem.call(b.target, "keydown", b.dispatch, b.capture);
            b.installed = false;
          }
          for (let j = 0; j < b.list.length; j++) {
            const it = b.list[j];
            rawETAdd.call(b.target, "keydown", it.raw, it.once ? { capture: b.capture, once: true } : b.capture);
          }
          b.list.length = 0;
        }
      } catch {}
      setMode("keyboard");
      for (let i = optRecords.length - 1; i >= 0; i--) {
        swapTo(optRecords[i], optRecords[i].original);
      }
      optRecords.length = 0;
      for (let i = blurRecords.length - 1; i >= 0; i--) {
        const rec = blurRecords[i];
        if (!rec.stripped) continue;
        try {
          if (rec.bf) rec.rule.style.setProperty("backdrop-filter", rec.bf, rec.bfPrio || "");
          else rec.rule.style.removeProperty("backdrop-filter");
          if (rec.wbf) rec.rule.style.setProperty("-webkit-backdrop-filter", rec.wbf, rec.wbfPrio || "");
          else rec.rule.style.removeProperty("-webkit-backdrop-filter");
        } catch {}
      }
      blurRecords.length = 0;
      for (let i = animTlRecords.length - 1; i >= 0; i--) {
        if (animTlRecords[i].parked) swapTo(animTlRecords[i], animTlRecords[i].original);
      }
      animTlRecords.length = 0;
      for (let i = rtlRecords.length - 1; i >= 0; i--) {
        if (rtlRecords[i].parked) swapTo(rtlRecords[i], rtlRecords[i].original);
      }
      rtlRecords.length = 0;
      for (let i = presetRecords.length - 1; i >= 0; i--) {
        if (presetRecords[i].parked) swapTo(presetRecords[i], presetRecords[i].original);
      }
      presetRecords.length = 0;
      for (let i = globalInvRecords.length - 1; i >= 0; i--) {
        if (globalInvRecords[i].parked) swapTo(globalInvRecords[i], globalInvRecords[i].original);
      }
      globalInvRecords.length = 0;
      _rootEl.removeAttribute("data-cd-input");
      try {
        delete window.__cdxPerfStats;
        delete window.__cdSelOpt;
      } catch {}
    });

    try {
      scanSheets();
      setMode("pointer");
      markAsyncImages(document);
    } catch {}
    perfBootTimers.push(
      window.setTimeout(runBootScan, 280),
      window.setTimeout(runBootScan, 900),
      window.setTimeout(runBootScan, 2000),
      window.setTimeout(runBootScan, 3500)
    );
  })();
