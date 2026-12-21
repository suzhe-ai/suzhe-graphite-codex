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
