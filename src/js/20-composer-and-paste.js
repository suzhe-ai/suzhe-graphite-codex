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
