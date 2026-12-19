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
