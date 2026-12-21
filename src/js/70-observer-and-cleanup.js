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
