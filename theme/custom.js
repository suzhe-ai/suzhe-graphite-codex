(function cdxGraphitePatch() {
  const _patchGen = (window.__cdxPatchGen = (window.__cdxPatchGen || 0) + 1);
  if (typeof window.__cdxSelfClean === "function") {
    try {
      window.__cdxSelfClean();
    } catch {}
  }
  if (Array.isArray(window.__cdxCleanupFns)) {
    while (window.__cdxCleanupFns.length) {
      const fn = window.__cdxCleanupFns.pop();
      try {
        fn();
      } catch {}
    }
  }
  document.querySelectorAll(".cd-dot-ind, [data-cd-instant-loading]").forEach((el) => el.remove());
  document.querySelectorAll('[data-cd-native-ic="1"]').forEach((el) => el.removeAttribute("data-cd-native-ic"));
  document.querySelectorAll('[data-cd-dot-host="1"], [data-cd-status-wrap="1"], [data-cd-status-row="1"]').forEach((el) => {
    el.removeAttribute("data-cd-dot-host");
    el.removeAttribute("data-cd-status-wrap");
    el.removeAttribute("data-cd-status-row");
  });

  const _bus = {
    gen: _patchGen,
    cleanups: [],
    slowTicks: [],
    visHandlers: [],
    langHandlers: [],
    styleHandlers: [],
    shellKick: null,
    composerKick: null,
    messageKick: null,
    dividerKick: null,
    railKick: null,
    popoverKick: null,
    beginSwitch: null,
    clearNewDivider: null,
    notifySend: null,
    closePasteModal: null
  };
  const onClean = (fn) => {
    if (typeof fn === "function") _bus.cleanups.push(fn);
  };
  window.__cdxCleanupFns = _bus.cleanups;

  const _rootEl = document.documentElement;
  const _platRaw =
    (navigator.userAgentData && navigator.userAgentData.platform) ||
    navigator.platform ||
    navigator.userAgent ||
    "";
  const _cdOs = /mac/i.test(_platRaw) ? "mac" : /win/i.test(_platRaw) ? "win" : "linux";
  _rootEl.setAttribute("data-cd-os", _cdOs);
  _rootEl.setAttribute("data-cd-codex-graphite", "1");

  let _blurTimer = 0;
  const _syncHidden = () => {
    if (document.hidden) {
      if (_rootEl.getAttribute("data-cd-window-hidden") !== "1") _rootEl.setAttribute("data-cd-window-hidden", "1");
    } else if (_rootEl.hasAttribute("data-cd-window-hidden")) {
      _rootEl.removeAttribute("data-cd-window-hidden");
    }
    for (let i = 0; i < _bus.visHandlers.length; i++) {
      try {
        _bus.visHandlers[i]();
      } catch {}
    }
  };

  const _onWinBlur = () => {
    if (_blurTimer) window.clearTimeout(_blurTimer);
    _blurTimer = window.setTimeout(() => {
      _blurTimer = 0;
      if (!document.hasFocus()) _rootEl.setAttribute("data-cd-win-unfocused", "1");
    }, 12000);
  };

  const _wakeWindow = () => {
    if (_blurTimer) {
      window.clearTimeout(_blurTimer);
      _blurTimer = 0;
    }
    if (_rootEl.hasAttribute("data-cd-win-unfocused")) _rootEl.removeAttribute("data-cd-win-unfocused");
  };

  const _isAttrVisible = (el) => {
    if (!el || !el.isConnected || el.hidden || el.hasAttribute("inert") || el.getAttribute("aria-hidden") === "true") {
      return false;
    }
    if (el.classList && el.classList.contains("hidden")) return false;
    if (el.style && el.style.display === "none") return false;
    return true;
  };
  _bus.isAttrVisible = _isAttrVisible;

  const _isVisible = (el) => Boolean(_isAttrVisible(el) && (el.offsetParent !== null || el.offsetWidth > 0));
  _bus.isVisible = _isVisible;

  const _pickVisibleNode = (list) => {
    if (!list || !list.length) return null;
    if (list.length === 1) return _isAttrVisible(list[0]) ? list[0] : null;
    let firstAttr = null;
    let attrCount = 0;
    for (let i = 0; i < list.length; i++) {
      if (_isAttrVisible(list[i])) {
        if (!firstAttr) firstAttr = list[i];
        attrCount++;
      }
    }
    if (attrCount === 0) return null;
    if (attrCount === 1) return firstAttr;
    for (let i = 0; i < list.length; i++) {
      if (_isAttrVisible(list[i]) && list[i].offsetParent !== null) return list[i];
    }
    return firstAttr;
  };

  _bus.getActiveMainPane = () => {
    const panes = document.querySelectorAll('[data-app-shell-main-pane="true"]');
    return _pickVisibleNode(panes) || panes[0] || null;
  };

  _bus.getActivePage = () => {
    const pages = document.querySelectorAll('[data-app-shell-active-page="true"]');
    const visPage = _pickVisibleNode(pages);
    if (visPage) return visPage;
    const swipePages = document.querySelectorAll("[data-codex-history-swipe-page]");
    const visSwipe = _pickVisibleNode(swipePages);
    if (visSwipe) return visSwipe;
    const tbs = document.querySelectorAll('[data-app-shell-titlebar="true"]');
    const visTb = _pickVisibleNode(tbs);
    if (visTb) {
      const host = visTb.closest("[data-app-shell-active-page]") || visTb.closest('[data-app-shell-main-pane="true"]');
      if (host) return host;
    }
    const panes = document.querySelectorAll('[data-app-shell-main-pane="true"]');
    const visPane = _pickVisibleNode(panes);
    if (visPane) return visPane;
    return document;
  };

  let _oddRO = null;
  let _oddPane = null;
  let _lastOddW = 0;
  const _syncOddWidth = (roEntries) => {
    let w = 0;
    if (Array.isArray(roEntries) && roEntries[0] && roEntries[0].contentRect) {
      w = Math.round(roEntries[0].contentRect.width);
    } else if (_oddPane && _oddPane.isConnected && _isAttrVisible(_oddPane) && _lastOddW > 0) {
      return;
    } else {
      const pane = _bus.getActiveMainPane();
      if (pane && pane !== _oddPane && typeof ResizeObserver === "function") {
        if (_oddRO) _oddRO.disconnect();
        _oddPane = pane;
        _oddRO = new ResizeObserver(_syncOddWidth);
        _oddRO.observe(pane);
      }
      w = pane ? pane.offsetWidth : window.innerWidth;
    }
    const prevW = _lastOddW;
    if (w > 0) _lastOddW = w;
    const isOdd = (w & 1) === 1;
    if (isOdd) {
      if (_rootEl.getAttribute("data-cd-odd-w") !== "1") _rootEl.setAttribute("data-cd-odd-w", "1");
    } else if (_rootEl.hasAttribute("data-cd-odd-w")) {
      _rootEl.removeAttribute("data-cd-odd-w");
    }
    if (Array.isArray(roEntries) && w > 0 && w !== prevW && typeof _bus.composerKick === "function") {
      try {
        _bus.composerKick();
      } catch {}
    }
  };
  _bus.syncOddWidth = _syncOddWidth;

  _bus.fireLangHandlers = () => {
    for (let i = 0; i < _bus.langHandlers.length; i++) {
      try {
        _bus.langHandlers[i]();
      } catch {}
    }
  };

  _syncHidden();
  _syncOddWidth();
  document.addEventListener("visibilitychange", _syncHidden, { passive: true });
  window.addEventListener("blur", _onWinBlur, { passive: true });
  window.addEventListener("focus", _wakeWindow, { passive: true });
  document.addEventListener("pointerenter", _wakeWindow, { passive: true });
  document.addEventListener("pointerdown", _wakeWindow, { capture: true, passive: true });
  window.addEventListener("resize", _syncOddWidth, { passive: true });

  let _cachedQC = null;
  let _qcTriedAt = 0;
  _bus.getQueryClient = () => {
    if (_cachedQC && typeof _cachedQC.getQueryCache === "function") return _cachedQC;
    const now = performance.now();
    if (now - _qcTriedAt < 8000) return null;
    _qcTriedAt = now;
    try {
      const rootEl = document.getElementById("root") || document.body.firstElementChild;
      if (!rootEl) return null;
      const fk = Object.keys(rootEl).find((k) => k.startsWith("__reactContainer") || k.startsWith("__reactFiber"));
      if (!fk) return null;
      const q = [rootEl[fk]];
      let head = 0;
      const seen = new Set();
      let steps = 0;
      while (head < q.length && steps < 2500) {
        const f = q[head++];
        if (!f || seen.has(f)) continue;
        seen.add(f);
        steps++;
        const v = f.memoizedProps && f.memoizedProps.value;
        if (v && typeof v === "object" && typeof v.getQueryCache === "function") {
          _cachedQC = v;
          return v;
        }
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
    } catch {}
    return null;
  };

  const _normLocale = (raw) => {
    const s = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
    if (!s) return "";
    if (s === "zh-tw" || s === "zh-hk" || s === "zh-mo" || s.startsWith("zh-hant")) return "zh-TW";
    if (s.startsWith("zh")) return "zh-CN";
    if (s.startsWith("ja")) return "ja";
    if (s.startsWith("ko")) return "ko";
    if (s.startsWith("en")) return "en";
    return "en";
  };
  _bus.normLocale = _normLocale;

  let _locCache = "";
  let _locCacheAt = 0;
  _bus.invalidateLocale = () => {
    _locCache = "";
    _locCacheAt = 0;
  };
  _bus.getLocale = () => {
    const now = performance.now();
    if (_locCache && now - _locCacheAt < 10000) return _locCache;
    let resolved = "";
    try {
      const qc = _bus.getQueryClient();
      if (qc) {
        const all = qc.getQueryCache().getAll();
        for (let i = 0; i < all.length; i++) {
          const k = all[i].queryKey;
          if (Array.isArray(k) && k[0] === "vscode" && k[1] === "locale-info" && all[i].state && all[i].state.data) {
            const loc = all[i].state.data.ideLocale || all[i].state.data.systemLocale;
            if (loc) {
              resolved = _normLocale(loc);
              break;
            }
          }
        }
      }
    } catch {}
    if (!resolved) {
      if (_rootEl.lang && _rootEl.lang.trim()) resolved = _normLocale(_rootEl.lang);
      else resolved = _normLocale(navigator.language || "en") || "en";
    }
    _locCache = resolved;
    _locCacheAt = now;
    return resolved;
  };

  _bus.getActiveThreadId = () => {
    const active = document.querySelector('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-active="true"]');
    if (active) {
      let tid = active.getAttribute("data-app-action-sidebar-thread-id") || "";
      if (tid.startsWith("local:")) tid = tid.slice(6);
      if (tid) return tid;
    }
    const cloudActive = document.querySelector('[data-sidebar-archive-chatgpt-id][aria-current="page"]');
    if (cloudActive) {
      const cid = cloudActive.getAttribute("data-sidebar-archive-chatgpt-id") || "";
      if (cid) return "cloud:" + cid;
    }
    const activePage = _bus.getActivePage();
    const u = activePage && activePage.querySelector ? activePage.querySelector("[data-response-update-thread]") : null;
    if (u) return u.getAttribute("data-response-update-thread") || "";
    return "";
  };

  const _KNOWN_EXT_RE = /\.(?:txt|md|mdx|log|json|ya?ml|toml|ini|cfg|conf|xml|csv|tsv|mjs|cjs|jsx?|tsx?|py|sh|ps1|bat|sql|css|scss|html?|go|rs|java|c|cpp|h|hpp|rb|php)$/i;
  const _WIN_RES_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
  _bus.deriveTxtFileName = (text, seq) => {
    const rawLines = String(text || "").split(/\r?\n/).slice(0, 20);
    for (let i = 0; i < rawLines.length; i++) {
      const cleaned = rawLines[i]
        .replace(/^[#>*`\-•\d.\s]+/, "")
        .replace(/[*_`~[\]()<>:"/\\|?]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length >= 3) {
        let stem = cleaned.slice(0, 26).trim().replace(/\s+/g, "-").replace(/\.+$/, "");
        if (!stem || _WIN_RES_RE.test(stem)) stem = `pasted-${seq || 1}`;
        if (_KNOWN_EXT_RE.test(stem)) return stem;
        return stem + ".txt";
      }
    }
    return `pasted-${seq || 1}.txt`;
  };

  const _utf8Encoder = typeof TextEncoder === "function" ? new TextEncoder() : null;
  _bus.countLinesFast = (text) => {
    const s = String(text || "");
    let n = 1;
    for (let i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 10) n++;
    }
    return n;
  };
  _bus.fmtBytes = (text) => {
    const s = String(text || "");
    const bytes = _utf8Encoder ? _utf8Encoder.encode(s).length : s.length;
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + " MB";
    if (bytes >= 1024) return (bytes / 1024).toFixed(1) + " KB";
    return bytes + " B";
  };

  onClean(() => {
    if (_blurTimer) window.clearTimeout(_blurTimer);
    if (_oddRO) _oddRO.disconnect();
    _oddRO = null;
    _oddPane = null;
    document.removeEventListener("visibilitychange", _syncHidden);
    window.removeEventListener("blur", _onWinBlur);
    window.removeEventListener("focus", _wakeWindow);
    document.removeEventListener("pointerenter", _wakeWindow);
    document.removeEventListener("pointerdown", _wakeWindow, true);
    window.removeEventListener("resize", _syncOddWidth);
    _rootEl.removeAttribute("data-cd-os");
    _rootEl.removeAttribute("data-cd-odd-w");
    _rootEl.removeAttribute("data-cd-codex-graphite");
    _rootEl.removeAttribute("data-cd-window-hidden");
    _rootEl.removeAttribute("data-cd-win-unfocused");
    try {
      delete window.__cdxCleanupFns;
    } catch {}
  });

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

  (function initShellAndSidebar() {
    let sidebarRO = null;
    let summaryRO = null;
    let menubarRow = null;
    let trackedSidebar = null;
    let trackedSummary = null;
    let lastSidebarW = 0;
    let lastSummaryW = 0;
    let optTimer = 0;
    let pressingRow = null;
    let pressingPointerId = null;
    let pressStartX = 0;
    let pressStartY = 0;
    let suppressClickTarget = null;
    let suppressClickUntil = 0;
    let inInstantPress = false;

    const isPointerInside = (el, ev) => {
      if (!el || !el.isConnected) return false;
      if (ev.clientX !== 0 || ev.clientY !== 0) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          return ev.clientX >= r.left - 2 && ev.clientX <= r.right + 2 && ev.clientY >= r.top - 2 && ev.clientY <= r.bottom + 2;
        }
      }
      return Boolean(ev.target && el.contains && el.contains(ev.target));
    };

    const clearOptOnly = () => {
      if (optTimer) {
        window.clearTimeout(optTimer);
        optTimer = 0;
      }
      document.querySelectorAll('[data-cd-opt-sel="1"], [data-cd-opt-desel="1"]').forEach((el) => {
        el.removeAttribute("data-cd-opt-sel");
        el.removeAttribute("data-cd-opt-desel");
      });
    };

    const clearPressState = () => {
      document.removeEventListener("pointermove", onRowPressMove, true);
      document.removeEventListener("pointerup", onRowPressUp, true);
      document.removeEventListener("pointercancel", onRowPressCancel, true);
      window.removeEventListener("blur", onRowPressCancel);
      if (pressingRow && pressingRow.hasAttribute("data-cd-pressing")) {
        pressingRow.removeAttribute("data-cd-pressing");
      }
      pressingRow = null;
      pressingPointerId = null;
      document.querySelectorAll('[data-cd-pressing="1"]').forEach((el) => el.removeAttribute("data-cd-pressing"));
    };

    const clearOptState = () => {
      clearPressState();
      clearOptOnly();
    };

    const pickVisible = (sel) => {
      const list = document.querySelectorAll(sel);
      for (let i = 0; i < list.length; i++) {
        if (_bus.isAttrVisible(list[i])) return list[i];
      }
      return list[0] || null;
    };

    const syncMenubarRows = () => {
      const mbs = document.querySelectorAll('[data-app-shell-frame] [role="menubar"]');
      let activeRow = null;
      for (let i = 0; i < mbs.length; i++) {
        const mb = mbs[i];
        const frame = mb.closest("[data-app-shell-frame]");
        if (!frame) continue;
        let el = mb.parentElement;
        while (el && el.parentElement && el.parentElement !== frame) {
          el = el.parentElement;
        }
        if (el && el.parentElement === frame) {
          if (el.getAttribute("data-cd-menubar-row") !== "1") {
            el.setAttribute("data-cd-menubar-row", "1");
          }
          if (!activeRow || _bus.isAttrVisible(mb)) activeRow = el;
        }
      }
      return activeRow;
    };

    const syncSidebarWidth = (roEntries) => {
      const sb = trackedSidebar && trackedSidebar.isConnected && _bus.isAttrVisible(trackedSidebar) ? trackedSidebar : pickVisible("aside.app-shell-left-panel");
      const frame = pickVisible("[data-app-shell-frame]");
      const isClosed = frame && frame.getAttribute("data-app-shell-sidebar-open") === "false";
      if (isClosed) {
        if (_rootEl.getAttribute("data-app-shell-sidebar-closed") !== "1") _rootEl.setAttribute("data-app-shell-sidebar-closed", "1");
      } else if (_rootEl.hasAttribute("data-app-shell-sidebar-closed")) {
        _rootEl.removeAttribute("data-app-shell-sidebar-closed");
      }
      let w = lastSidebarW;
      if (Array.isArray(roEntries) && roEntries[0] && roEntries[0].contentRect) {
        const rw = Math.round(roEntries[0].contentRect.width);
        if (rw >= 160 && rw <= 480) {
          w = rw;
          lastSidebarW = rw;
        }
      } else if (!w && sb) {
        w = sb.offsetWidth || 260;
        if (w >= 160 && w <= 480) lastSidebarW = w;
      }
      if (!w) w = 260;
      if (w >= 160 && w <= 480) {
        const val = w + "px";
        const rows = document.querySelectorAll('[data-cd-menubar-row="1"]');
        for (let i = 0; i < rows.length; i++) {
          if (rows[i].style.getPropertyValue("--cd-sidebar-w") !== val) {
            rows[i].style.setProperty("--cd-sidebar-w", val);
          }
        }
        const mainPanes = document.querySelectorAll('[data-app-shell-main-pane="true"]');
        for (let i = 0; i < mainPanes.length; i++) {
          if (mainPanes[i].style.getPropertyValue("--cd-sidebar-w") !== val) {
            mainPanes[i].style.setProperty("--cd-sidebar-w", val);
          }
        }
      }
    };

    const syncSummaryWidth = (roEntries) => {
      const sumEl =
        (trackedSummary && trackedSummary.isConnected && _bus.isAttrVisible(trackedSummary) ? trackedSummary : null) ||
        pickVisible('aside[data-pip-obstacle="thread-summary-panel"]') ||
        pickVisible('[data-app-shell-titlebar="true"] > div.border-s');
      let w = 0;
      if (Array.isArray(roEntries) && roEntries[0] && roEntries[0].contentRect) {
        w = Math.round(roEntries[0].contentRect.width);
      } else if (sumEl && _bus.isAttrVisible(sumEl)) {
        w = Math.round(sumEl.getBoundingClientRect().width || sumEl.offsetWidth || 0);
      }
      const tbs = document.querySelectorAll('[data-app-shell-titlebar="true"]');
      if (w >= 120) {
        lastSummaryW = w;
        const val = w + "px";
        if (_rootEl.getAttribute("data-cd-summary-open") !== "1") {
          _rootEl.setAttribute("data-cd-summary-open", "1");
        }
        for (let i = 0; i < tbs.length; i++) {
          if (tbs[i].style.getPropertyValue("--cd-summary-w") !== val) {
            tbs[i].style.setProperty("--cd-summary-w", val);
          }
        }
      } else {
        lastSummaryW = 0;
        if (_rootEl.hasAttribute("data-cd-summary-open")) {
          _rootEl.removeAttribute("data-cd-summary-open");
        }
        for (let i = 0; i < tbs.length; i++) {
          if (tbs[i].style.getPropertyValue("--cd-summary-w")) {
            tbs[i].style.removeProperty("--cd-summary-w");
          }
        }
      }
    };

    const syncSidebarFooter = () => {
      const root = document.querySelector("[data-sidebar-navigation-root]");
      if (!root) return;
      const prof =
        root.querySelector('button[aria-label="Open profile menu"]') ||
        root.querySelector('.shrink-0.z-20 button[aria-haspopup="menu"]');
      if (!prof) return;
      let cur = prof.parentElement;
      let footer = null;
      while (cur && cur !== root) {
        if (cur.classList && cur.classList.contains("shrink-0") && cur.classList.contains("z-20")) {
          footer = cur;
          break;
        }
        cur = cur.parentElement;
      }
      if (!footer) {
        cur = prof.parentElement;
        while (cur && cur.parentElement && cur.parentElement !== root && !cur.parentElement.classList.contains("contents")) {
          cur = cur.parentElement;
        }
        footer = cur;
      }
      if (footer && footer.getAttribute("data-cd-sb-footer") !== "1") {
        footer.setAttribute("data-cd-sb-footer", "1");
      }
    };

    const spinMarkedRows = new Set();
    const syncSidebarSpinRows = () => {
      const sb = trackedSidebar && trackedSidebar.isConnected ? trackedSidebar : document.querySelector("aside.app-shell-left-panel");
      const nextActive = new Set();
      if (sb) {
        const spinners = sb.querySelectorAll(".LoadingIndicator-w0ICuC, .LoadingIndicator-KBHURR, .LoadingIndicator-LKr2My, .LoadingIndicator-FXNvCq, .LoadingIndicator-IjpGh_, .LoadingIndicator-x_IkIz, .LoadingIndicator-eLPyAx, .LoadingIndicator-xL4_Ck, .LoadingIndicator-POR5MP, .LoadingIndicator-ptsUWg, .LoadingIndicator-X5dJcw, .animate-spin, [data-loading-indicator]");
        for (let i = 0; i < spinners.length; i++) {
          const row = spinners[i].closest("[data-app-action-sidebar-thread-row], [data-sidebar-archive-chatgpt-id]");
          if (row) nextActive.add(row);
        }
      }
      for (const row of [...spinMarkedRows]) {
        if (!row.isConnected || !nextActive.has(row)) {
          if (row.isConnected && row.hasAttribute("data-cd-sb-spin")) row.removeAttribute("data-cd-sb-spin");
          spinMarkedRows.delete(row);
        }
      }
      for (const row of nextActive) {
        if (row.getAttribute("data-cd-sb-spin") !== "1") row.setAttribute("data-cd-sb-spin", "1");
        spinMarkedRows.add(row);
      }
    };

    const syncShell = () => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      const os = _rootEl.getAttribute("data-codex-os") || _rootEl.getAttribute("data-cd-os") || "";
      const row = syncMenubarRows();
      if (row) menubarRow = row;
      const wantSingle = (os === "win32" || os === "win") && Boolean(menubarRow) && window.innerWidth >= 980;
      const wantAttr = wantSingle ? "1" : "0";
      if (_rootEl.getAttribute("data-cd-singlebar") !== wantAttr) {
        _rootEl.setAttribute("data-cd-singlebar", wantAttr);
      }
      const sb = pickVisible("aside.app-shell-left-panel");
      if (sb && sb !== trackedSidebar) {
        if (sidebarRO) sidebarRO.disconnect();
        trackedSidebar = sb;
        if (typeof ResizeObserver === "function") {
          sidebarRO = new ResizeObserver(syncSidebarWidth);
          sidebarRO.observe(sb);
        }
      }
      syncSidebarWidth();
      const sumPanel =
        pickVisible('aside[data-pip-obstacle="thread-summary-panel"]') ||
        pickVisible('[data-app-shell-titlebar="true"] > div.border-s');
      if (sumPanel !== trackedSummary) {
        if (summaryRO) {
          summaryRO.disconnect();
          summaryRO = null;
        }
        trackedSummary = sumPanel || null;
        if (trackedSummary && typeof ResizeObserver === "function") {
          summaryRO = new ResizeObserver(syncSummaryWidth);
          summaryRO.observe(trackedSummary);
        }
      }
      syncSummaryWidth();
      syncSidebarFooter();
      syncSidebarSpinRows();
      syncShadowScrollbars();

      const settingsEl = document.querySelector("[data-settings-panel], [data-settings-panel-slug]");
      const isSettings = Boolean(settingsEl && (typeof _bus.isAttrVisible === "function" ? _bus.isAttrVisible(settingsEl) : settingsEl.offsetWidth > 0));
      if (isSettings) {
        if (_rootEl.getAttribute("data-cd-settings-page") !== "1") _rootEl.setAttribute("data-cd-settings-page", "1");
      } else if (_rootEl.hasAttribute("data-cd-settings-page")) {
        _rootEl.removeAttribute("data-cd-settings-page");
      }

      const activePage = _bus.getActivePage();
      const hasThreadSurface = Boolean(
        activePage &&
          activePage.querySelector &&
          activePage.querySelector("[data-app-action-timeline-scroll], [data-thread-scroll-footer], [data-virtualized-turn]")
      );
      const homeMarker =
        !isSettings && !hasThreadSurface && activePage && activePage.querySelector
          ? activePage.querySelector('.HomeComposer-Qhi6gi, .StreamedComposer-cDeYiT, [style*="--vt-splash-screen-headline"], [data-home-feed-viewport], .dream-home')
          : null;
      const isHome =
        !isSettings &&
        !hasThreadSurface &&
        Boolean(
          (activePage && activePage.getAttribute && activePage.getAttribute("data-rail-home-surface") === "home") ||
            (homeMarker && (typeof _bus.isAttrVisible === "function" ? _bus.isAttrVisible(homeMarker) : true))
        );
      if (isHome) {
        if (_rootEl.getAttribute("data-cd-home-page") !== "1") _rootEl.setAttribute("data-cd-home-page", "1");
      } else if (_rootEl.hasAttribute("data-cd-home-page")) {
        _rootEl.removeAttribute("data-cd-home-page");
      }
      if (typeof _bus.syncOddWidth === "function") _bus.syncOddWidth();

      const activeRow = document.querySelector(
        '[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-active="true"], [data-sidebar-archive-chatgpt-id][aria-current="page"]'
      );
      if (activeRow) {
        const optSel = document.querySelector('[data-cd-opt-sel="1"]');
        if (optSel && optSel === activeRow) clearOptOnly();
      }
    };

    function onRowPressMove(ev) {
      if (!pressingRow) return;
      if (pressingPointerId !== null && ev.pointerId !== undefined && ev.pointerId !== pressingPointerId) return;
      const moved = Math.hypot(ev.clientX - pressStartX, ev.clientY - pressStartY);
      if (moved > 8) {
        clearPressState();
        return;
      }
      if (isPointerInside(pressingRow, ev)) {
        if (pressingRow.getAttribute("data-cd-pressing") !== "1") pressingRow.setAttribute("data-cd-pressing", "1");
      } else if (pressingRow.hasAttribute("data-cd-pressing")) {
        pressingRow.removeAttribute("data-cd-pressing");
      }
    }

    function onRowPressCancel(ev) {
      if (ev && ev.type === "pointercancel" && pressingPointerId !== null && ev.pointerId !== undefined && ev.pointerId !== pressingPointerId) {
        return;
      }
      clearPressState();
    }

    function onRowPressUp(ev) {
      if (!pressingRow) {
        clearPressState();
        return;
      }
      if (pressingPointerId !== null && ev.pointerId !== undefined && ev.pointerId !== pressingPointerId) return;
      const row = pressingRow;
      const commit = ev.button === 0 && isPointerInside(row, ev);
      clearPressState();
      if (!commit || !row.isConnected) {
        if (!commit && row.isConnected) {
          suppressClickTarget = row;
          suppressClickUntil = performance.now() + 400;
        }
        return;
      }

      clearOptOnly();
      const prev = document.querySelector(
        '[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-active="true"], [data-sidebar-archive-chatgpt-id][aria-current="page"]'
      );
      if (prev && prev !== row) prev.setAttribute("data-cd-opt-desel", "1");
      row.setAttribute("data-cd-opt-sel", "1");
      optTimer = window.setTimeout(clearOptOnly, 560);
      if (typeof _bus.beginSwitch === "function") {
        let tid = row.getAttribute("data-app-action-sidebar-thread-id") || "";
        if (tid.startsWith("local:")) tid = tid.slice(6);
        if (!tid) {
          const cid = row.getAttribute("data-sidebar-archive-chatgpt-id") || "";
          if (cid) tid = "cloud:" + cid;
        }
        _bus.beginSwitch(tid);
      }
      suppressClickTarget = row;
      suppressClickUntil = performance.now() + 560;
      if (row.isConnected) {
        const hit = row.querySelector('[data-thread-title-trigger], a[href]') || row;
        inInstantPress = true;
        try {
          hit.click();
        } finally {
          inInstantPress = false;
        }
      }
    }

    const onPointerDown = (ev) => {
      if (inInstantPress || ev.defaultPrevented || ev.button !== 0 || ev.isPrimary === false || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) {
        return;
      }
      const t = ev.target;
      if (!t || !t.closest) return;
      if (t.closest('input, textarea, [contenteditable="true"], [role="menu"], [role="menuitem"]')) return;

      const discBtn = t.closest("[data-turn-disclosure-button]");
      if (discBtn && !discBtn.disabled) {
        suppressClickTarget = discBtn;
        suppressClickUntil = performance.now() + 420;
        inInstantPress = true;
        try {
          discBtn.click();
        } finally {
          inInstantPress = false;
        }
        return;
      }

      const row = t.closest("[data-app-action-sidebar-thread-row], [data-sidebar-archive-chatgpt-id]");
      if (row) {
        const innerBtn = t.closest("button");
        if (innerBtn && innerBtn !== row && !innerBtn.hasAttribute("data-thread-title-trigger")) return;
        if (row.getAttribute("data-app-action-sidebar-thread-active") === "true" || row.getAttribute("aria-current") === "page") return;
        const ae = document.activeElement;
        if (ae && ae.blur && ae.closest && ae.closest("[data-app-shell-main-pane]")) ae.blur();
        clearPressState();
        pressingRow = row;
        pressingPointerId = ev.pointerId !== undefined ? ev.pointerId : null;
        pressStartX = ev.clientX;
        pressStartY = ev.clientY;
        row.setAttribute("data-cd-pressing", "1");
        document.addEventListener("pointermove", onRowPressMove, { capture: true, passive: true });
        document.addEventListener("pointerup", onRowPressUp, { capture: true, passive: true });
        document.addEventListener("pointercancel", onRowPressCancel, { capture: true, passive: true });
        window.addEventListener("blur", onRowPressCancel, { passive: true });
        return;
      }
    };

    const onSuppressDupClick = (ev) => {
      if (inInstantPress) return;
      if (!suppressClickTarget || performance.now() > suppressClickUntil) {
        suppressClickTarget = null;
        return;
      }
      const t = ev.target;
      if (t === suppressClickTarget || (t && suppressClickTarget.contains && suppressClickTarget.contains(t))) {
        suppressClickTarget = null;
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    };

    const onKeyDown = (ev) => {
      if (ev.defaultPrevented || ev.key !== "/" || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing || ev.keyCode === 229) return;
      const ae = document.activeElement;
      if (
        ae &&
        (ae.tagName === "INPUT" ||
          ae.tagName === "TEXTAREA" ||
          ae.isContentEditable ||
          (ae.closest && ae.closest('[contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]')))
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      const eds = document.querySelectorAll('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      for (let i = 0; i < eds.length; i++) {
        if (eds[i].getBoundingClientRect().width > 0) {
          ev.preventDefault();
          eds[i].focus();
          return;
        }
      }
    };

    const onDragOver = (ev) => {
      if (!ev.dataTransfer || !Array.from(ev.dataTransfer.types || []).includes("Files")) return;
      const body = ev.target && ev.target.closest && ev.target.closest("[data-composer-body]");
      if (body && body.getAttribute("data-cd-drag-over") !== "1") body.setAttribute("data-cd-drag-over", "1");
    };

    const onDragClear = (ev) => {
      if (ev.type === "dragleave" && ev.relatedTarget) {
        const body = ev.target && ev.target.closest && ev.target.closest("[data-composer-body]");
        if (body && body.contains(ev.relatedTarget)) return;
      }
      document.querySelectorAll('[data-cd-drag-over="1"]').forEach((el) => el.removeAttribute("data-cd-drag-over"));
    };

    let resizeTimer = 0;
    const onResize = () => {
      if (resizeTimer) return;
      resizeTimer = window.setTimeout(() => {
        resizeTimer = 0;
        if (_bus.gen !== window.__cdxPatchGen) return;
        const frame = document.querySelector("[data-app-shell-frame]");
        if (!frame || frame.getAttribute("data-app-shell-sidebar-open") !== "false") lastSidebarW = 0;
        try {
          syncShell();
        } catch {}
        if (typeof _bus.composerKick === "function") {
          try {
            _bus.composerKick();
          } catch {}
        }
      }, 80);
    };

    onKeyDown.__cdxInternal = true;
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("click", onSuppressDupClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("dragenter", onDragOver, true);
    document.addEventListener("dragleave", onDragClear, true);
    document.addEventListener("drop", onDragClear, true);
    window.addEventListener("resize", onResize, { passive: true });

    _bus.shellKick = syncShell;
    _bus.slowTicks.push(syncShell);
    const bootSync = () => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      try {
        syncShell();
      } catch {}
      if (typeof _bus.composerKick === "function") {
        try {
          _bus.composerKick();
        } catch {}
      }
    };
    const shadowSbHosts = new Set();
    let shadowSbSheet = null;
    const ensureShadowSbSheet = () => {
      if (shadowSbSheet) return shadowSbSheet;
      try {
        const s = new CSSStyleSheet();
        s.replaceSync(
          "[data-code],[data-file-tree-virtualized-scroll]{scrollbar-width:auto !important;scrollbar-color:auto !important;}" +
            "[data-code]::-webkit-scrollbar,[data-file-tree-virtualized-scroll]::-webkit-scrollbar{width:10px !important;height:10px !important;}" +
            "[data-code]::-webkit-scrollbar-track,[data-file-tree-virtualized-scroll]::-webkit-scrollbar-track,[data-code]::-webkit-scrollbar-corner,[data-file-tree-virtualized-scroll]::-webkit-scrollbar-corner{background:transparent !important;}" +
            "[data-code]::-webkit-scrollbar-button,[data-file-tree-virtualized-scroll]::-webkit-scrollbar-button{display:none !important;width:0 !important;height:0 !important;}" +
            "[data-code]::-webkit-scrollbar-thumb,[data-file-tree-virtualized-scroll]::-webkit-scrollbar-thumb{background-color:var(--cd-sb-thumb,rgba(255,255,255,0.14)) !important;border:2px solid transparent !important;background-clip:content-box !important;border-radius:999px !important;}" +
            "[data-code]::-webkit-scrollbar-thumb:hover,[data-file-tree-virtualized-scroll]::-webkit-scrollbar-thumb:hover{background-color:var(--cd-sb-thumb-hover,rgba(255,255,255,0.28)) !important;}"
        );
        shadowSbSheet = s;
      } catch {}
      return shadowSbSheet;
    };
    const syncShadowScrollbars = () => {
      const hosts = document.querySelectorAll("diffs-container, file-tree-container");
      if (!hosts.length) {
        if (shadowSbHosts.size) {
          shadowSbHosts.forEach((h) => {
            if (!h.isConnected) shadowSbHosts.delete(h);
          });
        }
        return;
      }
      const sheet = ensureShadowSbSheet();
      if (!sheet) return;
      for (let i = 0; i < hosts.length; i++) {
        const h = hosts[i];
        const sr = h.shadowRoot;
        if (!sr || !sr.adoptedStyleSheets) continue;
        if (!sr.adoptedStyleSheets.includes(sheet)) {
          try {
            sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, sheet];
            shadowSbHosts.add(h);
          } catch {}
        }
      }
      if (shadowSbHosts.size > hosts.length + 16) {
        shadowSbHosts.forEach((h) => {
          if (!h.isConnected) shadowSbHosts.delete(h);
        });
      }
    };

    const bootTimers = [];

    onClean(() => {
      for (let i = 0; i < bootTimers.length; i++) window.clearTimeout(bootTimers[i]);
      if (sidebarRO) sidebarRO.disconnect();
      if (summaryRO) summaryRO.disconnect();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      if (shadowSbSheet) {
        shadowSbHosts.forEach((h) => {
          try {
            const sr = h.shadowRoot;
            if (sr && sr.adoptedStyleSheets && sr.adoptedStyleSheets.includes(shadowSbSheet)) {
              sr.adoptedStyleSheets = sr.adoptedStyleSheets.filter((s) => s !== shadowSbSheet);
            }
          } catch {}
        });
        shadowSbHosts.clear();
        shadowSbSheet = null;
      }
      spinMarkedRows.clear();
      clearOptState();
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("click", onSuppressDupClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("dragenter", onDragOver, true);
      document.removeEventListener("dragleave", onDragClear, true);
      document.removeEventListener("drop", onDragClear, true);
      window.removeEventListener("resize", onResize);
      document.querySelectorAll('[data-cd-menubar-row="1"]').forEach((el) => {
        el.removeAttribute("data-cd-menubar-row");
        el.style.removeProperty("--cd-sidebar-w");
      });
      document.querySelectorAll('[data-app-shell-main-pane="true"]').forEach((mp) => mp.style.removeProperty("--cd-sidebar-w"));
      document.querySelectorAll('[data-app-shell-titlebar="true"]').forEach((tb) => tb.style.removeProperty("--cd-summary-w"));
      _rootEl.removeAttribute("data-cd-singlebar");
      _rootEl.removeAttribute("data-cd-summary-open");
      _rootEl.removeAttribute("data-cd-home-page");
      _rootEl.removeAttribute("data-cd-settings-page");
      _rootEl.removeAttribute("data-app-shell-sidebar-closed");
      document.querySelectorAll('[data-cd-drag-over="1"], [data-cd-sb-spin="1"], [data-cd-sb-footer="1"]').forEach((el) => {
        el.removeAttribute("data-cd-drag-over");
        el.removeAttribute("data-cd-sb-spin");
        el.removeAttribute("data-cd-sb-footer");
      });
    });

    try {
      syncShell();
    } catch {}
    bootTimers.push(
      window.setTimeout(bootSync, 160),
      window.setTimeout(bootSync, 550),
      window.setTimeout(bootSync, 1400),
      window.setTimeout(bootSync, 2600),
      window.setTimeout(bootSync, 4000)
    );
  })();

  (function initComposerAndPaste() {
    const PASTE_CHAR_MIN = 1200;
    const PASTE_LINE_MIN = 28;
    const docsByKey = new Map();
    let docSeq = 1;
    let activeModal = null;

    const PASTE_I18N = {
      en: {
        lines: "{n} lines",
        title: "{name} ({n} lines · {size})",
        putBack: "Edit in composer",
        copy: "Copy",
        copied: "Copied ✓",
        download: "Download .txt",
        close: "Close",
        sendQueued: "Send pasted text",
        rec: "Recommended"
      },
      "zh-CN": {
        lines: "{n} 行",
        title: "{name}（{n} 行 · {size}）",
        putBack: "放回输入框编辑",
        copy: "复制",
        copied: "已复制 ✓",
        download: "下载 .txt",
        close: "关闭",
        sendQueued: "发送已粘贴内容",
        rec: "推荐"
      },
      "zh-TW": {
        lines: "{n} 行",
        title: "{name}（{n} 行 · {size}）",
        putBack: "放回輸入框編輯",
        copy: "複製",
        copied: "已複製 ✓",
        download: "下載 .txt",
        close: "關閉",
        sendQueued: "傳送已貼上內容",
        rec: "推薦"
      },
      ja: {
        lines: "{n} 行",
        title: "{name}（{n} 行 · {size}）",
        putBack: "入力欄に戻して編集",
        copy: "コピー",
        copied: "コピー済み ✓",
        download: ".txt を保存",
        close: "閉じる",
        sendQueued: "貼り付け内容を送信",
        rec: "推奨"
      },
      ko: {
        lines: "{n}줄",
        title: "{name} ({n}줄 · {size})",
        putBack: "입력창으로 되돌리기",
        copy: "복사",
        copied: "복사됨 ✓",
        download: ".txt 다운로드",
        close: "닫기",
        sendQueued: "붙여넣은 내용 보내기",
        rec: "추천"
      }
    };

    const tr = (key, vars) => {
      const dict = PASTE_I18N[_bus.getLocale()] || PASTE_I18N.en;
      let raw = dict[key] || PASTE_I18N.en[key] || key;
      if (vars && typeof vars === "object") {
        for (const k in vars) raw = raw.replace("{" + k + "}", String(vars[k]));
      }
      return raw;
    };

    const MAX_DOC_BUCKETS = 20;
    const VOICE_BTN_RE = /voice|dictat|语音|語音|音声|음성|sprache|voix|voz|голос/i;
    let skipInternalPaste = false;

    const getBucketKey = () => _bus.getActiveThreadId() || "home";

    const getDocs = (k) => {
      let arr = docsByKey.get(k);
      if (!arr) {
        arr = [];
        docsByKey.set(k, arr);
        while (docsByKey.size > MAX_DOC_BUCKETS) {
          const oldest = docsByKey.keys().next().value;
          if (oldest === k) break;
          docsByKey.delete(oldest);
        }
      }
      return arr;
    };

    const closeModal = () => {
      if (activeModal && activeModal.isConnected) activeModal.remove();
      activeModal = null;
    };
    _bus.closePasteModal = closeModal;

    const insertPlainTextSafely = (ed, text, atEnd) => {
      if (!ed || !text) return false;
      ed.focus();
      const beforeLen = (ed.textContent || "").length;
      try {
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          const targetNode = atEnd ? ed.lastElementChild || ed : ed.firstElementChild || ed;
          range.selectNodeContents(targetNode);
          range.collapse(!atEnd);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        if (document.execCommand("insertText", false, text) && (ed.textContent || "").length > beforeLen) {
          return true;
        }
      } catch {}
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", text);
        skipInternalPaste = true;
        try {
          ed.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
        } finally {
          skipInternalPaste = false;
        }
        if ((ed.textContent || "").length > beforeLen) return true;
      } catch {}
      return false;
    };

    const openDocModal = (bucketKey, doc, body) => {
      closeModal();
      const backdrop = document.createElement("div");
      backdrop.className = "cd-txt-modal-backdrop";
      backdrop.setAttribute("data-cdx-ui", "1");

      const modal = document.createElement("div");
      modal.className = "cd-txt-modal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");

      const hd = document.createElement("div");
      hd.className = "cd-txt-modal-hd";
      const title = document.createElement("div");
      title.className = "cd-txt-modal-title";
      title.textContent = tr("title", { name: doc.fileName, n: doc.lines, size: doc.size });
      hd.appendChild(title);

      const pre = document.createElement("pre");
      pre.className = "cd-txt-modal-pre";
      pre.textContent = doc.text;

      const ft = document.createElement("div");
      ft.className = "cd-txt-modal-ft";

      const btnPutBack = document.createElement("button");
      btnPutBack.type = "button";
      btnPutBack.className = "cd-txt-modal-btn";
      btnPutBack.textContent = tr("putBack");
      btnPutBack.addEventListener("click", () => {
        const ed = body.querySelector('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
        if (!insertPlainTextSafely(ed, doc.text, true)) return;
        const arr = getDocs(bucketKey);
        const idx = arr.indexOf(doc);
        if (idx >= 0) arr.splice(idx, 1);
        closeModal();
        renderPasteTray(body);
      });

      const btnCopy = document.createElement("button");
      btnCopy.type = "button";
      btnCopy.className = "cd-txt-modal-btn";
      btnCopy.textContent = tr("copy");
      btnCopy.addEventListener("click", () => {
        navigator.clipboard.writeText(doc.text).catch(() => {});
        btnCopy.textContent = tr("copied");
        window.setTimeout(() => {
          if (btnCopy.isConnected) btnCopy.textContent = tr("copy");
        }, 1200);
      });

      const btnDl = document.createElement("button");
      btnDl.type = "button";
      btnDl.className = "cd-txt-modal-btn";
      btnDl.textContent = tr("download");
      btnDl.addEventListener("click", () => {
        const blob = new Blob([doc.text], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = doc.fileName;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      });

      const btnClose = document.createElement("button");
      btnClose.type = "button";
      btnClose.className = "cd-txt-modal-btn cd-txt-modal-btn-primary";
      btnClose.textContent = tr("close");
      btnClose.addEventListener("click", closeModal);

      ft.append(btnPutBack, btnCopy, btnDl, btnClose);
      modal.append(hd, pre, ft);
      backdrop.appendChild(modal);
      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) closeModal();
      });
      document.body.appendChild(backdrop);
      activeModal = backdrop;
    };

    const syncPasteSendBtn = (body, hasDocs) => {
      if (!body || !body.isConnected) return;
      const existing = body.querySelector(".cd-paste-queue-send-btn");
      if (!hasDocs) {
        if (existing) existing.remove();
        return;
      }
      const actions =
        body.querySelector('[data-cd-comp-actions="1"]') ||
        body.querySelector('[data-composer-trailing-controls] [class*="FooterActions-"]') ||
        body.querySelector("[data-composer-trailing-controls]");
      if (!actions) return;
      let btn = existing;
      if (btn && btn.parentElement !== actions) {
        btn.remove();
        btn = null;
      }
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cd-paste-queue-send-btn";
        btn.setAttribute("data-cdx-ui", "1");
        btn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (flushing) return;
          const docs = docsByKey.get(getBucketKey());
          if (!docs || !docs.length) {
            renderPasteTray(body);
            return;
          }
          flushing = true;
          const inserted = flushPasteDocsIntoEditor(body);
          requestAnimationFrame(() => {
            flushing = false;
            if (inserted) clickSendWhenReady(body, 0);
          });
        });
        actions.appendChild(btn);
      }
      const lbl = tr("sendQueued");
      if (btn.getAttribute("aria-label") !== lbl) {
        btn.setAttribute("aria-label", lbl);
        btn.setAttribute("title", lbl);
      }
    };

    const renderPasteTray = (body) => {
      if (!body || !body.isConnected) return;
      const bucketKey = getBucketKey();
      const docs = docsByKey.get(bucketKey) || [];
      const isPill = body.getAttribute("data-cd-comp-mode") === "pill";
      const rows = body.querySelector(":scope > [data-composer-rows]");
      const host = isPill && rows ? rows : body;
      const other = host === body ? rows : body;
      if (other) {
        const stale = other.querySelector(":scope > .cd-paste-tray");
        if (stale) stale.remove();
      }
      let tray = host.querySelector(":scope > .cd-paste-tray");
      if (!docs.length) {
        if (tray) tray.remove();
        if (body.hasAttribute("data-cd-paste-ready")) body.removeAttribute("data-cd-paste-ready");
        syncPasteSendBtn(body, false);
        return;
      }
      if (body.getAttribute("data-cd-paste-ready") !== "1") body.setAttribute("data-cd-paste-ready", "1");
      syncPasteSendBtn(body, true);
      if (!tray) {
        tray = document.createElement("div");
        tray.className = "cd-paste-tray";
        tray.setAttribute("data-cdx-ui", "1");
        host.insertBefore(tray, host.firstChild);
      }
      const sig = docs.map((d) => d.id).join(",") + "|" + _bus.getLocale();
      if (tray.getAttribute("data-cd-sig") === sig) return;
      tray.setAttribute("data-cd-sig", sig);
      tray.innerHTML = "";
      for (let i = 0; i < docs.length; i++) {
        const doc = docs[i];
        const tile = document.createElement("div");
        tile.className = "cd-paste-doc-tile";
        tile.setAttribute("role", "button");
        tile.setAttribute("tabindex", "0");
        const top = document.createElement("div");
        top.className = "cd-paste-tile-top";
        const badge = document.createElement("span");
        badge.className = "cd-paste-tile-badge";
        badge.textContent = "TXT";
        const ln = document.createElement("span");
        ln.className = "cd-paste-tile-lines";
        ln.textContent = `${tr("lines", { n: doc.lines })} · ${doc.size}`;
        top.append(badge, ln);

        const bd = document.createElement("div");
        bd.className = "cd-paste-tile-body";
        const nm = document.createElement("div");
        nm.className = "cd-paste-tile-name";
        nm.textContent = doc.fileName;
        const sp = document.createElement("span");
        sp.textContent = doc.preview;
        bd.append(nm, sp);

        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "cd-paste-tile-rm";
        rm.textContent = "×";
        rm.addEventListener("click", (ev) => {
          ev.stopPropagation();
          const arr = getDocs(bucketKey);
          const idx = arr.indexOf(doc);
          if (idx >= 0) arr.splice(idx, 1);
          renderPasteTray(body);
        });

        tile.addEventListener("click", () => openDocModal(bucketKey, doc, body));
        tile.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openDocModal(bucketKey, doc, body);
          }
        });
        tile.append(top, bd, rm);
        tray.appendChild(tile);
      }
    };

    const clearPillMarks = (body) => {
      body.removeAttribute("data-cd-comp-mode");
      body.removeAttribute("data-cd-comp-perm");
      body.removeAttribute("data-cd-has-att");
      const root = body.closest && body.closest("[data-composer-layout]");
      if (root) root.removeAttribute("data-cd-comp-root");
      body
        .querySelectorAll(
          "[data-cd-comp-input-slot],[data-cd-comp-controls-slot],[data-cd-comp-leading],[data-cd-comp-leading-parent],[data-cd-comp-trailing-wrap],[data-cd-comp-trailing-inner],[data-cd-comp-actions],[data-cd-comp-meta-right]"
        )
        .forEach((el) => {
          el.removeAttribute("data-cd-comp-input-slot");
          el.removeAttribute("data-cd-comp-controls-slot");
          el.removeAttribute("data-cd-comp-leading");
          el.removeAttribute("data-cd-comp-leading-parent");
          el.removeAttribute("data-cd-comp-trailing-wrap");
          el.removeAttribute("data-cd-comp-trailing-inner");
          el.removeAttribute("data-cd-comp-actions");
          el.removeAttribute("data-cd-comp-meta-right");
        });
    };

    const setAttrIf = (el, k, v) => {
      if (el && el.getAttribute(k) !== v) el.setAttribute(k, v);
    };

    const REC_PREFIX_RE =
      /^\s*(?:\(\s*Recommended\s*\)|（\s*推荐\s*）|\(\s*推荐\s*\)|（\s*推薦\s*）|\(\s*推薦\s*\)|\(\s*推奨\s*\)|（\s*推奨\s*）|\(\s*추천\s*\))\s*/i;

    const findRecLeaf = (root) => {
      if (!root) return null;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let n = walker.nextNode();
      while (n) {
        const val = n.nodeValue || "";
        if (val.trim()) {
          const p = n.parentElement;
          if (p && p.tagName !== "KBD" && !p.hasAttribute("data-shortcut-badge") && !p.classList.contains("cd-ask-rec-pill")) {
            return REC_PREFIX_RE.test(val) ? p : null;
          }
        }
        n = walker.nextNode();
      }
      return null;
    };

    const upgradeRequestCardOptions = (card) => {
      if (!card || !card.querySelectorAll) return;
      const opts = card.querySelectorAll('[role="radio"], [role="option"], [role="checkbox"], [data-request-input-option]');
      const recLabel = tr("rec");
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        const existingPill = opt.querySelector(".cd-ask-rec-pill");
        if (existingPill) {
          if (existingPill.textContent !== recLabel) existingPill.textContent = recLabel;
          continue;
        }
        const leaf = findRecLeaf(opt);
        if (!leaf || leaf.childElementCount > 0) continue;
        const raw = leaf.textContent || "";
        const stripped = raw.replace(REC_PREFIX_RE, "");
        if (!stripped || stripped === raw) continue;
        leaf.setAttribute("data-cd-orig-rec-text", raw);
        leaf.textContent = stripped;
        const pill = document.createElement("span");
        pill.className = "cd-ask-rec-pill";
        pill.setAttribute("data-cdx-ui", "1");
        pill.textContent = recLabel;
        leaf.appendChild(pill);
      }
    };

    const syncRequestCardWriteIn = (card, forceClear) => {
      if (!card || !card.isConnected) return;
      if (forceClear) {
        if (card.hasAttribute("data-cd-writein-active")) card.removeAttribute("data-cd-writein-active");
        return;
      }
      const inputs = card.querySelectorAll('input[type="text"], textarea');
      let active = false;
      const ae = document.activeElement;
      for (let i = 0; i < inputs.length; i++) {
        const inp = inputs[i];
        if (inp === ae || Boolean((inp.value || "").trim())) {
          active = true;
          break;
        }
      }
      if (active) setAttrIf(card, "data-cd-writein-active", "1");
      else if (card.hasAttribute("data-cd-writein-active")) card.removeAttribute("data-cd-writein-active");
    };

    const syncNavPreviewPopovers = () => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      const previews = document.querySelectorAll("[data-thread-user-message-navigation-tooltip-preview]");
      for (let i = 0; i < previews.length; i++) {
        const pop = previews[i].closest('[data-slot="popover-content"], [data-radix-popper-content-wrapper] > div');
        if (pop) setAttrIf(pop, "data-cd-nav-preview-pop", "1");
      }
      const sumPops = document.querySelectorAll('[data-pip-obstacle="thread-summary-panel-popover"]');
      for (let i = 0; i < sumPops.length; i++) {
        const pop = sumPops[i].closest('[data-slot="popover-content"], [data-radix-popper-content-wrapper] > div');
        if (pop) setAttrIf(pop, "data-cd-summary-pop", "1");
      }
      const reqCards = document.querySelectorAll("[data-composer-request-card]");
      for (let i = 0; i < reqCards.length; i++) {
        const card = reqCards[i];
        const isQ = Boolean(
          card.closest(".composer-question-open") ||
            card.querySelector('[data-request-input-dismiss], [role="radiogroup"], [role="radio"]')
        );
        if (isQ) setAttrIf(card, "data-cd-ask-card", "1");
        else if (card.hasAttribute("data-cd-ask-card")) card.removeAttribute("data-cd-ask-card");
        upgradeRequestCardOptions(card);
        syncRequestCardWriteIn(card, false);
      }
      const menus = document.querySelectorAll("[data-radix-menu-content]");
      for (let i = 0; i < menus.length; i++) {
        const m = menus[i];
        if (m.querySelector("input")) setAttrIf(m, "data-cd-search-menu", "1");
        else if (m.hasAttribute("data-cd-search-menu")) m.removeAttribute("data-cd-search-menu");
        if (m.hasAttribute("data-cd-lift-pill")) m.removeAttribute("data-cd-lift-pill");
      }
    };

    const patchedComposerEditors = new WeakMap();
    const activeComposerPatches = new Set();

    const findComposerFiberHandles = (ed) => {
      if (!ed || !ed.parentElement) return null;
      let cur = ed.parentElement;
      for (let hop = 0; hop < 4 && cur; hop++, cur = cur.parentElement) {
        const fk = Object.keys(cur).find((k) => k.startsWith("__reactFiber"));
        if (!fk) continue;
        let f = cur[fk];
        let cc = null;
        let view = null;
        let hookBox = null;
        for (let i = 0; i < 160 && f; i++, f = f.return) {
          const p = f.memoizedProps;
          if (!view && p && p.composerController && p.composerController.view && p.composerController.view.dom === ed) {
            cc = p.composerController;
            view = cc.view;
          }
          if (!hookBox && p && typeof p.onDocumentChange === "function") {
            let s = f.memoizedState;
            for (let j = 0; j < 45 && s; j++, s = s.next) {
              const mv = s.memoizedState;
              if (mv && typeof mv === "object" && "impl" in mv && typeof mv.impl === "function" && mv.impl.length === 2) {
                hookBox = mv;
                break;
              }
            }
          }
          if (view && hookBox) break;
        }
        if (view || hookBox) return { cc, view, hookBox };
      }
      return null;
    };

    const unpatchComposerEntry = (entry) => {
      if (!entry || entry.cleaned) return;
      entry.cleaned = true;
      entry.flush();
      if (entry.scrollRaf) {
        cancelAnimationFrame(entry.scrollRaf);
        entry.scrollRaf = 0;
      }
      if (entry.cc && entry.origRequestSubmitWhenReady) {
        try {
          if (entry.hadOwnReqSubmit) entry.cc.requestSubmitWhenReady = entry.origRequestSubmitWhenReady;
          else delete entry.cc.requestSubmitWhenReady;
        } catch {}
      }
      if (entry.emitter && entry.origEmitterEmit) {
        try {
          if (entry.hadOwnEmitterEmit) entry.emitter.emit = entry.origEmitterEmit;
          else delete entry.emitter.emit;
        } catch {}
      }
      if (entry.txTarget) {
        try {
          if (entry.hadOwnTxDispatch) entry.txTarget.dispatchEvent = entry.origTxDispatch;
          else delete entry.txTarget.dispatchEvent;
        } catch {}
      }
      if (entry.view && entry.origScrollToSel) {
        try {
          entry.view.scrollToSelection = entry.origScrollToSel;
        } catch {}
      }
      if (entry.hookBox && entry.latestImpl) {
        try {
          Object.defineProperty(entry.hookBox, "impl", {
            configurable: true,
            enumerable: true,
            writable: true,
            value: entry.latestImpl
          });
        } catch {}
      }
      if (entry.ed && entry.onFocusOut) {
        entry.ed.removeEventListener("focusout", entry.onFocusOut);
      }
      if (entry.ed && entry.onFocusIn) {
        entry.ed.removeEventListener("focusin", entry.onFocusIn);
      }
      if (entry.ed && entry.onCompositionEnd) {
        entry.ed.removeEventListener("compositionend", entry.onCompositionEnd);
      }
      if (entry.ed && entry.onBeforeInput) {
        entry.ed.removeEventListener("beforeinput", entry.onBeforeInput);
      }
      activeComposerPatches.delete(entry);
    };

    const isPlainTxContinuation = (ev, view, ed, sugPlugin, dictPlugin) => {
      try {
        if (!ev || !ev.transaction || !ev.previousState || !view || view.isDestroyed || !view.state) return false;
        const tr = ev.transaction;
        const prev = ev.previousState;
        const next = view.state;
        if (!tr.docChanged) {
          if (!tr.selectionSet || !tr.selection || !tr.selection.empty || tr.getMeta("pointer")) return false;
          if (sugPlugin) {
            const ps = sugPlugin.getState(prev);
            const ns = sugPlugin.getState(next);
            if ((ps && ps.active) || (ns && ns.active)) return false;
          }
          if (dictPlugin && (dictPlugin.getState(prev) || dictPlugin.getState(next))) return false;
          const prevEmpty = prev.doc.content.size <= 2 && !(prev.doc.textContent || "").trim();
          return !prevEmpty;
        }
        if (
          tr.getMeta("paste") ||
          tr.getMeta("uiEvent") === "paste" ||
          tr.getMeta("uiEvent") === "drop" ||
          tr.getMeta("history$") ||
          tr.getMeta("addToHistory") === false
        ) {
          return false;
        }
        const prevEmpty = prev.doc.content.size <= 2 && !(prev.doc.textContent || "").trim();
        const nextEmpty = next.doc.content.size <= 2 && !(next.doc.textContent || "").trim();
        if (prevEmpty || nextEmpty) return false;
        if (sugPlugin) {
          const ps = sugPlugin.getState(prev);
          const ns = sugPlugin.getState(next);
          if ((ps && ps.active) || (ns && ns.active)) return false;
        } else if (ed && ed.getAttribute("aria-controls")) {
          return false;
        }
        if (dictPlugin && (dictPlugin.getState(prev) || dictPlugin.getState(next))) return false;
        if (prev.doc.childCount !== next.doc.childCount) return false;
        if (!tr.steps || tr.steps.length !== 1) return false;
        const step = tr.steps[0];
        if (!step || typeof step.from !== "number" || typeof step.to !== "number" || !step.slice) return false;
        const sl = step.slice;
        if (sl.openStart !== 0 || sl.openEnd !== 0 || sl.content.childCount > 1) return false;
        if (sl.content.childCount === 1) {
          const fc = sl.content.firstChild;
          if (!fc || !fc.isText) return false;
          const txt = fc.text || "";
          if (txt.length > 64 || /[/@$>`:\r\n#]/.test(txt)) return false;
        }
        if (step.to > step.from) {
          if (step.to - step.from > 64) return false;
          let hasSpecial = false;
          prev.doc.nodesBetween(step.from, step.to, (node) => {
            if ((node.isAtom && !node.isText) || (node.marks && node.marks.length > 0)) {
              hasSpecial = true;
              return false;
            }
          });
          if (hasSpecial) return false;
        }
        const safePos = Math.min(Math.max(0, step.from), next.doc.content.size);
        const $pos = next.doc.resolve(safePos);
        if ($pos && $pos.parent && $pos.parent.type && $pos.parent.type.name === "code_block") return false;
        return true;
      } catch {
        return false;
      }
    };

    let sendTimer = 0;
    let stopTimer = 0;
    const clearStoppingMark = () => {
      if (stopTimer) {
        window.clearTimeout(stopTimer);
        stopTimer = 0;
      }
      document.querySelectorAll('[data-cd-stopping="1"]').forEach((el) => el.removeAttribute("data-cd-stopping"));
    };
    const markStopping = (body) => {
      if (!body || !body.isConnected) return;
      clearStoppingMark();
      body.setAttribute("data-cd-stopping", "1");
      const page = body.closest && body.closest("[data-app-shell-active-page], [data-app-shell-main-pane]");
      if (page) page.setAttribute("data-cd-stopping", "1");
      stopTimer = window.setTimeout(() => {
        stopTimer = 0;
        clearStoppingMark();
      }, 6000);
    };
    let pulseTimer = 0;
    const pulseSendButton = (body) => {
      if (!body || !body.isConnected) return;
      const btn = body.querySelector(
        'button.size-token-button-composer, button[aria-label="Send"], button[aria-label="发送"], button.bg-composer-primary'
      );
      if (!btn) return;
      if (pulseTimer) window.clearTimeout(pulseTimer);
      btn.setAttribute("data-cd-send-pulse", "1");
      pulseTimer = window.setTimeout(() => {
        pulseTimer = 0;
        if (btn.isConnected) btn.removeAttribute("data-cd-send-pulse");
      }, 160);
    };
    const clearSendingMark = (clearOpt) => {
      if (sendTimer) {
        window.clearTimeout(sendTimer);
        sendTimer = 0;
      }
      if (pulseTimer) {
        window.clearTimeout(pulseTimer);
        pulseTimer = 0;
      }
      document.querySelectorAll('[data-cd-send-pulse="1"]').forEach((el) => el.removeAttribute("data-cd-send-pulse"));
      document.querySelectorAll('[data-cd-sending="1"]').forEach((el) => el.removeAttribute("data-cd-sending"));
      if (clearOpt && typeof _bus.clearOptimisticBubble === "function") _bus.clearOptimisticBubble();
    };
    const markSending = (body) => {
      if (!body || !body.isConnected) return;
      clearStoppingMark();
      clearSendingMark();
      pulseSendButton(body);
      body.setAttribute("data-cd-sending", "1");
      const inHome = Boolean(body.closest && body.closest(".HomeComposer-Qhi6gi, .StreamedComposer-cDeYiT"));
      sendTimer = window.setTimeout(() => {
        sendTimer = 0;
        if (body.isConnected) body.removeAttribute("data-cd-sending");
      }, inHome ? 5000 : 1600);
    };
    const syncSendingState = (body) => {
      if (!body) return;
      if (body.getAttribute("data-cd-stopping") === "1") {
        const hasStop = Boolean(
          body.querySelector('button[aria-label="Stop"], button[aria-label="停止"], button[aria-label*="stop" i], button.bg-neutral-solid')
        );
        if (!hasStop) clearStoppingMark();
      }
      if (body.getAttribute("data-cd-sending") !== "1") return;
      const ed = body.querySelector('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      const hasText = Boolean(ed && (ed.textContent || "").trim());
      if (!hasText && !body.querySelector("[data-visible-attachments]")) clearSendingMark();
    };
    _bus.clearStopping = clearStoppingMark;
    _bus.clearSendingIfEmpty = () => {
      document.querySelectorAll('[data-composer-body][data-cd-sending="1"]').forEach((b) => syncSendingState(b));
    };

    const patchCodexComposer = (ed) => {
      if (!ed || !ed.isConnected || patchedComposerEditors.has(ed)) return;
      const handles = findComposerFiberHandles(ed);
      if (!handles) return;
      const { cc, view, hookBox } = handles;
      const entry = {
        ed,
        cc: cc || null,
        view,
        hookBox,
        origScrollToSel: null,
        latestImpl: null,
        txTarget: null,
        origTxDispatch: null,
        hadOwnTxDispatch: false,
        origRequestSubmitWhenReady: null,
        hadOwnReqSubmit: false,
        emitter: null,
        origEmitterEmit: null,
        hadOwnEmitterEmit: false,
        scrollRaf: 0,
        timer: 0,
        pending: null,
        txTimer: 0,
        pendingTxEv: null,
        scrolledOnce: false,
        lastDocChildren: view && view.state && view.state.doc ? view.state.doc.childCount : 0,
        cleaned: false,
        flushDoc: () => {},
        flushTx: () => {},
        flush: () => {},
        onFocusIn: null,
        onFocusOut: null,
        onCompositionEnd: null,
        onBeforeInput: null
      };

      const hasComposerOverflow = (dom) => {
        let cur = dom;
        for (let i = 0; i < 5 && cur && cur.nodeType === 1; i++, cur = cur.parentElement) {
          if (cur.scrollHeight > cur.clientHeight + 2 || cur.scrollWidth > cur.clientWidth + 2) return true;
          if (cur.hasAttribute("data-composer-body") || cur.hasAttribute("data-composer-layout")) break;
        }
        return false;
      };

      if (view && typeof view.scrollToSelection === "function") {
        const origScroll = view.scrollToSelection;
        entry.origScrollToSel = origScroll;
        view.scrollToSelection = function () {
          const self = this;
          const docChildren = self && self.state && self.state.doc ? self.state.doc.childCount : 0;
          if (entry.scrolledOnce && docChildren === entry.lastDocChildren && self && self.dom && !hasComposerOverflow(self.dom)) {
            if (window.__cdxPerfStats) window.__cdxPerfStats.scrollSelSkipped++;
            return;
          }
          entry.lastDocChildren = docChildren;
          if (entry.scrollRaf) return;
          entry.scrollRaf = requestAnimationFrame(() => {
            entry.scrollRaf = 0;
            if (self && !self.isDestroyed && self.dom && self.dom.isConnected) {
              entry.scrolledOnce = true;
              try {
                origScroll.call(self);
              } catch {}
            }
          });
        };
        entry.onFocusIn = () => {
          entry.scrolledOnce = false;
        };
        ed.addEventListener("focusin", entry.onFocusIn, { passive: true });
      }

      if (view && view.state && Array.isArray(view.state.plugins)) {
        const plugins = view.state.plugins;
        const txPlugin = plugins.find((p) => p && p.key === "transactionEventPlugin$");
        const txState = txPlugin && txPlugin.getState(view.state);
        const txTarget = txState && txState.eventTarget;
        if (txTarget && typeof txTarget.dispatchEvent === "function") {
          const sugPlugin = plugins.find((p) => p && p.key === "composer-suggestion-ui$") || null;
          const dictPlugin = plugins.find((p) => p && p.key === "composerDictation$") || null;
          entry.txTarget = txTarget;
          entry.hadOwnTxDispatch = Object.prototype.hasOwnProperty.call(txTarget, "dispatchEvent");
          entry.origTxDispatch = txTarget.dispatchEvent;
          const flushTx = () => {
            if (!entry.txTimer) return;
            window.clearTimeout(entry.txTimer);
            entry.txTimer = 0;
            const pendingEv = entry.pendingTxEv;
            entry.pendingTxEv = null;
            if (!pendingEv || view.isDestroyed) return;
            if (entry.cc && entry.cc.pendingSubmit) return;
            if (pendingEv.transaction && view.state && pendingEv.transaction.doc && pendingEv.transaction.doc !== view.state.doc) return;
            try {
              entry.origTxDispatch.call(txTarget, pendingEv);
            } catch {}
          };
          entry.flushTx = flushTx;
          txTarget.dispatchEvent = function (ev) {
            if (ev && ev.transaction && ev.transaction.docChanged && view && !view.isDestroyed && view.state && view.state.doc) {
              const d = view.state.doc;
              if (d.content && d.content.size <= 2 && !(d.textContent || "").trim()) {
                const sb = ed.closest && ed.closest('[data-composer-body][data-cd-sending="1"]');
                if (sb && !sb.querySelector("[data-visible-attachments]")) clearSendingMark();
              }
            }
            const hasPendingSubmit = Boolean(entry.cc && entry.cc.pendingSubmit);
            if (!hasPendingSubmit && isPlainTxContinuation(ev, view, ed, sugPlugin, dictPlugin)) {
              if (entry.txTimer) window.clearTimeout(entry.txTimer);
              const keepDocChanged = Boolean(
                entry.pendingTxEv &&
                  entry.pendingTxEv.transaction &&
                  entry.pendingTxEv.transaction.docChanged &&
                  !(ev && ev.transaction && ev.transaction.docChanged)
              );
              if (!keepDocChanged) entry.pendingTxEv = ev;
              entry.txTimer = window.setTimeout(flushTx, 180);
              if (window.__cdxPerfStats) window.__cdxPerfStats.txEventsCoalesced++;
              return true;
            }
            if (entry.txTimer) {
              if (ev && ev.transaction && ev.transaction.docChanged) {
                window.clearTimeout(entry.txTimer);
                entry.txTimer = 0;
                entry.pendingTxEv = null;
              } else {
                flushTx();
              }
            }
            return entry.origTxDispatch.call(this, ev);
          };
        }
      }

      if (hookBox && typeof hookBox.impl === "function") {
        entry.latestImpl = hookBox.impl;
        let prevEmpty = !(ed.textContent || "").trim();
        const flushDoc = () => {
          if (!entry.timer) return;
          window.clearTimeout(entry.timer);
          entry.timer = 0;
          const args = entry.pending;
          entry.pending = null;
          if (!args || typeof entry.latestImpl !== "function") return;
          if (view && !view.isDestroyed && view.state && view.state.doc && args[0] && view.state.doc !== args[0]) return;
          try {
            entry.latestImpl(args[0], args[1]);
          } catch {}
        };
        entry.flushDoc = flushDoc;
        const wrapped = (doc, plain) => {
          const isEmpty = !doc || (doc.content && doc.content.size <= 2 && !(doc.textContent || "").trim());
          if (isEmpty) {
            const sb = ed.closest && ed.closest('[data-composer-body][data-cd-sending="1"]');
            if (sb && !sb.querySelector("[data-visible-attachments]")) clearSendingMark();
          }
          if (isEmpty || isEmpty !== prevEmpty) {
            prevEmpty = isEmpty;
            if (entry.timer) {
              window.clearTimeout(entry.timer);
              entry.timer = 0;
              entry.pending = null;
            }
            return entry.latestImpl(doc, plain);
          }
          if (entry.timer) window.clearTimeout(entry.timer);
          entry.pending = [doc, plain];
          entry.timer = window.setTimeout(flushDoc, 220);
        };
        try {
          Object.defineProperty(hookBox, "impl", {
            configurable: true,
            enumerable: true,
            get() {
              return wrapped;
            },
            set(fn) {
              if (typeof fn === "function" && fn !== wrapped) entry.latestImpl = fn;
            }
          });
        } catch {
          entry.hookBox = null;
        }
      }

      entry.flush = () => {
        entry.flushDoc();
        entry.flushTx();
      };
      if (cc && typeof cc.requestSubmitWhenReady === "function") {
        entry.hadOwnReqSubmit = Object.prototype.hasOwnProperty.call(cc, "requestSubmitWhenReady");
        entry.origRequestSubmitWhenReady = cc.requestSubmitWhenReady;
        cc.requestSubmitWhenReady = function () {
          entry.flush();
          return entry.origRequestSubmitWhenReady.apply(this, arguments);
        };
      }
      if (cc && cc.eventEmitter && typeof cc.eventEmitter.emit === "function") {
        entry.emitter = cc.eventEmitter;
        entry.hadOwnEmitterEmit = Object.prototype.hasOwnProperty.call(cc.eventEmitter, "emit");
        entry.origEmitterEmit = cc.eventEmitter.emit;
        cc.eventEmitter.emit = function (evName) {
          if (evName === "submit") entry.flush();
          return entry.origEmitterEmit.apply(this, arguments);
        };
      }
      if (entry.hookBox || entry.txTarget) {
        entry.onFocusOut = () => entry.flush();
        entry.onCompositionEnd = () => entry.flush();
        entry.onBeforeInput = (ev) => {
          if (ev && (ev.inputType === "insertParagraph" || ev.inputType === "insertLineBreak")) {
            entry.flush();
          }
        };
        ed.addEventListener("focusout", entry.onFocusOut, { passive: true });
        ed.addEventListener("compositionend", entry.onCompositionEnd, { passive: true });
        ed.addEventListener("beforeinput", entry.onBeforeInput, { passive: true });
      }

      patchedComposerEditors.set(ed, entry);
      activeComposerPatches.add(entry);
    };

    const flushAllPatchedComposers = () => {
      for (const entry of [...activeComposerPatches]) {
        entry.flush();
        if (!entry.ed || !entry.ed.isConnected) {
          unpatchComposerEntry(entry);
        }
      }
    };
    _bus.flushComposerDrafts = flushAllPatchedComposers;

    const tagComposers = () => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      const bodies = document.querySelectorAll("[data-composer-body]");
      for (let i = 0; i < bodies.length; i++) {
        const body = bodies[i];
        const w = body.offsetWidth;
        if (w <= 0) continue;
        const pmEd = body.querySelector('[data-composer-input] .ProseMirror[contenteditable="true"], .ProseMirror[contenteditable="true"]');
        if (pmEd) {
          patchCodexComposer(pmEd);
          const firstP = pmEd.querySelector("p.placeholder, p[data-placeholder]");
          if (firstP) {
            if (firstP.querySelector("[data-cumberbatch]")) setAttrIf(firstP, "data-cd-has-cb", "1");
            else if (firstP.hasAttribute("data-cd-has-cb")) firstP.removeAttribute("data-cd-has-cb");
          } else {
            const staleCb = pmEd.querySelector('p[data-cd-has-cb="1"]');
            if (staleCb) staleCb.removeAttribute("data-cd-has-cb");
          }
        }
        const inFooter = Boolean(body.closest("[data-thread-scroll-footer]"));
        const rows = body.querySelector(":scope > [data-composer-rows]");
        const expanded = body.hasAttribute("data-composer-expanded");
        const hasNativeBlockers = Boolean(
          body.querySelector("[data-composer-request-card], [data-composer-mode-tag]") ||
            (rows && (rows.hasAttribute("data-dictation-view") || rows.hasAttribute("data-dictation-restoring")))
        );
        if (!inFooter || !rows || expanded || hasNativeBlockers || w < 620) {
          if (body.hasAttribute("data-cd-comp-mode")) clearPillMarks(body);
          syncSendingState(body);
          renderPasteTray(body);
          continue;
        }
        const inputEl = rows.querySelector("[data-composer-input]");
        const addBtn = rows.querySelector('[data-composer-navigation-target="add-context"]');
        const leading = rows.querySelector("[data-composer-leading-controls]");
        const trailing = rows.querySelector("[data-composer-trailing-controls]");
        if (!inputEl || !addBtn || !leading || !trailing) {
          if (body.hasAttribute("data-cd-comp-mode")) clearPillMarks(body);
          syncSendingState(body);
          renderPasteTray(body);
          continue;
        }
        let inputSlot = inputEl;
        while (inputSlot && inputSlot.parentElement !== rows) inputSlot = inputSlot.parentElement;
        let controlsSlot = leading;
        while (controlsSlot && controlsSlot.parentElement !== rows) controlsSlot = controlsSlot.parentElement;

        const actionsWrap =
          trailing.querySelector('[class*="FooterActions-"]') ||
          (() => {
            const sendOrMic = trailing.querySelector(
              'button[aria-label="Send"], button[aria-label="发送"], button[aria-label="Stop"], button[aria-label="停止"], button[aria-label*="voice" i], button[aria-label*="语音" i], button.bg-composer-primary, button[data-dictation-button]'
            );
            if (!sendOrMic) return null;
            let cur = sendOrMic.parentElement;
            while (cur && cur.parentElement && cur.parentElement.parentElement !== trailing) cur = cur.parentElement;
            return cur && cur !== trailing ? cur : null;
          })();

        if (!inputSlot || !controlsSlot || !actionsWrap || !actionsWrap.parentElement) {
          if (body.hasAttribute("data-cd-comp-mode")) clearPillMarks(body);
          syncSendingState(body);
          renderPasteTray(body);
          continue;
        }

        const trailingInner = actionsWrap.parentElement;
        let metaRight = null;
        for (let k = 0; k < trailingInner.children.length; k++) {
          const ch = trailingInner.children[k];
          if (ch !== actionsWrap) {
            metaRight = ch;
            break;
          }
        }

        setAttrIf(body, "data-cd-comp-mode", "pill");
        const hasPerm = Boolean(body.querySelector('[data-composer-navigation-target="permissions"]'));
        setAttrIf(body, "data-cd-comp-perm", hasPerm ? "1" : "0");
        const hasVisibleAtt = Boolean(body.querySelector("[data-visible-attachments]"));
        if (hasVisibleAtt) {
          setAttrIf(body, "data-cd-has-att", "1");
        } else if (body.hasAttribute("data-cd-has-att")) {
          body.removeAttribute("data-cd-has-att");
        }
        const compRoot = body.closest && body.closest("[data-composer-layout]");
        if (compRoot) setAttrIf(compRoot, "data-cd-comp-root", "pill");
        setAttrIf(inputSlot, "data-cd-comp-input-slot", "1");
        if (controlsSlot && controlsSlot !== leading) {
          setAttrIf(controlsSlot, "data-cd-comp-controls-slot", "1");
        } else if (leading.hasAttribute("data-cd-comp-controls-slot")) {
          leading.removeAttribute("data-cd-comp-controls-slot");
        }
        setAttrIf(leading, "data-cd-comp-leading", "1");
        let p = addBtn.parentElement;
        while (p && p !== leading) {
          setAttrIf(p, "data-cd-comp-leading-parent", "1");
          p = p.parentElement;
        }
        setAttrIf(trailing, "data-cd-comp-trailing-wrap", "1");
        if (trailingInner !== trailing) setAttrIf(trailingInner, "data-cd-comp-trailing-inner", "1");
        setAttrIf(actionsWrap, "data-cd-comp-actions", "1");
        if (metaRight) setAttrIf(metaRight, "data-cd-comp-meta-right", "1");
        syncSendingState(body);
        renderPasteTray(body);
      }
      syncNavPreviewPopovers();
    };

    const isStopActionBtn = (btn) => {
      if (!btn) return false;
      const lbl = btn.getAttribute("aria-label") || "";
      if (/^(stop|停止|cancel|取消)/i.test(lbl)) return true;
      return btn.classList && btn.classList.contains("bg-neutral-solid");
    };

    const SEND_BTN_SEL =
      'button.size-token-button-composer:not(:disabled), button[aria-label="Send"]:not(:disabled), button[aria-label="发送"]:not(:disabled), button.bg-composer-primary:not(:disabled)';

    const isVoiceActionBtn = (btn) => {
      if (!btn) return false;
      const lbl = btn.getAttribute("aria-label") || "";
      if (VOICE_BTN_RE.test(lbl)) return true;
      if (btn.hasAttribute("data-dictation-button")) return true;
      return Boolean(btn.querySelector('[class*="voice" i], [data-voice-mode]'));
    };

    const flushPasteDocsIntoEditor = (body) => {
      const bucketKey = getBucketKey();
      const docs = docsByKey.get(bucketKey);
      if (!docs || !docs.length) return false;
      const ed = body && body.querySelector('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      if (!ed) return false;
      const combined = docs.map((d) => d.text).join("\n\n");
      const cur = (ed.textContent || "").trim();
      const payload = cur ? "\n\n" + combined : combined;
      if (!insertPlainTextSafely(ed, payload, true)) return false;
      docs.length = 0;
      renderPasteTray(body);
      return true;
    };

    const clickSendWhenReady = (body, tries) => {
      const ed = body.querySelector('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      const hasContent = Boolean((ed && (ed.textContent || "").trim()) || body.querySelector("[data-visible-attachments]"));
      const sendBtn = body.querySelector(SEND_BTN_SEL);
      if (hasContent && sendBtn && !isVoiceActionBtn(sendBtn) && !isStopActionBtn(sendBtn)) {
        markSending(body);
        if (typeof _bus.notifySend === "function") _bus.notifySend(body);
        sendBtn.click();
        return;
      }
      if (tries < 30) {
        requestAnimationFrame(() => clickSendWhenReady(body, tries + 1));
      }
    };

    const onPasteCapture = (ev) => {
      if (skipInternalPaste) return;
      const t = ev.target;
      if (!t || !t.closest) return;
      const ed = t.closest('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      if (!ed) return;
      const sel = window.getSelection();
      const anchor = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
      if (anchor && anchor.closest && anchor.closest("pre, code")) return;
      const cd = ev.clipboardData;
      if (!cd) return;
      flushAllPatchedComposers();
      if (typeof _bus.invalidateCodeBlockCache === "function") _bus.invalidateCodeBlockCache();
      if (cd.files && cd.files.length > 0) {
        requestAnimationFrame(tagComposers);
        window.setTimeout(tagComposers, 60);
        window.setTimeout(tagComposers, 240);
        return;
      }
      const text = cd.getData("text/plain") || "";
      if (!text) return;
      const lines = typeof _bus.countLinesFast === "function" ? _bus.countLinesFast(text) : text.split(/\r?\n/).length;
      if (text.length < PASTE_CHAR_MIN && lines < PASTE_LINE_MIN) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const bucketKey = getBucketKey();
      const id = docSeq++;
      const preview = text.replace(/\s+/g, " ").trim().slice(0, 140);
      const fileName = _bus.deriveTxtFileName(text, id);
      const size = _bus.fmtBytes(text);
      getDocs(bucketKey).push({ id, text, lines, preview, fileName, size });
      const body = ed.closest("[data-composer-body]");
      if (body) renderPasteTray(body);
    };

    let flushing = false;
    const onKeyDownCapture = (ev) => {
      if (ev.key === "Escape" && activeModal) {
        ev.preventDefault();
        closeModal();
        return;
      }
      const targetEl = ev.target;
      const isEnterKey = ev.key === "Enter" || ev.code === "Enter" || ev.code === "NumpadEnter";
      if (ev.key && !isEnterKey && targetEl && targetEl.closest && targetEl.closest('[data-composer-body][data-cd-sending="1"]')) {
        clearSendingMark(true);
      }
      let flushedThisKey = false;
      if (isEnterKey || ev.key === "Escape" || ev.key === "Tab" || ((ev.ctrlKey || ev.metaKey) && ev.key)) {
        if (targetEl && targetEl.closest && targetEl.closest(".ProseMirror[contenteditable='true']")) {
          flushAllPatchedComposers();
          flushedThisKey = true;
        }
      }
      if (flushing || !isEnterKey || ev.shiftKey || ev.altKey || ev.isComposing || ev.keyCode === 229) return;
      const ed = targetEl && targetEl.closest && targetEl.closest('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      if (!ed) return;
      if (ed.getAttribute("aria-controls") && document.getElementById(ed.getAttribute("aria-controls"))) return;
      const body = ed.closest("[data-composer-body]");
      if (!body) return;
      if (!flushedThisKey) flushAllPatchedComposers();
      if (typeof _bus.invalidateCodeBlockCache === "function") _bus.invalidateCodeBlockCache();
      const docs = docsByKey.get(getBucketKey());
      if (!docs || !docs.length) {
        const rawText = (ed.textContent || "").trim();
        const hasAtt = Boolean(body.querySelector("[data-visible-attachments]"));
        const hasPayload = Boolean(rawText || hasAtt);
        if (!ev.ctrlKey && !ev.metaKey && hasPayload) {
          const sendBtn = body.querySelector('button[aria-label="Send"], button[aria-label="发送"], button.bg-composer-primary');
          const sendBlocked = Boolean(sendBtn && (sendBtn.disabled || sendBtn.getAttribute("aria-disabled") === "true"));
          if (!sendBlocked) {
            const hasStop = Boolean(
              body.querySelector('button[aria-label="Stop"], button[aria-label="停止"], button[aria-label*="stop" i], button.bg-neutral-solid')
            );
            const optText = !hasAtt && !hasStop && rawText && !rawText.startsWith("/") ? rawText : "";
            markSending(body);
            if (typeof _bus.notifySend === "function") _bus.notifySend(body, optText);
          }
        }
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      flushing = true;
      const inserted = flushPasteDocsIntoEditor(body);
      requestAnimationFrame(() => {
        flushing = false;
        if (inserted) clickSendWhenReady(body, 0);
      });
    };

    const onClickCapture = (ev) => {
      if (flushing) return;
      const expBtn = ev.target && ev.target.closest && ev.target.closest("[data-composer-expansion-control] button");
      if (expBtn) {
        window.setTimeout(tagComposers, 0);
        window.setTimeout(tagComposers, 80);
        window.setTimeout(tagComposers, 260);
        return;
      }
      let flushedClick = false;
      const anyCompBtn = ev.target && ev.target.closest && ev.target.closest("[data-composer-body] button:not(:disabled)");
      if (anyCompBtn) {
        if (isStopActionBtn(anyCompBtn)) {
          const stopBody = anyCompBtn.closest("[data-composer-body]");
          if (stopBody && anyCompBtn.getAttribute("aria-disabled") !== "true") markStopping(stopBody);
          return;
        }
        flushAllPatchedComposers();
        flushedClick = true;
      }
      const btn = ev.target && ev.target.closest && ev.target.closest(SEND_BTN_SEL);
      if (!btn || isVoiceActionBtn(btn) || isStopActionBtn(btn)) return;
      const body = btn.closest("[data-composer-body]");
      if (!body) return;
      if (!flushedClick) flushAllPatchedComposers();
      const ed = body.querySelector('[data-composer-input] .ProseMirror, [data-composer-input] [contenteditable="true"]');
      const rawText = (ed && (ed.textContent || "").trim()) || "";
      const hasAtt = Boolean(body.querySelector("[data-visible-attachments]"));
      const hasPayload = Boolean(rawText || hasAtt);
      const docs = docsByKey.get(getBucketKey());
      if (!docs || !docs.length) {
        if (!hasPayload) return;
        const optText = !hasAtt && rawText && !rawText.startsWith("/") ? rawText : "";
        markSending(body);
        if (typeof _bus.notifySend === "function") _bus.notifySend(body, optText);
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      flushing = true;
      const inserted = flushPasteDocsIntoEditor(body);
      requestAnimationFrame(() => {
        flushing = false;
        if (inserted) clickSendWhenReady(body, 0);
      });
    };

    const onPillTriggerDown = (ev) => {
      const t = ev.target;
      if (!t || !t.closest) return;
      const reqCard = t.closest("[data-composer-request-card]");
      if (reqCard) {
        if (t.closest('[role="radio"], [role="option"], [role="checkbox"], [data-request-input-option]')) {
          syncRequestCardWriteIn(reqCard, true);
        } else if (t.closest('input[type="text"], textarea')) {
          setAttrIf(reqCard, "data-cd-writein-active", "1");
        }
      }
      const anyCompBtn = t.closest("[data-composer-body] button:not(:disabled)");
      if (anyCompBtn && !isStopActionBtn(anyCompBtn)) flushAllPatchedComposers();
      const sendBtn = t.closest(SEND_BTN_SEL);
      if (sendBtn && !isVoiceActionBtn(sendBtn) && !isStopActionBtn(sendBtn)) {
        const body = sendBtn.closest("[data-composer-body]");
        if (body && typeof _bus.captureSendOrigin === "function") _bus.captureSendOrigin(body);
      }
    };

    onKeyDownCapture.__cdxInternal = true;
    const onPageHideFlush = () => flushAllPatchedComposers();
    const onComposerFocusIn = (ev) => {
      const t = ev.target;
      if (!t || !t.closest) return;
      const reqCard = t.closest("[data-composer-request-card]");
      if (reqCard && t.matches && t.matches('input[type="text"], textarea')) {
        setAttrIf(reqCard, "data-cd-writein-active", "1");
        return;
      }
      const ed = t.closest('.ProseMirror[contenteditable="true"]');
      if (ed && !patchedComposerEditors.has(ed)) patchCodexComposer(ed);
    };
    const onRequestFocusOut = (ev) => {
      const t = ev.target;
      if (!t || !t.closest) return;
      const reqCard = t.closest("[data-composer-request-card]");
      if (reqCard && t.matches && t.matches('input[type="text"], textarea')) {
        requestAnimationFrame(() => syncRequestCardWriteIn(reqCard, false));
      }
    };
    const onRequestInput = (ev) => {
      const t = ev.target;
      if (!t || !t.closest) return;
      const reqCard = t.closest("[data-composer-request-card]");
      if (reqCard && t.matches && t.matches('input[type="text"], textarea')) {
        syncRequestCardWriteIn(reqCard, false);
      }
    };
    document.addEventListener("paste", onPasteCapture, true);
    document.addEventListener("keydown", onKeyDownCapture, true);
    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("pointerdown", onPillTriggerDown, true);
    document.addEventListener("focusin", onComposerFocusIn, { capture: true, passive: true });
    document.addEventListener("focusout", onRequestFocusOut, { capture: true, passive: true });
    document.addEventListener("input", onRequestInput, { capture: true, passive: true });
    window.addEventListener("pagehide", onPageHideFlush, { passive: true });
    _bus.visHandlers.push(() => {
      if (document.hidden) flushAllPatchedComposers();
    });

    _bus.composerKick = tagComposers;
    _bus.popoverKick = syncNavPreviewPopovers;
    _bus.slowTicks.push(tagComposers);
    _bus.langHandlers.push(() => {
      tagComposers();
      syncNavPreviewPopovers();
    });

    onClean(() => {
      closeModal();
      clearStoppingMark();
      clearSendingMark(true);
      for (const entry of [...activeComposerPatches]) unpatchComposerEntry(entry);
      window.removeEventListener("pagehide", onPageHideFlush);
      document.removeEventListener("focusin", onComposerFocusIn, true);
      document.removeEventListener("focusout", onRequestFocusOut, true);
      document.removeEventListener("input", onRequestInput, true);
      document.removeEventListener("paste", onPasteCapture, true);
      document.removeEventListener("keydown", onKeyDownCapture, true);
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("pointerdown", onPillTriggerDown, true);
      document.querySelectorAll(".cd-paste-tray, .cd-paste-queue-send-btn, .cd-ask-rec-pill").forEach((el) => el.remove());
      document.querySelectorAll("[data-cd-orig-rec-text]").forEach((el) => {
        el.textContent = el.getAttribute("data-cd-orig-rec-text") || "";
        el.removeAttribute("data-cd-orig-rec-text");
      });
      document.querySelectorAll("[data-cd-lift-pill]").forEach((el) => el.removeAttribute("data-cd-lift-pill"));
      document.querySelectorAll("[data-cd-comp-root], [data-cd-nav-preview-pop], [data-cd-summary-pop], [data-cd-ask-card], [data-cd-writein-active], [data-cd-search-menu]").forEach((el) => {
        el.removeAttribute("data-cd-comp-root");
        el.removeAttribute("data-cd-nav-preview-pop");
        el.removeAttribute("data-cd-summary-pop");
        el.removeAttribute("data-cd-ask-card");
        el.removeAttribute("data-cd-writein-active");
        el.removeAttribute("data-cd-search-menu");
      });
      document.querySelectorAll("[data-composer-body]").forEach((b) => {
        b.removeAttribute("data-cd-paste-ready");
        clearPillMarks(b);
      });
      docsByKey.clear();
    });

    try {
      tagComposers();
    } catch {}
  })();

  (function initMessagesAndMotion() {
    const FOLD_H = 300;
    const DOC_CHAR_MIN = 1200;
    const DOC_LINE_MIN = 28;
    const seenBubbleState = new WeakMap();
    const animatedBubbles = new WeakSet();
    const animatedAnswers = new WeakSet();
    const boundViewports = new Map();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timers = new Set();

    const armTimer = (fn, ms) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    };

    const I18N = {
      en: { more: "Show more", less: "Show less", expand: "Expand", collapse: "Collapse", copy: "Copy", copied: "Copied ✓", dl: "Download .txt", lines: "{n} lines", insert: "+ Insert", compacted: "Compacted conversation" },
      "zh-CN": { more: "展开全文", less: "收起", expand: "展开全文", collapse: "收起", copy: "复制", copied: "已复制 ✓", dl: "下载 .txt", lines: "{n} 行", insert: "+ 填入对话框", compacted: "已压缩会话上下文" },
      "zh-TW": { more: "展開全文", less: "收合", expand: "展開全文", collapse: "收合", copy: "複製", copied: "已複製 ✓", dl: "下載 .txt", lines: "{n} 行", insert: "+ 填入對話框", compacted: "已壓縮會話上下文" },
      ja: { more: "もっと見る", less: "折りたたむ", expand: "全文を表示", collapse: "折りたたむ", copy: "コピー", copied: "コピー済み ✓", dl: ".txt 保存", lines: "{n} 行", insert: "+ 入力欄へ", compacted: "会話を圧縮しました" },
      ko: { more: "더 보기", less: "접기", expand: "전체 보기", collapse: "접기", copy: "복사", copied: "복사됨 ✓", dl: ".txt 저장", lines: "{n}줄", insert: "+ 입력창에 넣기", compacted: "대화 컨텍스트 압축됨" }
    };

    const tr = (k, n) => {
      const d = I18N[_bus.getLocale()] || I18N.en;
      const raw = d[k] || I18N.en[k] || k;
      return n !== undefined ? raw.replace("{n}", String(n)) : raw;
    };

    let lastSendAt = 0;
    let lastAnswerRevealUntil = 0;
    let lastLaunchOrigin = null;
    let lastLaunchOriginAt = 0;
    let lastLaunchCard = null;
    let navDetached = false;
    let navDetachedUntil = 0;
    let switchTimer = 0;
    let switchRaf = 0;
    let switchPane = null;
    let sendFollowRaf = 0;
    const sendFollowTimers = new Set();
    const hydratedViewports = new WeakSet();
    let optBubbleEl = null;
    let optBubbleRaf = 0;
    let optBubbleTimer = 0;
    let optBubbleToken = 0;
    let optSeenBubbles = null;
    let optBaseCount = 0;
    let optExpectedNorm = "";
    let cachedScopePage = null;
    let cachedScopeW = -1;
    const onResizeScope = () => {
      cachedScopePage = null;
      cachedScopeW = -1;
    };
    window.addEventListener("resize", onResizeScope, { passive: true });

    const findScrollController = (vp) => {
      if (!vp || !vp.isConnected) return null;
      try {
        const fk = Object.keys(vp).find((k) => k.startsWith("__reactFiber"));
        if (!fk) return null;
        let f = vp[fk];
        for (let i = 0; i < 8 && f; i++, f = f.return) {
          const v = f.memoizedProps && f.memoizedProps.value;
          if (v && typeof v.scrollToDistanceFromBottomPx === "function" && typeof v.scrollToBottom === "function") {
            return v;
          }
        }
      } catch {}
      return null;
    };

    const getActiveTimelineViewport = (scope) => {
      if (scope && scope.closest) {
        const direct = scope.closest("[data-app-action-timeline-scroll]");
        if (direct && direct.offsetHeight > 0) return direct;
        const host = scope.closest("[data-app-shell-active-page], [data-app-shell-main-pane]");
        const v = host && host.querySelector && host.querySelector("[data-app-action-timeline-scroll]");
        if (v && v.offsetHeight > 0) return v;
      }
      const page = _bus.getActivePage();
      const vp = page && page.querySelector && page.querySelector("[data-app-action-timeline-scroll]");
      if (vp && vp.offsetHeight > 0) return vp;
      const pane = _bus.getActiveMainPane();
      return (pane && pane.querySelector && pane.querySelector("[data-app-action-timeline-scroll]")) || null;
    };

    const cancelSendFollow = () => {
      if (sendFollowRaf) {
        cancelAnimationFrame(sendFollowRaf);
        sendFollowRaf = 0;
      }
      for (const id of sendFollowTimers) {
        window.clearTimeout(id);
        timers.delete(id);
      }
      sendFollowTimers.clear();
    };

    const stickViewportToBottom = (vp, forceSync) => {
      if (!vp || !vp.isConnected || navDetached) return 0;
      const prevTop = vp.scrollTop;
      const ctx = findScrollController(vp);
      if (ctx) {
        try {
          const spacer = typeof ctx.getResponseSpacer === "function" ? ctx.getResponseSpacer() : null;
          const spacerH = spacer && typeof spacer.getHeightPx === "function" ? spacer.getHeightPx() || 0 : 0;
          const dist = Math.max(0, vp.scrollHeight - vp.scrollTop - vp.clientHeight);
          const following = typeof ctx.shouldFollowContentGrowth === "function" ? ctx.shouldFollowContentGrowth() : true;
          if (dist > 1 || spacerH > 1 || !following || (forceSync && (dist > 0 || spacerH > 0))) {
            ctx.scrollToDistanceFromBottomPx(0, "instant");
            if (spacer && typeof spacer.scrollToBottom === "function") {
              spacer.scrollToBottom({ source: "jump" });
            } else {
              ctx.scrollToBottom({ source: "jump" });
            }
            if (vp.scrollHeight - vp.scrollTop - vp.clientHeight > 1 || (typeof ctx.shouldFollowContentGrowth === "function" && !ctx.shouldFollowContentGrowth())) {
              ctx.scrollToDistanceFromBottomPx(0, "instant");
            }
          }
          return Math.max(0, Math.round(vp.scrollTop - prevTop));
        } catch {}
      }
      const maxTop = Math.max(0, vp.scrollHeight - vp.clientHeight);
      if (maxTop > prevTop) vp.scrollTop = maxTop;
      return Math.max(0, Math.round(vp.scrollTop - prevTop));
    };

    const armSendFollowGuard = (vp) => {
      if (!vp || !vp.isConnected || navDetached) return;
      cancelSendFollow();
      const check = () => {
        if (!vp.isConnected || navDetached || document.hidden) return;
        const ctx = findScrollController(vp);
        const spacer = ctx && typeof ctx.getResponseSpacer === "function" ? ctx.getResponseSpacer() : null;
        const spacerH = spacer && typeof spacer.getHeightPx === "function" ? spacer.getHeightPx() || 0 : 0;
        const dist = Math.max(0, vp.scrollHeight - vp.scrollTop - vp.clientHeight);
        const following = ctx && typeof ctx.shouldFollowContentGrowth === "function" ? ctx.shouldFollowContentGrowth() : true;
        if (dist > 2 || spacerH > 2 || !following) {
          stickViewportToBottom(vp, true);
        }
      };
      sendFollowRaf = requestAnimationFrame(() => {
        sendFollowRaf = 0;
        check();
      });
      const delays = [140, 340, 700, 1300];
      for (let i = 0; i < delays.length; i++) {
        const id = armTimer(() => {
          sendFollowTimers.delete(id);
          check();
        }, delays[i]);
        sendFollowTimers.add(id);
      }
    };

    const extractBlockAwareText = (root) => {
      if (!root) return "";
      const BLOCK_TAGS = new Set(["P", "DIV", "LI", "PRE", "BLOCKQUOTE", "H1", "H2", "H3", "H4", "H5", "H6", "TR"]);
      let out = "";
      const walk = (node) => {
        if (!node) return;
        if (node.nodeType === 3) {
          out += node.nodeValue || "";
          return;
        }
        if (node.nodeType !== 1) return;
        const tag = node.tagName;
        if (tag === "BR") {
          out += "\n";
          return;
        }
        const isBlock = BLOCK_TAGS.has(tag);
        if (isBlock && out && !out.endsWith("\n")) out += "\n";
        for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
        if (isBlock && out && !out.endsWith("\n")) out += "\n";
      };
      walk(root);
      return out.replace(/\n{3,}/g, "\n\n").trim();
    };

    const copyPlainText = (text) => {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        return navigator.clipboard.writeText(text).catch(() => copyFallback(text));
      }
      return copyFallback(text);
    };

    const copyFallback = (text) => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      } catch {}
    };

    const findVisibleComposer = () => {
      const list = document.querySelectorAll("[data-composer-body]");
      for (let i = 0; i < list.length; i++) {
        if (_bus.isVisible(list[i])) return list[i];
      }
      return list[0] || null;
    };

    const captureLaunchOrigin = (scope, reuseFresh) => {
      const card =
        (scope && scope.matches && scope.matches("[data-composer-body]") ? scope : null) ||
        (scope && scope.querySelector && scope.querySelector("[data-composer-body]")) ||
        findVisibleComposer();
      if (!card) return null;
      const now = performance.now();
      if (reuseFresh && card === lastLaunchCard && lastLaunchOrigin && now - lastLaunchOriginAt < 600) {
        return card;
      }
      const r = card.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        lastLaunchOrigin = { left: r.left, top: r.top, width: r.width, height: r.height };
        lastLaunchOriginAt = now;
        lastLaunchCard = card;
      }
      return card;
    };

    const clearOptimisticBubble = () => {
      optBubbleToken = 0;
      optSeenBubbles = null;
      optBaseCount = 0;
      optExpectedNorm = "";
      if (optBubbleRaf) {
        cancelAnimationFrame(optBubbleRaf);
        optBubbleRaf = 0;
      }
      if (optBubbleTimer) {
        window.clearTimeout(optBubbleTimer);
        timers.delete(optBubbleTimer);
        optBubbleTimer = 0;
      }
      if (optBubbleEl) {
        optBubbleEl.remove();
        optBubbleEl = null;
      }
    };
    _bus.clearOptimisticBubble = clearOptimisticBubble;

    const mountOptimisticBubble = (card, text, sendToken) => {
      if (!card || !card.isConnected || !text || document.hidden || lastSendAt !== sendToken) return;
      const vp = getActiveTimelineViewport(card);
      if (!vp || !vp.isConnected) return;
      const cr = card.getBoundingClientRect();
      const vr = vp.getBoundingClientRect();
      if (cr.width < 120 || vr.height < 120) return;
      const colRight = Math.min(vr.right - 16, cr.right - 16);
      const colW = Math.max(260, Math.min(733, cr.width - 32));
      const maxW = Math.round(colW * 0.7);
      const turns = vp.querySelectorAll("[data-virtualized-turn]");
      const lastTurn = turns.length ? turns[turns.length - 1] : null;
      let lastBottom = 0;
      if (lastTurn) {
        const innerBlocks = lastTurn.querySelectorAll('[data-turn-response], [data-user-message-bubble="true"], [data-local-conversation-final-assistant]');
        const anchorEl = innerBlocks.length ? innerBlocks[innerBlocks.length - 1] : lastTurn;
        lastBottom = anchorEl.getBoundingClientRect().bottom;
      }
      const useTop = Boolean(lastTurn && lastBottom >= vr.top + 8 && lastBottom < cr.top - 160);

      const savedSeen = optSeenBubbles;
      const savedBase = optBaseCount;
      const savedNorm = optExpectedNorm;
      clearOptimisticBubble();
      optBubbleToken = sendToken;
      optSeenBubbles = savedSeen;
      optBaseCount = savedBase;
      optExpectedNorm = savedNorm;
      const wrap = document.createElement("div");
      wrap.className = "cd-opt-launch-wrap";
      wrap.setAttribute("data-cdx-ui", "1");
      wrap.style.right = Math.max(16, Math.round(window.innerWidth - colRight)) + "px";
      wrap.style.maxWidth = maxW + "px";
      if (useTop) {
        wrap.style.top = Math.round(Math.max(vr.top + 16, lastBottom + 18)) + "px";
      } else {
        wrap.style.bottom = Math.round(Math.max(88, window.innerHeight - cr.top + 18)) + "px";
      }

      const bub = document.createElement("div");
      bub.className = "cd-opt-bubble";
      bub.textContent = text;
      if (!reduceMotion.matches) {
        const estTop = useTop ? Math.max(vr.top + 16, lastBottom + 18) : cr.top - 62;
        const dy = Math.round(Math.min(280, Math.max(52, cr.top - estTop)));
        const dx = Math.round(Math.max(-160, Math.min(0, (cr.left + cr.width * 0.36 - (colRight - Math.min(maxW, 240) * 0.5)) * 0.48)));
        bub.style.setProperty("--cd-fly-x", dx + "px");
        bub.style.setProperty("--cd-fly-y", dy + "px");
        bub.classList.add("cd-imessage-launch");
      }
      wrap.appendChild(bub);
      document.body.appendChild(wrap);
      optBubbleEl = wrap;
      optBubbleTimer = armTimer(() => {
        optBubbleTimer = 0;
        clearOptimisticBubble();
      }, 3200);
    };

    const resolveComposerCard = (scope) =>
      (scope && scope.matches && scope.matches("[data-composer-body]") ? scope : null) ||
      (scope && scope.querySelector && scope.querySelector("[data-composer-body]")) ||
      findVisibleComposer();

    const fireComposerRecoil = (scope) => {
      const card = resolveComposerCard(scope);
      if (card) lastLaunchCard = card;
      if (reduceMotion.matches || document.hidden || !card) return;
      if (card.classList.contains("cd-composer-fired")) return;
      card.classList.add("cd-composer-fired");
      armTimer(() => card.classList.remove("cd-composer-fired"), 180);
    };

    _bus.captureSendOrigin = captureLaunchOrigin;

    _bus.notifySend = (scope, payloadText) => {
      const now = performance.now();
      lastSendAt = now;
      lastAnswerRevealUntil = now + 12000;
      navDetached = false;
      navDetachedUntil = 0;
      cancelSendFollow();
      clearOptimisticBubble();
      if (typeof _bus.markSendActive === "function") _bus.markSendActive();
      fireComposerRecoil(scope);
      if (typeof _bus.clearNewDivider === "function") _bus.clearNewDivider();
      const isHome =
        _rootEl.getAttribute("data-cd-home-page") === "1" ||
        Boolean(scope && scope.closest && scope.closest(".HomeComposer-Qhi6gi, .StreamedComposer-cDeYiT"));
      if (!isHome) {
        const sendToken = now;
        const cleanText = typeof payloadText === "string" ? payloadText.trim() : "";
        const scopePage =
          (scope && scope.closest && scope.closest("[data-app-shell-active-page], [data-app-shell-main-pane]")) ||
          _bus.getActivePage();
        const existing = scopePage && scopePage.querySelectorAll ? scopePage.querySelectorAll('[data-user-message-bubble="true"]') : null;
        const seenSnap = new WeakSet();
        if (existing) {
          for (let i = 0; i < existing.length; i++) {
            seenSnap.add(existing[i]);
            animatedBubbles.add(existing[i]);
          }
        }
        optSeenBubbles = seenSnap;
        optBaseCount = existing ? existing.length : 0;
        optExpectedNorm = cleanText ? cleanText.replace(/\s+/g, " ").slice(0, 60) : "";
        if (cleanText && cleanText.length <= 1200 && lastLaunchCard) {
          const cardRef = lastLaunchCard;
          optBubbleRaf = requestAnimationFrame(() => {
            optBubbleRaf = 0;
            mountOptimisticBubble(cardRef, cleanText, sendToken);
          });
        }
        const fallbackId = armTimer(() => {
          sendFollowTimers.delete(fallbackId);
          if (lastSendAt !== sendToken || navDetached || document.hidden) return;
          const vp = getActiveTimelineViewport(scope);
          if (vp) {
            stickViewportToBottom(vp, true);
            armSendFollowGuard(vp);
          }
        }, 320);
        sendFollowTimers.add(fallbackId);
      }
    };

    const cancelSwitchBounceAnims = (root) => {
      if (!root || typeof root.getAnimations !== "function") return;
      try {
        const list = root.getAnimations({ subtree: true });
        for (let i = 0; i < list.length; i++) {
          const a = list[i];
          if (!a || a.playState === "finished") continue;
          const nm = a.animationName || "";
          if (nm.startsWith("cd-")) continue;
          const dur = a.effect && a.effect.getTiming ? a.effect.getTiming().iterations : 1;
          if (dur === Infinity) continue;
          try {
            a.finish();
          } catch {}
        }
      } catch {}
    };

    const endSwitch = () => {
      if (switchTimer) {
        window.clearTimeout(switchTimer);
        switchTimer = 0;
      }
      if (switchRaf) {
        cancelAnimationFrame(switchRaf);
        switchRaf = 0;
      }
      if (switchPane && switchPane.isConnected) {
        switchPane.removeAttribute("data-cd-switching");
        switchPane.removeAttribute("data-cd-hydrating");
      }
      switchPane = null;
    };

    _bus.beginSwitch = (targetTid) => {
      endSwitch();
      cancelSendFollow();
      clearOptimisticBubble();
      if (typeof _bus.clearStopping === "function") _bus.clearStopping();
      if (typeof _bus.flushComposerDrafts === "function") _bus.flushComposerDrafts();
      if (typeof _bus.closePasteModal === "function") _bus.closePasteModal();
      navDetached = false;
      navDetachedUntil = 0;
      const pane = _bus.getActiveMainPane();
      if (!pane || document.hidden) return;
      switchPane = pane;
      pane.setAttribute("data-cd-switching", "1");

      const settleBottom = () => {
        if (!switchPane || !switchPane.isConnected || navDetached) return;
        const page = _bus.getActivePage();
        const vp =
          (page && page.querySelector && page.querySelector("[data-app-action-timeline-scroll]")) ||
          switchPane.querySelector("[data-app-action-timeline-scroll]");
        if (vp && vp.offsetHeight > 0 && vp.scrollHeight > vp.clientHeight) {
          stickViewportToBottom(vp, false);
        }
      };

      switchRaf = requestAnimationFrame(() => {
        switchRaf = 0;
        settleBottom();
      });

      switchTimer = armTimer(() => {
        switchTimer = 0;
        const activePane = switchPane;
        const curTid = _bus.getActiveThreadId();
        if (!targetTid || !curTid || curTid === targetTid) {
          settleBottom();
        }
        if (activePane && activePane.isConnected) {
          activePane.removeAttribute("data-cd-switching");
        }
        if (switchPane === activePane) switchPane = null;
      }, 160);
    };

    const collectPrecedingTurns = (bubble, pushPx) => {
      if (!bubble || pushPx < 16) return [];
      const turn = bubble.closest("[data-virtualized-turn]") || bubble.closest("[data-turn-key], [data-history-message-id]") || bubble.parentElement;
      if (!turn) return [];
      const targets = [];
      let prev = turn.previousElementSibling;
      while (prev && targets.length < 4) {
        if (!prev.hasAttribute("data-cdx-ui")) {
          const pr = prev.getBoundingClientRect();
          if (pr.height > 4 && pr.bottom > 44) {
            targets.push(prev);
          } else if (pr.bottom <= 44) {
            break;
          }
        }
        prev = prev.previousElementSibling;
      }
      return targets;
    };

    const applyPrecedingTurnGlide = (targets, pushPx) => {
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        target.style.setProperty("--cd-stream-push", pushPx + "px");
        target.classList.add("cd-imessage-stream-shift");
        const cleanShift = () => {
          target.removeEventListener("animationend", cleanShift);
          target.classList.remove("cd-imessage-stream-shift");
          target.style.removeProperty("--cd-stream-push");
        };
        target.addEventListener("animationend", cleanShift);
        armTimer(cleanShift, 340);
      }
    };

    const stabilizeAfterSend = (bubble) => {
      const turn = bubble.closest("[data-virtualized-turn]");
      if (turn) cancelSwitchBounceAnims(turn);
      const vp = bubble.closest("[data-app-action-timeline-scroll]");
      if (!vp || navDetached) return 0;
      const delta = stickViewportToBottom(vp, true);
      armSendFollowGuard(vp);
      return delta;
    };

    const flyInUserBubble = (bubble, attempt) => {
      if (!bubble || !bubble.isConnected || document.hidden) return;
      if (typeof _bus.clearSendingIfEmpty === "function") _bus.clearSendingIfEmpty();
      if (reduceMotion.matches) {
        stabilizeAfterSend(bubble);
        return;
      }
      const rawBr = bubble.getBoundingClientRect();
      const page = bubble.closest("[data-app-shell-active-page], [data-app-shell-main-pane]");
      const comp =
        (lastLaunchCard && lastLaunchCard.isConnected && lastLaunchCard) ||
        (page && page.querySelector && page.querySelector("[data-composer-body]")) ||
        findVisibleComposer();
      const cr = (comp && comp.getBoundingClientRect()) || lastLaunchOrigin;
      if ((rawBr.height < 8 || !cr || cr.height < 8) && (attempt || 0) < 2) {
        requestAnimationFrame(() => flyInUserBubble(bubble, (attempt || 0) + 1));
        return;
      }
      const scrollDelta = stabilizeAfterSend(bubble);
      const br = scrollDelta > 0 ? bubble.getBoundingClientRect() : rawBr;
      const vp = bubble.closest("[data-app-action-timeline-scroll]");
      const pushPx = vp && vp.scrollTop > 12 && scrollDelta >= 16 ? Math.round(Math.min(140, scrollDelta)) : 0;
      const shiftTargets = pushPx >= 16 ? collectPrecedingTurns(bubble, pushPx) : [];
      let dx = -42;
      let dy = 156;
      if (br.height >= 8 && cr && cr.height >= 8) {
        dy = Math.round(Math.min(380, Math.max(96, cr.top - 4 - br.top)));
        const anchorX = cr.left + Math.min(br.width * 0.5 + 38, cr.width * 0.44);
        const centerX = br.left + br.width * 0.5;
        dx = Math.round(Math.max(-220, Math.min(0, (anchorX - centerX) * 0.58)));
      }
      const turn = bubble.closest("[data-virtualized-turn]");
      if (turn) turn.classList.add("cd-turn-flight-unclip");
      bubble.style.setProperty("--cd-fly-x", dx + "px");
      bubble.style.setProperty("--cd-fly-y", dy + "px");
      bubble.classList.add("cd-imessage-launch");
      const done = (ev) => {
        if (ev && ev.animationName && ev.animationName !== "cd-imessage-glide") return;
        bubble.removeEventListener("animationend", done);
        bubble.classList.remove("cd-imessage-launch");
        bubble.style.removeProperty("--cd-fly-x");
        bubble.style.removeProperty("--cd-fly-y");
        if (turn && turn.isConnected) turn.classList.remove("cd-turn-flight-unclip");
      };
      bubble.addEventListener("animationend", done);
      armTimer(() => done(), 380);

      if (shiftTargets.length) {
        applyPrecedingTurnGlide(shiftTargets, pushPx);
      }

      if (turn) {
        const nextTurn = turn.nextElementSibling;
        turn.classList.add("cd-turn-launched");
        if (nextTurn && nextTurn.hasAttribute && nextTurn.hasAttribute("data-virtualized-turn")) {
          nextTurn.classList.add("cd-turn-launched");
        }
        armTimer(() => {
          if (turn.isConnected) turn.classList.remove("cd-turn-launched");
          if (nextTurn && nextTurn.isConnected) nextTurn.classList.remove("cd-turn-launched");
        }, 560);
      }
    };

    const upgradeToDocCard = (bubble, inner, rawText, lineCount) => {
      if (bubble.querySelector(":scope > .cd-txt-doc-card")) return;
      const fileName = _bus.deriveTxtFileName(rawText, 1);
      const size = _bus.fmtBytes(rawText);
      inner.style.display = "none";

      const card = document.createElement("div");
      card.className = "cd-txt-doc-card";
      card.setAttribute("data-cdx-ui", "1");
      card.setAttribute("data-expanded", "0");

      const head = document.createElement("div");
      head.className = "cd-txt-doc-head";
      head.innerHTML =
        '<span class="cd-txt-doc-ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></span>';

      const meta = document.createElement("div");
      meta.className = "cd-txt-doc-meta";
      const nameEl = document.createElement("div");
      nameEl.className = "cd-txt-doc-name";
      nameEl.textContent = fileName;
      const subEl = document.createElement("div");
      subEl.className = "cd-txt-doc-sub";
      subEl.setAttribute("data-cd-doc-lines", String(lineCount));
      subEl.setAttribute("data-cd-doc-size", size);
      subEl.textContent = `${tr("lines", lineCount)} · ${size}`;
      meta.append(nameEl, subEl);
      head.appendChild(meta);

      const prev = document.createElement("div");
      prev.className = "cd-txt-doc-prev";
      prev.textContent = rawText;

      const acts = document.createElement("div");
      acts.className = "cd-txt-doc-acts";

      const btnExp = document.createElement("button");
      btnExp.type = "button";
      btnExp.className = "cd-txt-doc-btn";
      btnExp.setAttribute("data-cd-doc-act", "expand");
      btnExp.textContent = tr("expand");
      btnExp.addEventListener("click", () => {
        const exp = card.getAttribute("data-expanded") === "1";
        card.setAttribute("data-expanded", exp ? "0" : "1");
        btnExp.textContent = exp ? tr("expand") : tr("collapse");
        if (exp) {
          const r = bubble.getBoundingClientRect();
          if (r.top < 48) bubble.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
      });

      const btnCopy = document.createElement("button");
      btnCopy.type = "button";
      btnCopy.className = "cd-txt-doc-btn";
      btnCopy.setAttribute("data-cd-doc-act", "copy");
      btnCopy.textContent = tr("copy");
      btnCopy.addEventListener("click", () => {
        copyPlainText(rawText);
        btnCopy.textContent = tr("copied");
        btnCopy.setAttribute("data-cd-copied", "1");
        armTimer(() => {
          if (btnCopy.isConnected) {
            btnCopy.textContent = tr("copy");
            btnCopy.removeAttribute("data-cd-copied");
          }
        }, 1200);
      });

      const btnDl = document.createElement("button");
      btnDl.type = "button";
      btnDl.className = "cd-txt-doc-btn";
      btnDl.setAttribute("data-cd-doc-act", "dl");
      btnDl.textContent = tr("dl");
      btnDl.addEventListener("click", () => {
        const blob = new Blob([rawText], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        armTimer(() => URL.revokeObjectURL(url), 1000);
      });

      acts.append(btnExp, btnCopy, btnDl);
      card.append(head, prev, acts);
      bubble.appendChild(card);
    };

    const syncBubbleFold = (bubble, scopeWBucket) => {
      if (!bubble || !bubble.isConnected) return;
      const inner = bubble.firstElementChild;
      if (!inner) return;
      const fc = inner.firstChild;
      const lc = inner.lastChild;
      const cnt = inner.childNodes.length;
      const fLen = fc && fc.nodeType === 3 ? fc.nodeValue.length : fc && fc.childNodes ? fc.childNodes.length : -1;
      const lLen = lc && lc.nodeType === 3 ? lc.nodeValue.length : lc && lc.childNodes ? lc.childNodes.length : -1;
      const prev = seenBubbleState.get(bubble);
      const fastW = typeof scopeWBucket === "number" && scopeWBucket >= 0 ? scopeWBucket : -1;
      if (
        prev &&
        prev.fc === fc &&
        prev.lc === lc &&
        prev.cnt === cnt &&
        prev.fLen === fLen &&
        prev.lLen === lLen &&
        (fastW >= 0 ? prev.scopeW === fastW : true)
      ) {
        return;
      }
      if (bubble.querySelector('button:not(.cd-um-fold-btn):not(.cd-txt-doc-btn)')) {
        return;
      }
      const wBucket = fastW >= 0 ? fastW : Math.round((bubble.offsetWidth || 0) / 16);
      const rawText = extractBlockAwareText(inner) || inner.textContent || "";
      const charLen = rawText.length;
      if (prev && prev.fc === fc && prev.lc === lc && prev.cnt === cnt && prev.charLen === charLen && prev.wBucket === wBucket) {
        prev.fLen = fLen;
        prev.lLen = lLen;
        prev.scopeW = fastW;
        return;
      }
      const lines = typeof _bus.countLinesFast === "function" ? _bus.countLinesFast(rawText) : rawText.split(/\r?\n/).length;
      const state = { fc, lc, cnt, fLen, lLen, scopeW: fastW, charLen, wBucket, lines, mayOverflow: charLen >= 150 || lines >= 7 };
      seenBubbleState.set(bubble, state);
      if (!state.mayOverflow) {
        const oldBtn = bubble.querySelector(":scope > .cd-um-fold-btn");
        if (oldBtn) oldBtn.remove();
        bubble.removeAttribute("data-cd-um-folded");
        bubble.removeAttribute("data-cd-um-user-open");
        return;
      }

      const hasRichMedia = Boolean(
        bubble.querySelector("img, picture, video, audio, [data-file-reference], [data-inline-mention-interactive]")
      );
      if (!hasRichMedia && (charLen >= DOC_CHAR_MIN || lines >= DOC_LINE_MIN)) {
        upgradeToDocCard(bubble, inner, rawText, lines);
        return;
      }

      inner.setAttribute("data-cd-um-body", "1");
      const h = inner.scrollHeight;
      let btn = bubble.querySelector(":scope > .cd-um-fold-btn");
      if (h > FOLD_H) {
        if (!bubble.hasAttribute("data-cd-um-user-open")) {
          bubble.setAttribute("data-cd-um-folded", "1");
        }
        if (!btn) {
          btn = document.createElement("button");
          btn.type = "button";
          btn.className = "cd-um-fold-btn";
          btn.setAttribute("data-cdx-ui", "1");
          btn.addEventListener("click", () => {
            const folded = bubble.getAttribute("data-cd-um-folded") === "1";
            if (folded) {
              bubble.setAttribute("data-cd-um-folded", "0");
              bubble.setAttribute("data-cd-um-user-open", "1");
              btn.textContent = tr("less");
            } else {
              bubble.setAttribute("data-cd-um-folded", "1");
              bubble.removeAttribute("data-cd-um-user-open");
              btn.textContent = tr("more");
              const r = bubble.getBoundingClientRect();
              if (r.top < 48) bubble.scrollIntoView({ block: "nearest", behavior: "instant" });
            }
          });
          bubble.appendChild(btn);
        }
        const foldedNow = bubble.getAttribute("data-cd-um-folded") === "1";
        btn.textContent = foldedNow ? tr("more") : tr("less");
      } else {
        bubble.removeAttribute("data-cd-um-folded");
        bubble.removeAttribute("data-cd-um-user-open");
        if (btn) btn.remove();
      }
    };

    const fillComposerWithText = (text) => {
      const page = _bus.getActivePage();
      const ed = (page && page.querySelector && page.querySelector('.ProseMirror[contenteditable="true"]')) || document.querySelector('.ProseMirror[contenteditable="true"]');
      if (!ed || !text) return;
      ed.focus();
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(ed);
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand("insertText", false, text);
      } catch {}
    };

    const normalizePlanArray = (arr) => {
      if (!Array.isArray(arr) || !arr.length) return null;
      const out = [];
      for (let i = 0; i < arr.length; i++) {
        const x = arr[i];
        if (!x || typeof x !== "object") continue;
        const step = x.step || x.title || x.label || x.text || x.content || "";
        if (!step) continue;
        const raw = String(x.status || x.state || "pending").toLowerCase();
        const status = raw === "completed" || raw === "done" ? "completed" : raw === "in_progress" || raw === "running" || raw === "active" ? "in_progress" : "pending";
        out.push({ step: String(step), status });
      }
      return out.length ? out : null;
    };

    const extractPlanFromPortal = (portal) => {
      if (!portal || !portal.childElementCount) return null;
      const fk = Object.keys(portal).find((k) => k.startsWith("__reactFiber"));
      if (fk) {
        const q = [portal[fk]];
        let qi = 0;
        let steps = 0;
        while (qi < q.length && steps < 90) {
          const f = q[qi++];
          if (!f) continue;
          steps++;
          const mp = f.memoizedProps;
          if (mp) {
            const found =
              normalizePlanArray(mp.item && mp.item.plan) ||
              normalizePlanArray(mp.plan) ||
              normalizePlanArray(mp.steps) ||
              normalizePlanArray(mp.todoList);
            if (found) return found;
          }
          if (f.child) q.push(f.child);
          if (f.sibling && steps < 60) q.push(f.sibling);
        }
      }
      const domItems = portal.querySelectorAll("li, [data-plan-step], [role='listitem']");
      if (domItems.length) {
        const out = [];
        for (let i = 0; i < domItems.length; i++) {
          const el = domItems[i];
          const step = (el.textContent || "").trim();
          if (!step) continue;
          const stAttr = (el.getAttribute("data-status") || el.getAttribute("data-step-status") || "").toLowerCase();
          const cls = String(el.className || "");
          const hasStrike = Boolean(el.querySelector(".line-through, del, s")) || cls.includes("line-through");
          const hasSpin = Boolean(el.querySelector(".animate-spin, .LoadingIndicator-w0ICuC, .LoadingIndicator-KBHURR, .LoadingIndicator-LKr2My, .LoadingIndicator-FXNvCq, .LoadingIndicator-IjpGh_, .LoadingIndicator-x_IkIz, .LoadingIndicator-eLPyAx, .LoadingIndicator-xL4_Ck, .LoadingIndicator-POR5MP, .LoadingIndicator-ptsUWg, .LoadingIndicator-X5dJcw, [data-loading-indicator]"));
          const status = stAttr === "completed" || stAttr === "done" || hasStrike ? "completed" : stAttr === "in_progress" || hasSpin ? "in_progress" : "pending";
          out.push({ step, status });
        }
        if (out.length) return out;
      }
      return null;
    };

    const syncStepPlanCard = (page) => {
      if (!page || !page.querySelector) return;
      const portal = page.querySelector("[data-above-composer-progress-content]");
      const existing = page.querySelector(".cd-step-plan-card[data-cdx-ui='1']");
      if (!portal || !portal.childElementCount) {
        if (existing) existing.remove();
        if (portal && portal.hasAttribute("data-cd-plan-replaced")) portal.removeAttribute("data-cd-plan-replaced");
        return;
      }
      const footer = page.querySelector("[data-thread-scroll-footer]");
      const plan = extractPlanFromPortal(portal);
      if (!plan || !footer) {
        if (existing) existing.remove();
        if (portal && portal.hasAttribute("data-cd-plan-replaced")) portal.removeAttribute("data-cd-plan-replaced");
        return;
      }
      const sig = plan.map((s) => (s.status || "pending") + ":" + (s.step || "")).join("|");
      const host = footer.querySelector("[data-composer-placement='thread']") || footer.querySelector("[data-composer-layout]");
      if (!host || !host.parentElement) {
        if (portal && portal.hasAttribute("data-cd-plan-replaced")) portal.removeAttribute("data-cd-plan-replaced");
        return;
      }
      if (portal && portal.getAttribute("data-cd-plan-replaced") !== "1") {
        portal.setAttribute("data-cd-plan-replaced", "1");
      }
      let card = existing;
      if (!card) {
        card = document.createElement("div");
        card.className = "cd-step-plan-card";
        card.setAttribute("data-cdx-ui", "1");
        card.style.marginBottom = "8px";
        if (!reduceMotion.matches && !switchPane) {
          card.setAttribute("data-cd-sp-enter", "1");
          const cRef = card;
          armTimer(() => {
            if (cRef.isConnected) cRef.removeAttribute("data-cd-sp-enter");
          }, 240);
        }
        host.parentElement.insertBefore(card, host);
      }
      if (card.getAttribute("data-cd-plan-sig") === sig) return;
      card.setAttribute("data-cd-plan-sig", sig);
      const prevRows = [...card.querySelectorAll(":scope > .cd-step-plan-row")];
      while (prevRows.length > plan.length) {
        const extra = prevRows.pop();
        if (extra) extra.remove();
      }
      for (let i = 0; i < plan.length; i++) {
        const st = plan[i];
        const status = st.status === "completed" ? "completed" : st.status === "in_progress" ? "in_progress" : "pending";
        const stepText = String(st.step || "");
        const icCls = "cd-step-ic " + (status === "completed" ? "cd-step-ic-done" : status === "in_progress" ? "cd-step-spin" : "cd-step-ic-pending");
        let row = prevRows[i];
        if (row) {
          const prevStatus = row.getAttribute("data-step-status") || "";
          if (prevStatus !== status) row.setAttribute("data-step-status", status);
          if (row.getAttribute("data-step-text") !== stepText) row.setAttribute("data-step-text", stepText);
          const ic = row.querySelector(":scope > .cd-step-ic");
          if (ic) {
            if (ic.className !== icCls) ic.className = icCls;
            if (prevStatus && prevStatus !== "completed" && status === "completed" && !reduceMotion.matches) {
              ic.setAttribute("data-cd-check-draw", "1");
              armTimer(() => {
                if (ic.isConnected) ic.removeAttribute("data-cd-check-draw");
              }, 220);
            }
          }
          const lbl = row.querySelector(":scope > .cd-step-label");
          if (lbl && lbl.textContent !== stepText) lbl.textContent = stepText;
          let pill = row.querySelector(":scope > .cd-step-insert-pill");
          if (status === "pending") {
            const insTxt = tr("insert");
            if (!pill) {
              pill = document.createElement("span");
              pill.className = "cd-step-insert-pill";
              pill.textContent = insTxt;
              row.appendChild(pill);
            } else if (pill.textContent !== insTxt) {
              pill.textContent = insTxt;
            }
          } else if (pill) {
            pill.remove();
          }
        } else {
          row = document.createElement("div");
          row.className = "cd-step-plan-row";
          row.setAttribute("data-step-status", status);
          row.setAttribute("data-step-text", stepText);
          const ic = document.createElement("span");
          ic.className = icCls;
          ic.setAttribute("aria-hidden", "true");
          const lbl = document.createElement("span");
          lbl.className = "cd-step-label";
          lbl.textContent = stepText;
          row.append(ic, lbl);
          if (status === "pending") {
            const pill = document.createElement("span");
            pill.className = "cd-step-insert-pill";
            pill.textContent = tr("insert");
            row.appendChild(pill);
          }
          row.addEventListener("click", () => {
            if (row.getAttribute("data-step-status") === "pending") {
              fillComposerWithText(row.getAttribute("data-step-text") || "");
            }
          });
          card.appendChild(row);
        }
      }
    };

    const syncExpRailBtn = (btn) => {
      if (!btn || !btn.isConnected) return;
      const next = btn.nextElementSibling;
      if (!next) return;
      if (btn.getAttribute("aria-expanded") === "true") {
        if (!next.hasAttribute("data-cd-exp-rail")) next.setAttribute("data-cd-exp-rail", "1");
      } else if (next.hasAttribute("data-cd-exp-rail")) {
        next.removeAttribute("data-cd-exp-rail");
      }
    };
    _bus.syncExpRailBtn = syncExpRailBtn;

    const seenInlineCodes = new WeakMap();
    const SHELL_OR_REGEX_RE = /[{}();|[\]^*+?=]|(?:^|\s)(?:awk|sed|grep|rg|perl|echo|printf|export)\b/;
    const ESCAPED_CURRENCY_RE = /\\\$(?=\d)/;
    const PURE_CURRENCY_SPAN_RE =
      /^[~≈+-]?\\\$\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbBtT%a-zA-Z/-]+)?(?:\s*(?:[-–—~→/]|to)\s*[~≈+-]?\\?\$?\d[\d,]*(?:\.\d+)?(?:\s*[kKmMbBtT%a-zA-Z/-]+)?)?$/;

    const sanitizeOneInlineCode = (c) => {
      if (!c || c.childElementCount > 0) return;
      const txt = c.textContent || "";
      if (seenInlineCodes.get(c) === txt) return;
      seenInlineCodes.set(c, txt);
      if (txt.length < 3 || txt.length > 64 || !ESCAPED_CURRENCY_RE.test(txt)) return;
      if (c.hasAttribute("data-language") || c.classList.contains("CodeContent-ybJ8Tl")) return;
      if (c.closest("pre, [data-code-block], .CodeSurface-UAMd1A")) return;
      const trimmed = txt.trim();
      if (SHELL_OR_REGEX_RE.test(trimmed) || !PURE_CURRENCY_SPAN_RE.test(trimmed)) return;
      if (!c.hasAttribute("data-cd-raw-code")) c.setAttribute("data-cd-raw-code", txt);
      const cleaned = txt.replace(/\\\$(?=\d)/g, () => "$");
      c.textContent = cleaned;
      seenInlineCodes.set(c, cleaned);
    };

    const sanitizeEscapedCurrencyCodes = (scope) => {
      if (!scope) return;
      if (scope.tagName === "CODE") {
        sanitizeOneInlineCode(scope);
        return;
      }
      if (!scope.querySelectorAll) return;
      const inAnswer = Boolean(
        scope.closest &&
          scope.closest('[data-turn-response="answer"], [data-local-conversation-final-assistant="true"], [data-markdown-text-style="assistant-message"]')
      );
      const codes = scope.querySelectorAll(
        inAnswer
          ? "code"
          : '[data-turn-response="answer"] code, [data-local-conversation-final-assistant="true"] code, [data-markdown-text-style="assistant-message"] code'
      );
      for (let i = 0; i < codes.length; i++) sanitizeOneInlineCode(codes[i]);
    };

    const syncCompactReceipts = (scope) => {
      if (!scope) return;
      if (scope.matches && scope.matches("[data-turn-compact-item], [data-compact-turn-receipt]")) {
        if (!scope.classList.contains("cd-compact-receipt")) scope.classList.add("cd-compact-receipt");
      }
      if (!scope.querySelectorAll) return;
      const nodes = scope.querySelectorAll("[data-turn-compact-item], [data-compact-turn-receipt]");
      for (let i = 0; i < nodes.length; i++) {
        if (!nodes[i].classList.contains("cd-compact-receipt")) {
          nodes[i].classList.add("cd-compact-receipt");
        }
      }
    };

    const syncExpandedRails = (scope) => {
      if (!scope) return;
      if (scope.hasAttribute && scope.hasAttribute("data-turn-disclosure-button")) {
        syncExpRailBtn(scope);
      }
      if (!scope.querySelectorAll) return;
      const btns = scope.querySelectorAll("[data-turn-disclosure-button]");
      for (let i = 0; i < btns.length; i++) syncExpRailBtn(btns[i]);
    };

    const syncTimelineRoots = (roots) => {
      if (!roots || !roots.length) return;
      for (let i = 0; i < roots.length; i++) {
        const r = roots[i];
        if (!r || !r.isConnected) continue;
        sanitizeEscapedCurrencyCodes(r);
        syncCompactReceipts(r);
        syncExpandedRails(r);
      }
    };
    _bus.syncTimelineRoots = syncTimelineRoots;

    const bindViewportTracker = (vp) => {
      if (!vp || boundViewports.has(vp)) return;
      let bottomCheckTimer = 0;
      const scheduleBottomCheck = () => {
        if (!navDetached) return;
        if (bottomCheckTimer) window.clearTimeout(bottomCheckTimer);
        bottomCheckTimer = window.setTimeout(() => {
          bottomCheckTimer = 0;
          if (!navDetached || !vp.isConnected) return;
          const distBottom = vp.scrollHeight - vp.scrollTop - vp.clientHeight;
          if (distBottom <= 24 && performance.now() > navDetachedUntil - 5800) {
            navDetached = false;
            navDetachedUntil = 0;
          }
        }, 120);
      };
      const onWheel = (ev) => {
        if (ev.deltaY < -2) {
          cancelSendFollow();
          clearOptimisticBubble();
          navDetached = true;
          navDetachedUntil = performance.now() + 6500;
        } else if (ev.deltaY > 2 && navDetached) {
          scheduleBottomCheck();
        }
      };
      const onPointerScroll = (ev) => {
        if (ev.target !== vp) return;
        const r = vp.getBoundingClientRect();
        if (ev.clientX >= r.right - 22 && ev.clientX <= r.right + 4) {
          cancelSendFollow();
          navDetached = true;
          navDetachedUntil = performance.now() + 6500;
        }
      };
      const onScroll = () => {
        if (!navDetached) return;
        scheduleBottomCheck();
      };
      vp.addEventListener("wheel", onWheel, { passive: true });
      vp.addEventListener("pointerdown", onPointerScroll, { capture: true, passive: true });
      vp.addEventListener("scroll", onScroll, { passive: true });
      boundViewports.set(vp, () => {
        if (bottomCheckTimer) window.clearTimeout(bottomCheckTimer);
        vp.removeEventListener("wheel", onWheel);
        vp.removeEventListener("pointerdown", onPointerScroll, true);
        vp.removeEventListener("scroll", onScroll);
      });
    };

    const flashNearestBubble = (vp, prevScrollTop, tries) => {
      if (!vp || !vp.isConnected) return;
      if (tries < 6 && Math.abs(vp.scrollTop - prevScrollTop) < 4) {
        armTimer(() => flashNearestBubble(vp, prevScrollTop, tries + 1), 65);
        return;
      }
      const vr = vp.getBoundingClientRect();
      const bubbles = vp.querySelectorAll('[data-user-message-bubble="true"]');
      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < bubbles.length; i++) {
        const r = bubbles[i].getBoundingClientRect();
        if (r.height <= 0) continue;
        const d = Math.abs(r.top - (vr.top + 16));
        if (d < bestDist) {
          bestDist = d;
          best = bubbles[i];
        }
      }
      if (best) {
        best.classList.remove("cd-scroll-flash");
        requestAnimationFrame(() => {
          if (!best.isConnected) return;
          best.classList.add("cd-scroll-flash");
          armTimer(() => best.classList.remove("cd-scroll-flash"), 980);
        });
      }
    };

    const onNavRailClick = (ev) => {
      const t = ev.target;
      if (!t || !t.closest) return;
      const footerBtn = t.closest("[data-thread-scroll-footer] button");
      if (
        footerBtn &&
        (footerBtn.matches('button[aria-label="Scroll to bottom"], button[aria-label*="bottom" i]') ||
          (!footerBtn.closest("[data-composer-body], [data-composer-request-card], .cd-step-plan-card, [data-cd-comp-footer]") &&
            footerBtn.querySelector("svg") &&
            !(footerBtn.textContent || "").trim()))
      ) {
        navDetached = false;
        navDetachedUntil = 0;
        return;
      }
      const item = t.closest('[data-thread-user-message-navigation-rail-list] button, [data-floating-navigation-rail-list] button');
      if (!item) return;
      cancelSendFollow();
      navDetached = true;
      navDetachedUntil = performance.now() + 6500;
      const page = _bus.getActivePage();
      const pane = _bus.getActiveMainPane();
      const vp =
        (page && page.querySelector && page.querySelector("[data-app-action-timeline-scroll]")) ||
        (pane && pane.querySelector && pane.querySelector("[data-app-action-timeline-scroll]"));
      if (vp) {
        const before = vp.scrollTop;
        armTimer(() => flashNearestBubble(vp, before, 0), 65);
      }
    };

    const onNavKey = (ev) => {
      const ae = document.activeElement;
      if (ae && (ae.isContentEditable || ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) return;
      if (ev.key === "PageUp" || ev.key === "Home" || ev.key === "ArrowUp") {
        cancelSendFollow();
        navDetached = true;
        navDetachedUntil = performance.now() + 6500;
      } else if (ev.key === "End" || ev.key === "PageDown" || ev.key === "ArrowDown") {
        const page = _bus.getActivePage();
        const vp = (page && page.querySelector && page.querySelector("[data-app-action-timeline-scroll]")) || document.querySelector("[data-app-action-timeline-scroll]");
        if (vp && vp.scrollHeight - vp.scrollTop - vp.clientHeight <= 24) {
          navDetached = false;
          navDetachedUntil = 0;
        }
      }
    };

    const syncMessages = () => {
      if (_bus.gen !== window.__cdxPatchGen) return;
      for (const [k, detach] of boundViewports) {
        if (!k.isConnected) {
          detach();
          boundViewports.delete(k);
        }
      }
      const page = _bus.getActivePage();
      if (!page || !page.querySelectorAll) return;
      const vp = page.querySelector("[data-app-action-timeline-scroll]");
      if (vp) bindViewportTracker(vp);
      const vpHydrated = Boolean(vp && hydratedViewports.has(vp));

      const bubbles = page.querySelectorAll('[data-user-message-bubble="true"]');
      const now = performance.now();
      const recentSend = now - lastSendAt < 5000;
      let justLaunched = false;
      if (cachedScopePage !== page || cachedScopeW < 0) {
        cachedScopePage = page;
        cachedScopeW = page.offsetWidth ? Math.round(page.offsetWidth / 16) : -1;
      }
      const scopeW = cachedScopeW;
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!animatedBubbles.has(b)) {
          animatedBubbles.add(b);
          if (i === bubbles.length - 1) {
            if (recentSend) {
              const isExistingPreSend = Boolean(optSeenBubbles && optSeenBubbles.has(b));
              const bubbleNorm = (b.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
              const matchesOpt =
                !isExistingPreSend &&
                (!optExpectedNorm ||
                  bubbleNorm === optExpectedNorm ||
                  bubbleNorm.startsWith(optExpectedNorm.slice(0, 24)) ||
                  bubbles.length > optBaseCount);
              if (matchesOpt) {
                const hadOptBubble = Boolean(optBubbleEl);
                const optTopBefore = hadOptBubble ? optBubbleEl.getBoundingClientRect().top : 0;
                lastSendAt = 0;
                justLaunched = true;
                clearOptimisticBubble();
                if (hadOptBubble) {
                  if (typeof _bus.clearSendingIfEmpty === "function") _bus.clearSendingIfEmpty();
                  stabilizeAfterSend(b);
                  const turn = b.closest("[data-virtualized-turn]");
                  if (!reduceMotion.matches && !document.hidden && optTopBefore > 0) {
                    const realTop = b.getBoundingClientRect().top;
                    const handoffDy = Math.round(optTopBefore - realTop);
                    if (handoffDy >= 8 && handoffDy <= 180) {
                      if (turn) turn.classList.add("cd-turn-flight-unclip");
                      b.style.setProperty("--cd-handoff-y", handoffDy + "px");
                      b.classList.add("cd-opt-handoff-settle");
                      const endSettle = () => {
                        b.removeEventListener("animationend", endSettle);
                        b.classList.remove("cd-opt-handoff-settle");
                        b.style.removeProperty("--cd-handoff-y");
                        if (turn && turn.isConnected) turn.classList.remove("cd-turn-flight-unclip");
                      };
                      b.addEventListener("animationend", endSettle);
                      armTimer(endSettle, 240);
                    }
                  }
                  if (turn) {
                    const nextTurn = turn.nextElementSibling;
                    turn.classList.add("cd-turn-launched");
                    if (nextTurn && nextTurn.hasAttribute && nextTurn.hasAttribute("data-virtualized-turn")) {
                      nextTurn.classList.add("cd-turn-launched");
                    }
                    armTimer(() => {
                      if (turn.isConnected) turn.classList.remove("cd-turn-launched");
                      if (nextTurn && nextTurn.isConnected) nextTurn.classList.remove("cd-turn-launched");
                    }, 560);
                  }
                } else {
                  flyInUserBubble(b, 0);
                }
              }
            } else if (
              vpHydrated &&
              !switchPane &&
              !navDetached &&
              vp &&
              !(typeof _bus.isScrollQuiet === "function" && _bus.isScrollQuiet()) &&
              page.querySelector('[data-composer-body] button[aria-label*="stop" i], [data-composer-body] button.bg-neutral-solid, [data-response-starting], [data-shimmer-visibility-root]')
            ) {
              const dist = Math.max(0, vp.scrollHeight - vp.scrollTop - vp.clientHeight);
              if (dist <= 480) {
                stickViewportToBottom(vp, true);
                armSendFollowGuard(vp);
              }
            }
          }
        }
        if (!justLaunched) syncBubbleFold(b, scopeW);
      }
      if (vp && !vpHydrated) hydratedViewports.add(vp);
      if (justLaunched) {
        armTimer(syncMessages, 120);
        return;
      }

      const answers = page.querySelectorAll('[data-turn-response="answer"], [data-local-conversation-final-assistant="true"]');
      const allowAnsReveal = now < lastAnswerRevealUntil;
      for (let i = 0; i < answers.length; i++) {
        const a = answers[i];
        if (!animatedAnswers.has(a)) {
          animatedAnswers.add(a);
          if (allowAnsReveal && i === answers.length - 1 && !document.hidden) {
            lastAnswerRevealUntil = 0;
            if (!navDetached && vp) {
              stickViewportToBottom(vp, true);
              armSendFollowGuard(vp);
            }
            if (!reduceMotion.matches) {
              a.classList.add("cd-assistant-reveal");
              armTimer(() => a.classList.remove("cd-assistant-reveal"), 220);
            }
          }
        }
      }

      if (!vpHydrated) {
        sanitizeEscapedCurrencyCodes(page);
        syncCompactReceipts(page);
        syncExpandedRails(page);
      }
      syncStepPlanCard(page);
    };

    onNavKey.__cdxInternal = true;
    document.addEventListener("click", onNavRailClick, true);
    document.addEventListener("keydown", onNavKey, true);

    _bus.messageKick = syncMessages;
    _bus.slowTicks.push(syncMessages);
    _bus.langHandlers.push(() => {
      document.querySelectorAll('[data-user-message-bubble="true"]').forEach((b) => {
        const btn = b.querySelector(":scope > .cd-um-fold-btn");
        if (btn) btn.textContent = b.getAttribute("data-cd-um-folded") === "1" ? tr("more") : tr("less");
      });
      document.querySelectorAll(".cd-txt-doc-card").forEach((card) => {
        const sub = card.querySelector(".cd-txt-doc-sub");
        if (sub) {
          const ln = sub.getAttribute("data-cd-doc-lines");
          const sz = sub.getAttribute("data-cd-doc-size");
          if (ln && sz) sub.textContent = `${tr("lines", ln)} · ${sz}`;
        }
        const exp = card.getAttribute("data-expanded") === "1";
        const bExp = card.querySelector('[data-cd-doc-act="expand"]');
        if (bExp) bExp.textContent = exp ? tr("collapse") : tr("expand");
        const bCopy = card.querySelector('[data-cd-doc-act="copy"]');
        if (bCopy && bCopy.getAttribute("data-cd-copied") !== "1") bCopy.textContent = tr("copy");
        const bDl = card.querySelector('[data-cd-doc-act="dl"]');
        if (bDl) bDl.textContent = tr("dl");
      });
      document.querySelectorAll(".cd-step-insert-pill").forEach((pill) => {
        pill.textContent = tr("insert");
      });
    });

    onClean(() => {
      endSwitch();
      cancelSendFollow();
      clearOptimisticBubble();
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      for (const [, detach] of boundViewports) detach();
      boundViewports.clear();
      document.removeEventListener("click", onNavRailClick, true);
      document.removeEventListener("keydown", onNavKey, true);
      window.removeEventListener("resize", onResizeScope);
      document.querySelectorAll(".cd-um-fold-btn, .cd-txt-doc-card, .cd-step-plan-card[data-cdx-ui='1']").forEach((el) => el.remove());
      document.querySelectorAll('[data-user-message-bubble="true"]').forEach((b) => {
        b.removeAttribute("data-cd-um-folded");
        b.removeAttribute("data-cd-um-user-open");
        b.classList.remove("cd-imessage-launch", "cd-opt-handoff-settle", "cd-scroll-flash");
        b.style.removeProperty("--cd-fly-x");
        b.style.removeProperty("--cd-fly-y");
        b.style.removeProperty("--cd-handoff-y");
        if (b.firstElementChild) {
          b.firstElementChild.style.display = "";
          b.firstElementChild.removeAttribute("data-cd-um-body");
        }
      });
      document.querySelectorAll(".cd-imessage-stream-shift").forEach((el) => {
        el.classList.remove("cd-imessage-stream-shift");
        el.style.removeProperty("--cd-stream-push");
      });
      document.querySelectorAll(".cd-composer-fired, .cd-turn-launched, .cd-turn-flight-unclip, .cd-assistant-reveal").forEach((el) => {
        el.classList.remove("cd-composer-fired", "cd-turn-launched", "cd-turn-flight-unclip", "cd-assistant-reveal");
      });
      document.querySelectorAll('[data-cd-exp-rail="1"]').forEach((el) => el.removeAttribute("data-cd-exp-rail"));
      document.querySelectorAll('[data-cd-plan-replaced="1"]').forEach((el) => el.removeAttribute("data-cd-plan-replaced"));
      document.querySelectorAll("[data-cd-raw-code]").forEach((el) => {
        el.textContent = el.getAttribute("data-cd-raw-code") || "";
        el.removeAttribute("data-cd-raw-code");
      });
      document.querySelectorAll(".cd-compact-receipt").forEach((el) => el.classList.remove("cd-compact-receipt"));
    });

    try {
      const initPage = _bus.getActivePage();
      if (initPage && initPage.querySelectorAll) {
        initPage.querySelectorAll('[data-user-message-bubble="true"]').forEach((b) => animatedBubbles.add(b));
        initPage.querySelectorAll('[data-turn-response="answer"], [data-local-conversation-final-assistant="true"]').forEach((a) => animatedAnswers.add(a));
      }
      syncMessages();
    } catch {}
  })();

  (function initNewDivider() {
    const LABEL = { en: "New", "zh-CN": "新消息", "zh-TW": "新訊息", ja: "新着", ko: "새 메시지" };
    const MAX_TRACKED = 60;
    const MIN_AWAY_MS = 1000;
    const seenTailByTid = new Map();
    let currentTid = "";
    let hiddenSince = document.hidden ? performance.now() : 0;
    let pendingCheckUntil = 0;
    let routeClearTimer = 0;
    let leaveTimer = 0;
    let activeDiv = null;
    let activeTurn = null;

    const headNormText = (el) => {
      if (!el) return "";
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let out = "";
      let node;
      while ((node = tw.nextNode()) && out.length < 44) {
        const s = (node.nodeValue || "").replace(/\s+/g, " ").trim();
        if (s) out += (out ? " " : "") + s;
      }
      return out.slice(0, 40);
    };

    const nodeFingerprint = (el) => {
      const kind = el.hasAttribute("data-user-message-bubble") ? "U" : "A";
      return kind + ":" + headNormText(el);
    };

    const getTurnNodes = (page) =>
      page.querySelectorAll('[data-user-message-bubble="true"], [data-turn-response="answer"], [data-local-conversation-final-assistant="true"]');

    const getTailFingerprints = (nodes) => {
      const len = nodes.length;
      if (!len) return [];
      const start = Math.max(0, len - 3);
      const fps = [];
      for (let i = start; i < len; i++) fps.push(nodeFingerprint(nodes[i]));
      return fps;
    };

    const saveSeen = (tid, fps, now) => {
      if (!tid || !fps.length) return;
      if (seenTailByTid.has(tid)) seenTailByTid.delete(tid);
      seenTailByTid.set(tid, { fps, lastAt: now });
      while (seenTailByTid.size > MAX_TRACKED) {
        const firstKey = seenTailByTid.keys().next().value;
        seenTailByTid.delete(firstKey);
      }
    };

    const findFirstNewAssistant = (nodes, prevFps) => {
      if (!nodes.length || !prevFps || !prevFps.length) return null;
      let matchIdx = -1;
      for (let k = prevFps.length - 1; k >= 0 && matchIdx < 0; k--) {
        const anchor = prevFps[k];
        if (!anchor) continue;
        for (let i = nodes.length - 1; i >= 0; i--) {
          if (nodeFingerprint(nodes[i]) === anchor) {
            matchIdx = i;
            break;
          }
        }
      }
      if (matchIdx < 0 || matchIdx >= nodes.length - 1) return null;
      for (let i = matchIdx + 1; i < nodes.length; i++) {
        if (!nodes[i].hasAttribute("data-user-message-bubble")) return nodes[i];
      }
      return null;
    };

    const clearDivider = (immediate) => {
      if (leaveTimer) {
        window.clearTimeout(leaveTimer);
        leaveTimer = 0;
      }
      const div = activeDiv;
      activeDiv = null;
      activeTurn = null;
      if (!div || !div.isConnected) return;
      if (immediate) {
        div.remove();
        return;
      }
      div.classList.add("cd-new-leaving");
      leaveTimer = window.setTimeout(() => {
        leaveTimer = 0;
        if (div.isConnected) div.remove();
      }, 190);
    };

    const insertDividerBefore = (target) => {
      if (!target || !target.parentElement) return;
      clearDivider(true);
      const vTurn = target.closest && target.closest("[data-virtualized-turn]");
      const useFloat = Boolean(vTurn && vTurn.parentElement);
      const anchor = useFloat ? vTurn : target;
      const div = document.createElement("div");
      div.className = "cd-new-divider";
      div.setAttribute("data-cdx-ui", "1");
      div.setAttribute("role", "separator");
      if (useFloat) {
        const mt = parseFloat(vTurn.style && vTurn.style.marginTop ? vTurn.style.marginTop : "0") || 0;
        div.setAttribute("data-cd-new-float", mt >= 20 ? "gap" : "top");
      }
      const lbl = LABEL[_bus.getLocale()] || LABEL.en;
      div.setAttribute("aria-label", lbl);
      div.innerHTML = `<div class="cd-new-track"><span class="cd-new-line cd-new-line-l"></span><span class="cd-new-label">${lbl}</span><span class="cd-new-line cd-new-line-r"></span></div>`;
      anchor.parentElement.insertBefore(div, anchor);
      activeDiv = div;
      activeTurn = useFloat ? vTurn : anchor;
    };

    const syncDivider = () => {
      if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
      const tid = _bus.getActiveThreadId();
      if (!tid) {
        if (!routeClearTimer) {
          routeClearTimer = window.setTimeout(() => {
            routeClearTimer = 0;
            if (!_bus.getActiveThreadId()) {
              currentTid = "";
              clearDivider(true);
            }
          }, 300);
        }
        return;
      }
      if (routeClearTimer) {
        window.clearTimeout(routeClearTimer);
        routeClearTimer = 0;
      }
      if (activeDiv && (!activeDiv.isConnected || (activeTurn && !activeTurn.isConnected))) {
        clearDivider(true);
      }
      const page = _bus.getActivePage();
      if (!page || !page.querySelectorAll) return;
      const nodes = getTurnNodes(page);
      const fps = getTailFingerprints(nodes);
      const now = performance.now();

      if (tid !== currentTid) {
        if (currentTid && seenTailByTid.has(currentTid)) {
          const old = seenTailByTid.get(currentTid);
          old.lastAt = now;
        }
        clearDivider(true);
        currentTid = tid;
        const prev = seenTailByTid.get(tid);
        const awayMs = prev ? now - prev.lastAt : 0;
        pendingCheckUntil = prev && awayMs >= MIN_AWAY_MS ? now + 1600 : 0;
      }

      const prev = seenTailByTid.get(tid);
      if (prev && nodes.length > 0 && now <= pendingCheckUntil) {
        const firstNew = findFirstNewAssistant(nodes, prev.fps);
        if (firstNew) {
          insertDividerBefore(firstNew);
          pendingCheckUntil = 0;
          saveSeen(tid, fps, now);
          return;
        }
      }

      if (fps.length > 0 && now > pendingCheckUntil) {
        saveSeen(tid, fps, now);
      }
    };

    const onVisWake = () => {
      const now = performance.now();
      if (document.hidden) {
        hiddenSince = now;
        return;
      }
      const hiddenDur = hiddenSince ? now - hiddenSince : 0;
      hiddenSince = 0;
      if (currentTid && hiddenDur >= MIN_AWAY_MS) {
        pendingCheckUntil = now + 1800;
      }
    };

    const onSendKey = (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
        const ae = document.activeElement;
        if (!ae || !ae.closest || !ae.closest("[data-composer-input]")) return;
        if (ae.getAttribute && ae.getAttribute("aria-controls") && document.getElementById(ae.getAttribute("aria-controls"))) {
          return;
        }
        const compBody = ae.closest("[data-composer-body]");
        const hasContent =
          (ae.textContent || "").trim().length > 0 ||
          Boolean(compBody && compBody.hasAttribute("data-cd-paste-ready"));
        if (!hasContent) return;
        clearDivider(false);
      }
    };

    onSendKey.__cdxInternal = true;
    document.addEventListener("keydown", onSendKey, true);
    _bus.clearNewDivider = () => clearDivider(false);
    _bus.dividerKick = syncDivider;
    _bus.visHandlers.push(onVisWake);
    _bus.slowTicks.push(syncDivider);
    _bus.langHandlers.push(() => {
      if (activeDiv && activeDiv.isConnected) {
        const lbl = LABEL[_bus.getLocale()] || LABEL.en;
        activeDiv.setAttribute("aria-label", lbl);
        const lb = activeDiv.querySelector(".cd-new-label");
        if (lb) lb.textContent = lbl;
      }
    });

    onClean(() => {
      if (routeClearTimer) window.clearTimeout(routeClearTimer);
      if (leaveTimer) window.clearTimeout(leaveTimer);
      document.removeEventListener("keydown", onSendKey, true);
      seenTailByTid.clear();
      clearDivider(true);
    });

    try {
      syncDivider();
    } catch {}
  })();

  (function initOfficialQuotaClean() {
    const removeLegacyRail = () => {
      document.querySelectorAll(".cd-rail, .cd-rail-btn").forEach((el) => el.remove());
      if (_rootEl.hasAttribute("data-cd-rail")) _rootEl.removeAttribute("data-cd-rail");
      if (_rootEl.hasAttribute("data-cd-rail-pad")) _rootEl.removeAttribute("data-cd-rail-pad");
    };

    _bus.railKick = removeLegacyRail;

    onClean(() => {
      removeLegacyRail();
    });

    try {
      removeLegacyRail();
    } catch {}
  })();

  (function initObserverAndCleanup() {
    const Z_SKIP = 1;
    const Z_PROSE = 2;
    const Z_SIDEBAR = 4;
    const Z_COMPOSER = 8;
    const Z_TIMELINE = 16;
    const Z_SHELL = 32;

    let dShell = false;
    let dComp = false;
    let dCompUrgent = false;
    let dMsg = false;
    let dDiv = false;
    let dRail = false;
    let dStyle = false;
    let dLang = false;
    let dPop = false;
    const pendingImgRoots = new Set();
    const pendingTimelineRoots = new Set();
    let rafId = 0;
    let scrollDeferTimer = 0;
    let scrollQuietUntil = 0;
    let typingQuietUntil = 0;
    let sendActiveUntil = 0;
    let navQuietUntil = 0;
    let styleFlushTimer = 0;
    let sendMicroQueued = false;
    _bus.isTypingQuiet = () => performance.now() < typingQuietUntil;
    _bus.isScrollQuiet = () => performance.now() < scrollQuietUntil;
    _bus.isInteractionQuiet = () => {
      const until = scrollQuietUntil > typingQuietUntil ? scrollQuietUntil : typingQuietUntil;
      return performance.now() < until;
    };
    _bus.isStyleQuiet = () => {
      const now = performance.now();
      return now < navQuietUntil || now < sendActiveUntil || now < scrollQuietUntil || now < typingQuietUntil;
    };
    _bus.markNavQuiet = (ms) => {
      const next = performance.now() + (ms || 420);
      if (next > navQuietUntil) navQuietUntil = next;
    };
    _bus.markSendActive = () => {
      sendActiveUntil = performance.now() + 4000;
      scrollQuietUntil = 0;
      typingQuietUntil = 0;
      if (scrollDeferTimer) {
        window.clearTimeout(scrollDeferTimer);
        scrollDeferTimer = 0;
      }
    };

    const scheduleStyleFlush = (delayMs) => {
      if (styleFlushTimer) return;
      styleFlushTimer = window.setTimeout(() => {
        styleFlushTimer = 0;
        if (_bus.gen !== window.__cdxPatchGen) return;
        if (_bus.isStyleQuiet()) {
          scheduleStyleFlush(260);
          return;
        }
        dStyle = false;
        for (let i = 0; i < _bus.styleHandlers.length; i++) {
          try {
            _bus.styleHandlers[i]();
          } catch {}
        }
      }, delayMs || 220);
    };

    const queueSendMicro = () => {
      if (sendMicroQueued || document.hidden) return;
      sendMicroQueued = true;
      queueMicrotask(() => {
        sendMicroQueued = false;
        if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
        dMsg = false;
        if (typeof _bus.messageKick === "function") _bus.messageKick();
      });
    };

    let prevTarget = null;
    let prevZone = 0;
    const zoneCache = new WeakMap();

    const classifyZone = (el) => {
      if (!el || el.nodeType !== 1) return Z_SHELL;
      if (el === prevTarget) return prevZone;
      if (el === document.body || el === _rootEl || el.id === "root") {
        prevTarget = el;
        prevZone = Z_SHELL;
        return Z_SHELL;
      }
      const cached = zoneCache.get(el);
      if (cached !== undefined) {
        prevTarget = el;
        prevZone = cached;
        return cached;
      }
      let z = Z_SHELL;
      if (
        el.closest(
          '[data-cdx-ui="1"], [data-thread-user-message-navigation-rail-list], [data-floating-navigation-rail-list], nav[aria-label="User messages"], [data-composer-input]'
        )
      ) {
        z = Z_SKIP;
      } else if (el.closest('[data-turn-response="answer"], [data-local-conversation-final-assistant], .MarkdownRoot-rZKhxa')) {
        z = Z_PROSE;
      } else if (el.closest("[data-virtualized-turn], [data-app-action-timeline-scroll], .thread-scroll-container")) {
        z = Z_TIMELINE;
      } else if (el.closest(".app-shell-left-panel")) {
        z = Z_SIDEBAR;
      } else if (el.closest("[data-composer-body]")) {
        z = Z_COMPOSER;
      }
      zoneCache.set(el, z);
      prevTarget = el;
      prevZone = z;
      return z;
    };

    const SCROLL_SCOPE_SEL =
      "[data-app-action-timeline-scroll], .thread-scroll-container, .scrollContainer-fG6qEo, .Navigation-bibgtK, [data-app-action-sidebar-scroll], [data-floating-navigation-rail-list]";

    let scrollClassTimer = 0;
    let activeScrollHost = null;
    let lastScrollEl = null;
    let lastScrollHost = null;
    let activeCompEl = null;

    const clearScrollingFlag = () => {
      if (scrollClassTimer) {
        window.clearTimeout(scrollClassTimer);
        scrollClassTimer = 0;
      }
      if (activeScrollHost) {
        if (activeScrollHost.isConnected) activeScrollHost.removeAttribute("data-cd-scrolling");
        activeScrollHost = null;
      }
    };

    const markScrollingActive = (host) => {
      if (!host || !host.isConnected) return;
      if (activeScrollHost && activeScrollHost !== host) {
        if (activeScrollHost.isConnected) activeScrollHost.removeAttribute("data-cd-scrolling");
        activeScrollHost = null;
      }
      if (!activeScrollHost) {
        activeScrollHost = host;
        host.setAttribute("data-cd-scrolling", "1");
      }
      if (scrollClassTimer) window.clearTimeout(scrollClassTimer);
      scrollClassTimer = window.setTimeout(() => {
        scrollClassTimer = 0;
        clearScrollingFlag();
      }, 150);
    };

    const resolveScrollHost = (t) => {
      if (!t || t.nodeType !== 1) return null;
      if (t === lastScrollEl) return lastScrollHost;
      lastScrollEl = t;
      lastScrollHost = t.matches(SCROLL_SCOPE_SEL) ? t : t.closest ? t.closest(SCROLL_SCOPE_SEL) : null;
      return lastScrollHost;
    };

    const onAnyScroll = (ev) => {
      const t = ev.target;
      if (!t || t === document || t.nodeType !== 1) return;
      if (performance.now() < sendActiveUntil) return;
      const host = t === lastScrollEl ? lastScrollHost : t.matches(SCROLL_SCOPE_SEL) ? t : null;
      if (host) {
        lastScrollEl = t;
        lastScrollHost = host;
        scrollQuietUntil = performance.now() + 180;
        markScrollingActive(host);
      }
    };

    const onAnyWheel = (ev) => {
      const t = ev.target;
      if (!t || t.nodeType !== 1) return;
      const host = resolveScrollHost(t);
      if (host) {
        scrollQuietUntil = performance.now() + 180;
        markScrollingActive(host);
      }
    };

    const onClearScrollOnInteract = () => {
      if (activeScrollHost) clearScrollingFlag();
    };
    onClearScrollOnInteract.__cdxInternal = true;

    const onCompFocusIn = (ev) => {
      const t = ev.target;
      activeCompEl = t && t.closest ? t.closest("[data-composer-input]") : null;
    };
    const onCompFocusOut = (ev) => {
      if (activeCompEl && (ev.target === activeCompEl || (ev.target && activeCompEl.contains(ev.target)))) {
        activeCompEl = null;
      }
    };

    const onTypingActivity = (ev) => {
      const t = ev.target;
      if (!t) return;
      const inComp = Boolean(
        (activeCompEl && (t === activeCompEl || activeCompEl.contains(t))) ||
          (t.closest && t.closest("[data-composer-input]"))
      );
      if (!inComp) return;
      if (ev.type === "keydown") {
        if (ev.key === "Enter" || ev.key === "Escape") {
          typingQuietUntil = 0;
          return;
        }
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      }
      typingQuietUntil = performance.now() + 450;
    };
    onTypingActivity.__cdxInternal = true;

    const onTypingPaste = (ev) => {
      const t = ev.target;
      if (t && t.closest && t.closest("[data-composer-input]")) {
        typingQuietUntil = 0;
      }
    };

    const flush = () => {
      rafId = 0;
      if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
      if (dPop) {
        dPop = false;
        if (typeof _bus.popoverKick === "function") {
          try {
            _bus.popoverKick();
          } catch {}
        }
      }
      if (dCompUrgent) {
        dCompUrgent = false;
        dComp = false;
        if (typeof _bus.composerKick === "function") {
          try {
            _bus.composerKick();
          } catch {}
        }
      }
      const now = performance.now();
      const quietUntil = scrollQuietUntil > typingQuietUntil ? scrollQuietUntil : typingQuietUntil;
      if (now < quietUntil) {
        if (!scrollDeferTimer) {
          scrollDeferTimer = window.setTimeout(() => {
            scrollDeferTimer = 0;
            if (!document.hidden && _bus.gen === window.__cdxPatchGen) scheduleFlush();
          }, Math.max(24, Math.ceil(quietUntil - now) + 12));
        }
        return;
      }
      if (dLang) {
        dLang = false;
        if (typeof _bus.invalidateLocale === "function") _bus.invalidateLocale();
        if (typeof _bus.fireLangHandlers === "function") _bus.fireLangHandlers();
      }
      if (dShell) {
        dShell = false;
        if (typeof _bus.shellKick === "function") {
          try {
            _bus.shellKick();
          } catch {}
        }
      }
      if (dComp) {
        dComp = false;
        if (typeof _bus.composerKick === "function") {
          try {
            _bus.composerKick();
          } catch {}
        }
      }
      if (dMsg) {
        dMsg = false;
        if (typeof _bus.messageKick === "function") {
          try {
            _bus.messageKick();
          } catch {}
        }
      }
      if (pendingTimelineRoots.size > 0) {
        const tRoots = [...pendingTimelineRoots];
        pendingTimelineRoots.clear();
        if (typeof _bus.syncTimelineRoots === "function") {
          try {
            _bus.syncTimelineRoots(tRoots);
          } catch {}
        }
      }
      if (pendingImgRoots.size > 0) {
        const roots = [...pendingImgRoots];
        pendingImgRoots.clear();
        if (typeof _bus.markAsyncImages === "function") {
          for (let i = 0; i < roots.length; i++) {
            if (roots[i] && roots[i].isConnected) {
              try {
                _bus.markAsyncImages(roots[i]);
              } catch {}
            }
          }
        }
      }
      if (dDiv) {
        dDiv = false;
        if (typeof _bus.dividerKick === "function") {
          try {
            _bus.dividerKick();
          } catch {}
        }
      }
      if (dRail) {
        dRail = false;
        if (typeof _bus.railKick === "function") {
          try {
            _bus.railKick();
          } catch {}
        }
      }
      if (dStyle) {
        scheduleStyleFlush(220);
      }
    };

    const scheduleFlush = () => {
      if (rafId || document.hidden) return;
      rafId = requestAnimationFrame(flush);
    };

    let popMicroQueued = false;
    const queuePopMicro = () => {
      if (popMicroQueued || document.hidden) return;
      popMicroQueued = true;
      queueMicrotask(() => {
        popMicroQueued = false;
        if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
        dPop = false;
        if (typeof _bus.popoverKick === "function") _bus.popoverKick();
      });
    };

    let hiddenStyleTimer = 0;
    const scheduleHiddenStyleScan = () => {
      if (hiddenStyleTimer) return;
      hiddenStyleTimer = window.setTimeout(() => {
        hiddenStyleTimer = 0;
        if (_bus.gen !== window.__cdxPatchGen) return;
        if (typeof _bus.shellKick === "function") _bus.shellKick();
        if (typeof _bus.composerKick === "function") _bus.composerKick();
        scheduleStyleFlush(260);
      }, 180);
    };

    const rootObserver = new MutationObserver((records) => {
      if (document.hidden) {
        for (let i = 0; i < records.length; i++) {
          const t = records[i].target;
          const el = t && (t.nodeType === 1 ? t : t.parentElement);
          if (el && (el.tagName === "HEAD" || el.tagName === "STYLE" || el.tagName === "LINK")) {
            scheduleHiddenStyleScan();
            break;
          }
        }
        return;
      }
      if (typeof _bus.invalidateOverlayCache === "function") {
        let overlayInv = false;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          if (rec.type === "attributes") {
            const an = rec.attributeName;
            if (!overlayInv && (an === "data-state" || an === "hidden" || an === "aria-hidden" || an === "inert")) {
              _bus.invalidateOverlayCache();
              overlayInv = true;
            }
            continue;
          }
          if ((rec.addedNodes && rec.addedNodes.length) || (rec.removedNodes && rec.removedNodes.length)) {
            const tg = rec.target;
            const tgEl = tg && (tg.nodeType === 1 ? tg : tg.parentElement);
            if (tgEl && ((activeCompEl && (tgEl === activeCompEl || activeCompEl.contains(tgEl))) || (tgEl.closest && tgEl.closest("[data-composer-input]")))) {
              if (typeof _bus.invalidateCodeBlockCache === "function") {
                const checkNodes = (nl) => {
                  for (let k = 0; k < nl.length; k++) {
                    const n = nl[k];
                    if (n && n.nodeType === 1 && (n.tagName === "PRE" || (n.hasAttribute && n.hasAttribute("data-composer-code-block")))) {
                      _bus.invalidateCodeBlockCache();
                      return;
                    }
                  }
                };
                if (rec.addedNodes && rec.addedNodes.length) checkNodes(rec.addedNodes);
                if (rec.removedNodes && rec.removedNodes.length) checkNodes(rec.removedNodes);
              }
            } else if (
              !overlayInv &&
              tgEl &&
              (tgEl === document.body ||
                tgEl === _rootEl ||
                tgEl.id === "root" ||
                (tgEl.hasAttribute &&
                  (tgEl.hasAttribute("data-radix-popper-content-wrapper") ||
                    tgEl.getAttribute("role") === "dialog" ||
                    tgEl.getAttribute("role") === "menu" ||
                    tgEl.getAttribute("role") === "listbox")))
            ) {
              _bus.invalidateOverlayCache();
              overlayInv = true;
            }
          }
        }
      }
      const sendHot = performance.now() < sendActiveUntil;
      if (sendHot) {
        for (let i = 0; i < records.length; i++) {
          const added = records[i].addedNodes;
          if (!added || !added.length) continue;
          let foundBubble = false;
          for (let k = 0; k < added.length; k++) {
            const n = added[k];
            if (
              n &&
              n.nodeType === 1 &&
              ((n.hasAttribute && n.hasAttribute("data-user-message-bubble")) ||
                (n.firstElementChild && n.querySelector && n.querySelector('[data-user-message-bubble="true"]')))
            ) {
              foundBubble = true;
              break;
            }
          }
          if (foundBubble) {
            queueSendMicro();
            break;
          }
        }
      }
      if (performance.now() < scrollQuietUntil) {
        let dirtyAfterScroll = false;
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          const t = rec.target;
          if (!t) continue;
          if (rec.type === "attributes" && t === _rootEl) {
            if (rec.attributeName === "lang") {
              dLang = true;
              dirtyAfterScroll = true;
            } else if (rec.attributeName === "data-theme") {
              dStyle = true;
              dirtyAfterScroll = true;
            }
            continue;
          }
          const el = t.nodeType === 1 ? t : t.parentElement;
          if (!el) continue;
          const tag = el.tagName;
          if (tag === "HEAD" || tag === "STYLE" || tag === "LINK") {
            dStyle = true;
            dirtyAfterScroll = true;
            continue;
          }
          if ((rec.addedNodes && rec.addedNodes.length) || (rec.removedNodes && rec.removedNodes.length)) {
            const z = classifyZone(el);
            if (z === Z_TIMELINE || z === Z_PROSE) {
              if (rec.addedNodes && rec.addedNodes.length) {
                for (let k = 0; k < rec.addedNodes.length; k++) {
                  const n = rec.addedNodes[k];
                  if (n && n.nodeType === 1) pendingTimelineRoots.add(n);
                }
              }
              dMsg = true;
              dirtyAfterScroll = true;
            } else if (z === Z_SIDEBAR || z === Z_SHELL) {
              dShell = true;
              dComp = true;
              dirtyAfterScroll = true;
            }
          }
        }
        if (dirtyAfterScroll) scheduleFlush();
        return;
      }
      let any = false;
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        const t = rec.target;
        if (!t) continue;
        if (rec.type === "attributes" && t === _rootEl) {
          if (rec.attributeName === "lang") {
            dLang = true;
            any = true;
          } else if (rec.attributeName === "data-theme" || rec.attributeName === "data-appearance-preset") {
            dStyle = true;
            any = true;
          }
          continue;
        }
        const el = t.nodeType === 1 ? t : t.parentElement;
        if (!el) continue;
        if (el.tagName === "HEAD" || el.tagName === "STYLE" || el.tagName === "LINK") {
          dStyle = true;
          any = true;
          continue;
        }
        if (rec.type === "attributes") {
          const an = rec.attributeName;
          if (an === "aria-hidden" || an === "inert" || an === "hidden") continue;
          if (an === "data-state" || an === "data-open") {
            if (
              el.hasAttribute("data-radix-menu-content") ||
              el.hasAttribute("data-radix-popover-content") ||
              el.getAttribute("role") === "dialog"
            ) {
              dPop = true;
              queuePopMicro();
            }
            continue;
          }
          if (an === "aria-expanded" && el.hasAttribute("data-turn-disclosure-button")) {
            if (typeof _bus.syncExpRailBtn === "function") _bus.syncExpRailBtn(el);
            continue;
          }
        }
        const z = classifyZone(el);
        if (z === Z_SKIP) continue;
        if (rec.addedNodes && rec.addedNodes.length && (z === Z_SHELL || z === Z_TIMELINE || z === Z_COMPOSER)) {
          const checkPop = z === Z_SHELL || z === Z_COMPOSER;
          const checkDiff = z === Z_SHELL || z === Z_TIMELINE;
          for (let k = 0; k < rec.addedNodes.length; k++) {
            const n = rec.addedNodes[k];
            if (n.nodeType !== 1) continue;
            if (checkPop && !dPop) {
              if (
                n.hasAttribute("data-radix-popper-content-wrapper") ||
                n.hasAttribute("data-radix-menu-content") ||
                n.hasAttribute("data-thread-user-message-navigation-tooltip-preview") ||
                n.hasAttribute("data-composer-request-card") ||
                (z === Z_SHELL && n.hasAttribute("data-slot")) ||
                (z === Z_SHELL &&
                  n.firstElementChild &&
                  n.querySelector &&
                  n.querySelector('[data-radix-menu-content], [data-thread-user-message-navigation-tooltip-preview], [data-composer-request-card], [data-pip-obstacle="thread-summary-panel-popover"]'))
              ) {
                dPop = true;
                queuePopMicro();
              }
            }
            if (checkDiff && !dShell) {
              if (
                n.tagName === "DIFFS-CONTAINER" ||
                n.tagName === "FILE-TREE-CONTAINER" ||
                (n.firstElementChild && n.querySelector && n.querySelector("diffs-container, file-tree-container"))
              ) {
                dShell = true;
                any = true;
              }
            }
          }
        }
        if (z === Z_TIMELINE) {
          if (rec.addedNodes && rec.addedNodes.length) {
            for (let k = 0; k < rec.addedNodes.length; k++) {
              const n = rec.addedNodes[k];
              if (n.nodeType !== 1) continue;
              pendingTimelineRoots.add(n);
              any = true;
              if (n.tagName === "IMG" || (n.firstElementChild && n.getElementsByTagName("img").length > 0)) {
                pendingImgRoots.add(n);
              }
              if (
                !dMsg &&
                ((n.hasAttribute && n.hasAttribute("data-user-message-bubble")) ||
                  (n.firstElementChild && n.querySelector && n.querySelector('[data-user-message-bubble="true"]')))
              ) {
                dMsg = true;
              }
            }
          }
          continue;
        }
        if (z === Z_PROSE) {
          if (rec.addedNodes && rec.addedNodes.length) {
            for (let k = 0; k < rec.addedNodes.length; k++) {
              const n = rec.addedNodes[k];
              if (n.nodeType === 1) {
                pendingTimelineRoots.add(n);
                any = true;
                const tag = n.tagName;
                if (tag === "IMG" || (n.firstElementChild && n.getElementsByTagName("img").length > 0)) {
                  pendingImgRoots.add(n);
                }
              }
            }
          }
          continue;
        }
        if (z === Z_SIDEBAR) {
          dShell = true;
          any = true;
          continue;
        }
        if (z === Z_COMPOSER) {
          dComp = true;
          if (!dCompUrgent) {
            if (
              (rec.type === "attributes" &&
                (rec.attributeName === "data-composer-expanded" ||
                  rec.attributeName === "data-visible-attachments" ||
                  rec.attributeName === "data-dictation-view")) ||
              (el.closest &&
                el.closest('[data-composer-body][data-cd-stopping="1"]') &&
                ((rec.removedNodes && rec.removedNodes.length) ||
                  (rec.type === "attributes" && rec.attributeName === "aria-label")))
            ) {
              dCompUrgent = true;
            } else if (rec.addedNodes && rec.addedNodes.length) {
              for (let k = 0; k < rec.addedNodes.length; k++) {
                const n = rec.addedNodes[k];
                if (
                  n &&
                  n.nodeType === 1 &&
                  ((n.getAttribute && n.getAttribute("data-composer-navigation-target") === "permissions") ||
                    (n.firstElementChild && n.querySelector && n.querySelector('[data-composer-navigation-target="permissions"]')))
                ) {
                  dCompUrgent = true;
                  break;
                }
              }
            }
          }
          any = true;
          continue;
        }
        if (rec.addedNodes && rec.addedNodes.length) {
          for (let k = 0; k < rec.addedNodes.length; k++) {
            const n = rec.addedNodes[k];
            if (n.nodeType !== 1) continue;
            if (n.hasAttribute("data-composer-body") || (n.firstElementChild && n.querySelector && n.querySelector("[data-composer-body]"))) {
              dCompUrgent = true;
              any = true;
            }
            if (n.tagName === "IMG" || (n.firstElementChild && n.getElementsByTagName("img").length > 0)) {
              pendingImgRoots.add(n);
            }
          }
        }
        dShell = true;
        dComp = true;
        dMsg = true;
        dDiv = true;
        dRail = true;
        dPop = true;
        any = true;
      }
      if (any) scheduleFlush();
    });

    if (_rootEl) {
      rootObserver.observe(_rootEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          "data-app-shell-active-page",
          "data-app-shell-sidebar-open",
          "data-app-shell-trailing-sidebar-visible",
          "data-app-shell-workspace-layout",
          "data-app-shell-docking-peek",
          "data-app-action-sidebar-thread-active",
          "data-open",
          "data-state",
          "data-status",
          "data-step-status",
          "data-theme",
          "data-appearance-preset",
          "lang",
          "data-composer-expanded",
          "data-composer-layout",
          "data-visible-attachments",
          "data-dictation-view",
          "data-dictation-restoring",
          "aria-expanded",
          "aria-current",
          "hidden",
          "aria-hidden",
          "inert"
        ]
      });
    }

    let navT1 = 0;
    let navT2 = 0;
    let navT3 = 0;
    const onNavClick = (ev) => {
      const t = ev.target;
      if (!t || !t.closest) return;
      if (
        !t.closest(
          '.app-shell-left-panel a, .app-shell-left-panel button, [data-app-action-sidebar-thread-row], [data-thread-summary-panel-toggle], [data-app-shell-titlebar] button, [data-app-shell-tab-row] button, [data-settings-panel-slug], [data-composer-expansion-control] button, [data-app-shell-sidebar-trigger], [data-transcript-key="turn-diff"] button'
        )
      ) {
        return;
      }
      if (navT1) window.clearTimeout(navT1);
      if (navT2) window.clearTimeout(navT2);
      if (navT3) window.clearTimeout(navT3);
      _bus.markNavQuiet(450);
      scrollQuietUntil = 0;
      const kickAll = () => {
        if (document.hidden) {
          if (typeof _bus.shellKick === "function") _bus.shellKick();
          if (typeof _bus.composerKick === "function") _bus.composerKick();
          if (typeof _bus.popoverKick === "function") _bus.popoverKick();
          return;
        }
        dShell = dComp = dMsg = dDiv = dRail = dPop = true;
        scheduleFlush();
      };
      dShell = dComp = true;
      scheduleFlush();
      navT1 = window.setTimeout(() => {
        navT1 = 0;
        kickAll();
      }, 90);
      navT2 = window.setTimeout(() => {
        navT2 = 0;
        kickAll();
      }, 260);
    };
    const onVisWake = () => {
      if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
      dStyle = dShell = dComp = dMsg = dDiv = dRail = dPop = true;
      scheduleFlush();
    };
    const onWinFocusWake = () => {
      if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
      dShell = dComp = true;
      scheduleFlush();
    };
    _bus.visHandlers.push(onVisWake);
    window.addEventListener("focus", onWinFocusWake, { passive: true });
    document.addEventListener("click", onNavClick, true);
    document.addEventListener("pointerdown", onClearScrollOnInteract, { capture: true, passive: true });
    document.addEventListener("keydown", onClearScrollOnInteract, { capture: true, passive: true });
    document.addEventListener("focusin", onCompFocusIn, { capture: true, passive: true });
    document.addEventListener("focusout", onCompFocusOut, { capture: true, passive: true });
    document.addEventListener("scroll", onAnyScroll, { capture: true, passive: true });
    document.addEventListener("wheel", onAnyWheel, { capture: true, passive: true });
    document.addEventListener("keydown", onTypingActivity, { capture: true, passive: true });
    document.addEventListener("beforeinput", onTypingActivity, { capture: true, passive: true });
    document.addEventListener("input", onTypingActivity, { capture: true, passive: true });
    document.addEventListener("compositionstart", onTypingActivity, { capture: true, passive: true });
    document.addEventListener("compositionupdate", onTypingActivity, { capture: true, passive: true });
    document.addEventListener("paste", onTypingPaste, { capture: true, passive: true });

    const slowTimer = window.setInterval(() => {
      if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
      if (_rootEl.getAttribute("data-cd-win-unfocused") === "1" || activeScrollHost) return;
      const now = performance.now();
      if (now < scrollQuietUntil || now < typingQuietUntil) return;
      for (let i = 0; i < _bus.slowTicks.length; i++) {
        try {
          _bus.slowTicks[i]();
        } catch {}
      }
    }, 4000);

    let cleaned = false;
    window.__cdxSelfClean = () => {
      if (cleaned) return;
      cleaned = true;
      prevTarget = null;
      prevZone = 0;
      lastScrollEl = null;
      lastScrollHost = null;
      activeCompEl = null;
      clearScrollingFlag();
      window.removeEventListener("focus", onWinFocusWake);
      document.removeEventListener("click", onNavClick, true);
      document.removeEventListener("pointerdown", onClearScrollOnInteract, true);
      document.removeEventListener("keydown", onClearScrollOnInteract, true);
      document.removeEventListener("focusin", onCompFocusIn, true);
      document.removeEventListener("focusout", onCompFocusOut, true);
      document.removeEventListener("scroll", onAnyScroll, true);
      document.removeEventListener("wheel", onAnyWheel, true);
      document.removeEventListener("keydown", onTypingActivity, true);
      document.removeEventListener("beforeinput", onTypingActivity, true);
      document.removeEventListener("input", onTypingActivity, true);
      document.removeEventListener("compositionstart", onTypingActivity, true);
      document.removeEventListener("compositionupdate", onTypingActivity, true);
      document.removeEventListener("paste", onTypingPaste, true);
      if (navT1) {
        window.clearTimeout(navT1);
        navT1 = 0;
      }
      if (navT2) {
        window.clearTimeout(navT2);
        navT2 = 0;
      }
      if (navT3) {
        window.clearTimeout(navT3);
        navT3 = 0;
      }
      if (scrollDeferTimer) {
        window.clearTimeout(scrollDeferTimer);
        scrollDeferTimer = 0;
      }
      if (hiddenStyleTimer) {
        window.clearTimeout(hiddenStyleTimer);
        hiddenStyleTimer = 0;
      }
      if (styleFlushTimer) {
        window.clearTimeout(styleFlushTimer);
        styleFlushTimer = 0;
      }
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pendingImgRoots.clear();
      pendingTimelineRoots.clear();
      try {
        rootObserver.disconnect();
      } catch {}
      try {
        window.clearInterval(slowTimer);
      } catch {}
      while (_bus.cleanups.length) {
        const fn = _bus.cleanups.pop();
        try {
          fn();
        } catch {}
      }
      document.querySelectorAll('[data-cdx-ui="1"]').forEach((el) => el.remove());
      try {
        delete window.__cdxSelfClean;
      } catch {
        window.__cdxSelfClean = null;
      }
    };

    if (typeof ctx !== "undefined" && ctx && typeof ctx.onCleanup === "function") {
      ctx.onCleanup(() => {
        if (typeof window.__cdxSelfClean === "function") window.__cdxSelfClean();
      });
    }
  })();
})();
