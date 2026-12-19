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
