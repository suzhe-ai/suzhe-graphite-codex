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
