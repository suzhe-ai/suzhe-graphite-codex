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
    let dStatus = false;
    let dDiv = false;
    let dRail = false;
    let dStyle = false;
    let dLang = false;
    let dPop = false;
    const pendingImgRoots = new Set();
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

    const classifyZone = (el) => {
      if (!el || el.nodeType !== 1) return Z_SHELL;
      if (el === prevTarget) return prevZone;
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
        if (typeof _bus.popoverKick === "function") _bus.popoverKick();
      }
      if (dCompUrgent) {
        dCompUrgent = false;
        dComp = false;
        if (typeof _bus.composerKick === "function") _bus.composerKick();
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
        if (typeof _bus.shellKick === "function") _bus.shellKick();
      }
      if (dComp) {
        dComp = false;
        if (typeof _bus.composerKick === "function") _bus.composerKick();
      }
      if (dMsg) {
        dMsg = false;
        if (typeof _bus.messageKick === "function") _bus.messageKick();
      }
      if (pendingImgRoots.size > 0) {
        const roots = [...pendingImgRoots];
        pendingImgRoots.clear();
        if (typeof _bus.markAsyncImages === "function") {
          for (let i = 0; i < roots.length; i++) {
            if (roots[i] && roots[i].isConnected) _bus.markAsyncImages(roots[i]);
          }
        }
      }
      if (dStatus) {
        dStatus = false;
        if (typeof _bus.statusKick === "function") _bus.statusKick();
      }
      if (dDiv) {
        dDiv = false;
        if (typeof _bus.dividerKick === "function") _bus.dividerKick();
      }
      if (dRail) {
        dRail = false;
        if (typeof _bus.railKick === "function") _bus.railKick();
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
              dMsg = true;
              dStatus = true;
              dirtyAfterScroll = true;
            } else if (z === Z_SIDEBAR) {
              dShell = true;
              dirtyAfterScroll = true;
            }
          }
        }
        if (dirtyAfterScroll) scheduleFlush();
        return;
      }
      let any = false;
      const hasStatusNode = (n) =>
        Boolean(
          n &&
            n.nodeType === 1 &&
            ((n.getAttribute &&
              (n.getAttribute("role") === "status" ||
                n.hasAttribute("data-shimmer-visibility-root") ||
                n.hasAttribute("data-response-starting"))) ||
              (n.classList && n.classList.contains("cd-dot-ind")) ||
              (n.firstElementChild &&
                n.querySelector &&
                n.querySelector('[data-shimmer-visibility-root], [data-response-starting], [role="status"], .cd-dot-ind')))
        );
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        const t = rec.target;
        if (!t) continue;
        if (rec.type === "attributes" && t === _rootEl) {
          if (rec.attributeName === "lang") {
            dLang = true;
            any = true;
          } else if (rec.attributeName === "data-theme") {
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
        if (rec.addedNodes && rec.addedNodes.length) {
          for (let k = 0; k < rec.addedNodes.length; k++) {
            const n = rec.addedNodes[k];
            if (n.nodeType !== 1) continue;
            if (
              n.hasAttribute("data-radix-popper-content-wrapper") ||
              n.hasAttribute("data-radix-menu-content") ||
              n.hasAttribute("data-slot") ||
              n.hasAttribute("data-thread-user-message-navigation-tooltip-preview") ||
              n.hasAttribute("data-composer-request-card") ||
              (n.firstElementChild &&
                n.querySelector &&
                n.querySelector("[data-radix-menu-content], [data-thread-user-message-navigation-tooltip-preview], [data-composer-request-card]"))
            ) {
              dPop = true;
              queuePopMicro();
            }
          }
        }
        const z = classifyZone(el);
        if (z === Z_SKIP) continue;
        if (z === Z_TIMELINE) {
          if (
            el.closest &&
            el.closest('[data-shimmer-visibility-root], [data-activity-icon-slot], [data-activity-text-slot], [data-cd-status-wrap="1"]')
          ) {
            dStatus = true;
            any = true;
          }
          if (rec.addedNodes && rec.addedNodes.length) {
            for (let k = 0; k < rec.addedNodes.length; k++) {
              const n = rec.addedNodes[k];
              if (n.nodeType !== 1) continue;
              if (n.tagName === "IMG" || (n.firstElementChild && n.getElementsByTagName("img").length > 0)) {
                pendingImgRoots.add(n);
                any = true;
              }
              if (
                hasStatusNode(n) ||
                (n.hasAttribute && n.hasAttribute("data-user-message-bubble")) ||
                (n.firstElementChild && n.querySelector && n.querySelector('[data-user-message-bubble="true"]'))
              ) {
                dMsg = true;
                dStatus = true;
                any = true;
              }
            }
          }
          if (rec.removedNodes && rec.removedNodes.length) {
            for (let k = 0; k < rec.removedNodes.length; k++) {
              if (hasStatusNode(rec.removedNodes[k])) {
                dStatus = true;
                any = true;
              }
            }
          }
          if (rec.type === "attributes" && rec.attributeName === "aria-expanded") {
            dMsg = true;
            any = true;
          }
          continue;
        }
        if (z === Z_PROSE) {
          if (rec.addedNodes && rec.addedNodes.length) {
            for (let k = 0; k < rec.addedNodes.length; k++) {
              const n = rec.addedNodes[k];
              if (n.nodeType === 1) {
                const tag = n.tagName;
                if (tag === "IMG" || (n.firstElementChild && n.getElementsByTagName("img").length > 0)) {
                  pendingImgRoots.add(n);
                  any = true;
                }
                if (hasStatusNode(n)) {
                  dStatus = true;
                  any = true;
                }
              }
            }
          }
          if (rec.removedNodes && rec.removedNodes.length) {
            for (let k = 0; k < rec.removedNodes.length; k++) {
              if (hasStatusNode(rec.removedNodes[k])) {
                dStatus = true;
                any = true;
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
          if (
            (rec.type === "attributes" &&
              (rec.attributeName === "data-composer-expanded" ||
                rec.attributeName === "data-visible-attachments" ||
                rec.attributeName === "data-dictation-view")) ||
            (el.closest &&
              el.closest('[data-composer-body][data-cd-stopping="1"]') &&
              ((rec.removedNodes && rec.removedNodes.length) ||
                (rec.type === "attributes" && rec.attributeName === "aria-label"))) ||
            (rec.addedNodes &&
              rec.addedNodes.length &&
              [...rec.addedNodes].some(
                (n) =>
                  n.nodeType === 1 &&
                  ((n.getAttribute && n.getAttribute("data-composer-navigation-target") === "permissions") ||
                    (n.firstElementChild && n.querySelector && n.querySelector('[data-composer-navigation-target="permissions"]')))
              ))
          ) {
            dCompUrgent = true;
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
        dStatus = true;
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
          "data-theme",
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
          ".app-shell-left-panel a, .app-shell-left-panel button, [data-app-action-sidebar-thread-row], [data-thread-summary-panel-toggle], [data-app-shell-titlebar] button, [data-settings-panel-slug], [data-composer-expansion-control] button, [data-app-shell-sidebar-trigger]"
        )
      ) {
        return;
      }
      if (navT1) window.clearTimeout(navT1);
      if (navT2) window.clearTimeout(navT2);
      if (navT3) window.clearTimeout(navT3);
      _bus.markNavQuiet(450);
      const isSidebarThreadRow = Boolean(t.closest("[data-app-action-sidebar-thread-row], [data-sidebar-archive-chatgpt-id]"));
      scrollQuietUntil = isSidebarThreadRow ? performance.now() + 280 : 0;
      const ensureComposerPill = () => {
        const pane = _bus.getActiveMainPane() || _bus.getActivePage();
        const body = pane && pane.querySelector ? pane.querySelector("[data-composer-body]") : null;
        if (!body || !body.hasAttribute("data-cd-comp-mode")) {
          if (document.hidden) {
            if (typeof _bus.composerKick === "function") _bus.composerKick();
          } else {
            dComp = true;
            dShell = true;
            scheduleFlush();
          }
        }
      };
      if (isSidebarThreadRow) {
        navT2 = window.setTimeout(() => {
          navT2 = 0;
          ensureComposerPill();
        }, 220);
        return;
      }
      const kickAll = () => {
        if (document.hidden) {
          if (typeof _bus.shellKick === "function") _bus.shellKick();
          if (typeof _bus.composerKick === "function") _bus.composerKick();
          if (typeof _bus.popoverKick === "function") _bus.popoverKick();
          return;
        }
        dShell = dComp = dMsg = dStatus = dDiv = dRail = dPop = true;
        scheduleFlush();
      };
      navT1 = window.setTimeout(() => {
        navT1 = 0;
        kickAll();
      }, 150);
      navT2 = window.setTimeout(() => {
        navT2 = 0;
        ensureComposerPill();
      }, 450);
    };
    const onVisWake = () => {
      if (document.hidden || _bus.gen !== window.__cdxPatchGen) return;
      dStyle = dShell = dComp = dMsg = dStatus = dDiv = dRail = dPop = true;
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
