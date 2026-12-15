  (function initStatusSpritesEngine() {
    const SHEETS = typeof _CDX_SHEETS !== "undefined" ? _CDX_SHEETS : window.__CDX_SPRITE_SHEETS || {};
    const SHEET_URLS = typeof _CDX_SHEET_URLS !== "undefined" ? _CDX_SHEET_URLS : window.__CDX_SPRITE_URLS || {};
    if (!Object.keys(SHEET_URLS).length) return;

    const FRAME_MS = 33.333333333333336;
    const DEPART_MS = 380;
    const HANDOVER_MS = 500;
    const MIN_TAIL_ELAPSED_MS = 2000;
    const TAIL_REMAIN_THRESHOLD_MS = 1500;
    const TAIL_FRAMES = 20;
    const MARK_INNER =
      '<span class="cd-wm-layer" data-cd-wm-slot="a" data-cd-wm-active="1"><span class="cd-wm-box"><span class="cd-wm-strip"></span></span></span>' +
      '<span class="cd-wm-layer" data-cd-wm-slot="b"><span class="cd-wm-box"><span class="cd-wm-strip"></span></span></span>';

    const predecoded = [];
    const decodedKeys = new Set();
    let decodeScheduled = false;
    const timers = new Set();

    const armTimer = (fn, ms) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    };

    const cancelTimer = (id) => {
      if (id) {
        window.clearTimeout(id);
        timers.delete(id);
      }
    };

    const decodeOneSheet = (key) => {
      if (decodedKeys.has(key) || !SHEET_URLS[key] || typeof Image === "undefined") return;
      decodedKeys.add(key);
      const img = new Image();
      img.decoding = "async";
      img.src = SHEET_URLS[key];
      if (typeof img.decode === "function") img.decode().catch(() => {});
      predecoded.push(img);
    };

    const warmSheets = () => {
      if (decodeScheduled || typeof Image === "undefined") return;
      decodeScheduled = true;
      const priority = [
        "grow", "think.in", "think.loop", "think.out",
        "read.in", "read.loop", "read.out",
        "write.in", "write.loop", "write.out",
        "code.in", "code.loop", "code.out",
        "search.in", "search.loop", "search.out",
        "default.in", "default.loop", "default.out"
      ];
      for (let i = 0; i < priority.length; i++) decodeOneSheet(priority[i]);
      const rest = Object.keys(SHEET_URLS);
      armTimer(() => {
        for (let i = 0; i < rest.length; i++) decodeOneSheet(rest[i]);
      }, 16);
    };

    const DEFAULT_ONLY_RE = /^(?:working|processing|loading|connecting|reconnecting|please wait|处理中|加载中|连接中|處理中|載入中|連線中|処理中|読み込み中|接続中|처리 중|로딩 중|연결 중)[\s.…]*$/i;
    const COMPOSE_RE = /\.(?:md|mdx|txt|rst|docx?|pdf)\b|\b(?:draft(?:ing)?|compos(?:e|ing)|author(?:ing)?|changelog|readme|artifact)\b|撰写|起草|写文章|编写(?:文档|说明|手册|日志)/i;
    const CODE_RE = /\b(?:run|running|ran|execut(?:e|ing)|bash|shell|terminal|command|cmd|powershell|build(?:ing)?|compil(?:e|ing)|test(?:ing)?|lint(?:ing)?|install(?:ing)?|deploy(?:ing)?|verif(?:y|ying)|script|node|npm|python|git)\b|运行|执行|构建|编译|测试|单测|安装|部署|校验|终端/i;
    const SEARCH_RE = /\b(?:search(?:ing)?|grep(?:ping)?|glob(?:bing)?|find(?:ing)?|fetch(?:ing)?|lookup|query(?:ing)?|web\s*search|brows(?:e|ing))\b|搜索|检索|查找|抓取|查询|浏览/i;
    const READ_RE = /\b(?:read(?:ing)?|view(?:ing)?|explor(?:e|ing)|inspect(?:ing)?|examin(?:e|ing)|scan(?:ning)?|audit(?:ing)?|check(?:ing)?|compar(?:e|ing)|diff(?:ing)?)\b|读取|查看|探索|比对|拆解|核查|核对|检查|扫描|审计/i;
    const WRITE_RE = /\b(?:writ(?:e|ing)|edit(?:ing)?|updat(?:e|ing)|creat(?:e|ing)|patch(?:ing)?|refactor(?:ing)?|fix(?:ing)?|styl(?:e|ing)|implement(?:ing)?|modify(?:ing)?)\b|写入|编辑|修改|重构|修复|补齐|重写|适配|优化|调整/i;
    const THINK_RE = /\b(?:think(?:ing)?|thought|reason(?:ing)?|plan(?:ning)?|analyz(?:e|ing)|diagnos(?:e|ing)|investigat(?:e|ing)|design(?:ing)?|evaluat(?:e|ing))\b|思考|推理|规划|分析|排查|定位|设计|评估|诊断/i;

    const LEAD_COMPOSE_RE = /^(?:(?:正在|已)?(?:撰写|起草|写文章|编写)|draft(?:ing)?|compos(?:e|ing)|author(?:ing)?)/i;
    const LEAD_CODE_RE = /^(?:(?:正在|已)?(?:运行|执行|构建|编译|测试|安装|部署|校验)|run(?:ning)?|ran|execut(?:e|ing)|build(?:ing)?|test(?:ing)?|lint(?:ing)?)/i;
    const LEAD_SEARCH_RE = /^(?:(?:正在|已)?(?:搜索|检索|查找|抓取|查询|浏览)|search(?:ing)?|grep(?:ping)?|glob(?:bing)?|find(?:ing)?|fetch(?:ing)?|brows(?:e|ing))/i;
    const LEAD_READ_RE = /^(?:(?:正在|已)?(?:读取|查看|探索|核查|核对|检查|扫描|审计)|read(?:ing)?|view(?:ing)?|explor(?:e|ing)|inspect(?:ing)?|check(?:ing)?)/i;
    const LEAD_THINK_RE = /^(?:(?:正在|已)?(?:思考|推理|规划|分析|排查|定位|设计)|think(?:ing)?|thought|reason(?:ing)?|plan(?:ning)?|analyz(?:e|ing))/i;
    const LEAD_WRITE_RE = /^(?:(?:正在|已)?(?:写入|编辑|修改|重构|修复|补齐|重写|适配|优化)|writ(?:e|ing)|edit(?:ing)?|updat(?:e|ing)|creat(?:e|ing)|patch(?:ing)?|fix(?:ing)?)/i;

    const classifyActivity = (rawText) => {
      const t = (rawText || "").trim();
      if (!t || DEFAULT_ONLY_RE.test(t)) return "default";
      if (LEAD_COMPOSE_RE.test(t)) return "compose";
      if (LEAD_CODE_RE.test(t)) return "code";
      if (LEAD_SEARCH_RE.test(t)) return "search";
      if (LEAD_READ_RE.test(t)) return "read";
      if (LEAD_THINK_RE.test(t)) return "think";
      if (LEAD_WRITE_RE.test(t)) return "write";
      if (COMPOSE_RE.test(t)) return "compose";
      if (CODE_RE.test(t)) return "code";
      if (SEARCH_RE.test(t)) return "search";
      if (READ_RE.test(t)) return "read";
      if (WRITE_RE.test(t)) return "write";
      if (THINK_RE.test(t)) return "think";
      return "think";
    };

    const PAST_TOOL_RE = /^(?:ran|read|edited|searched|explored|worked|updated|created|deleted|checked|listed|viewed|wrote|finished|completed|built|tested|installed|已)\b/i;
    const GENERIC_THINK_RE = /^(?:thinking|working|reasoning|planning|thought|思考中|正在思考|推理中|处理中|생각 중)[\s.…]*$/i;
    const inferContextActivity = (page, el) => {
      const scope = (el && el.closest && (el.closest("[data-virtualized-turn]") || el.closest("[data-turn-transcript]"))) || (page && page.querySelector("[data-turn-transcript]"));
      if (!scope || !scope.querySelectorAll) return "";
      const items = scope.querySelectorAll("[data-activity-text-slot], [data-turn-disclosure-button], [data-turn-activity-window] button");
      for (let i = items.length - 1; i >= 0 && i >= items.length - 6; i--) {
        const node = items[i];
        if (node === el || (el && node.contains(el))) continue;
        const s = (node.textContent || "").trim();
        if (!s || GENERIC_THINK_RE.test(s) || /^worked\b/i.test(s)) continue;
        const c = classifyActivity(s);
        if (c && c !== "think" && c !== "default") return c;
      }
      return "";
    };

    const classifyWithContext = (rawText, page, el, now) => {
      const base = classifyActivity(rawText);
      const t = (rawText || "").trim();
      if (base !== "think" && base !== "default") return base;
      if (!GENERIC_THINK_RE.test(t) && t) return base;
      const ctxAct = inferContextActivity(page, el);
      if (!ctxAct) return base;
      const phase = Math.floor(now / 4200) % 2;
      return phase === 1 ? ctxAct : "think";
    };

    const VALID_BODIES = new Set(["default", "think", "search", "read", "code", "write", "compose", "blocked"]);
    const normalizeBody = (b) => (VALID_BODIES.has(b) ? b : "default");

    const tracked = new Set();
    const markMeta = new WeakMap();
    const lastLeftByCid = new Map();
    let lastThreadCid = "";
    let switchedIntoCidAt = 0;
    let lastProseCid = "";
    let lastProseLen = 0;
    let lastProseGrewAt = 0;
    let lastAnsNode = null;

    const sheetKeyOf = (kind, body) => (kind === "grow" ? "grow" : body + "." + (kind === "tail" ? "loop" : kind));

    const nextStageAfter = (kind, body, wanted) => {
      if (kind === "grow") return { kind: "in", body: wanted };
      if (kind === "in") return { kind: "loop", body };
      if (kind === "tail") return body === wanted ? { kind: "loop", body } : { kind: "out", body };
      if (kind === "out") return { kind: "in", body: wanted };
      return body === wanted ? { kind: "loop", body } : { kind: "out", body };
    };

    const getStripAnim = (strip) => {
      if (!strip || typeof strip.getAnimations !== "function") return null;
      const list = strip.getAnimations();
      for (let i = 0; i < list.length; i++) {
        const nm = list[i].animationName || "";
        if (nm === "cd-wm-play-a" || nm === "cd-wm-play-b") return list[i];
      }
      return list[0] || null;
    };

    const readCurrentStageMs = (meta) => {
      if (!meta) return 0;
      const activeLayer = meta.layers && meta.layers[meta.activeSlot];
      const strip = activeLayer && activeLayer.querySelector(".cd-wm-strip");
      const anim = getStripAnim(strip);
      if (anim && typeof anim.currentTime === "number" && Number.isFinite(anim.currentTime)) {
        return Math.max(0, anim.currentTime);
      }
      return Math.max(0, performance.now() - (meta.stageStartedAt || performance.now()));
    };

    const snapAnimToFrameGrid = (strip, seekMs) => {
      const anim = getStripAnim(strip);
      if (!anim) return;
      if (seekMs > 0) {
        try {
          anim.currentTime = seekMs;
        } catch {}
      }
      if (anim.ready && typeof anim.ready.then === "function") {
        anim.ready
          .then(() => {
            if (!strip.isConnected) return;
            if (typeof anim.startTime === "number" && typeof anim.currentTime === "number") {
              const originMod = (typeof performance !== "undefined" && performance.timeOrigin ? performance.timeOrigin : 0) % 100;
              const n = originMod + anim.startTime + 0.5;
              const residual = n - Math.floor(n / FRAME_MS) * FRAME_MS - 0.5;
              if (residual > 0.5) anim.currentTime = Number(anim.currentTime) + residual;
            }
          })
          .catch(() => {});
      }
    };

    const ensureDualLayers = (el) => {
      let layerA = el.querySelector(':scope > .cd-wm-layer[data-cd-wm-slot="a"]');
      let layerB = el.querySelector(':scope > .cd-wm-layer[data-cd-wm-slot="b"]');
      if (!layerA || !layerB) {
        el.innerHTML = MARK_INNER;
        layerA = el.querySelector(':scope > .cd-wm-layer[data-cd-wm-slot="a"]');
        layerB = el.querySelector(':scope > .cd-wm-layer[data-cd-wm-slot="b"]');
      }
      return { a: layerA, b: layerB };
    };

    const stageLayerPaint = (layer, key, totalFrames, playFrames, startFrame, isLoop) => {
      if (!layer) return null;
      decodeOneSheet(key);
      const url = SHEET_URLS[key] || SHEET_URLS["default.loop"];
      const strip = layer.querySelector(".cd-wm-strip");
      if (!strip) return null;
      if (layer._cdSheetKey !== key) {
        strip.style.backgroundImage = 'url("' + url + '")';
        layer._cdSheetKey = key;
      }
      const fullH = totalFrames * 20;
      const startPx = -(startFrame * 20);
      const endPx = -((startFrame + Math.max(1, playFrames) - 1) * 20);
      const durMs = Math.max(34, Math.round(playFrames * FRAME_MS));
      layer.style.setProperty("--cd-wm-h", fullH + "px");
      layer.style.setProperty("--cd-wm-start", startPx + "px");
      layer.style.setProperty("--cd-wm-end", endPx + "px");
      layer.style.setProperty("--cd-wm-dur", durMs + "ms");
      layer.style.setProperty("--cd-wm-ease", `steps(${Math.max(2, playFrames)}, jump-none)`);
      layer.style.setProperty("--cd-wm-iter", isLoop ? "infinite" : "1");
      return strip;
    };

    const prewarmStandbySlot = (meta, kind, body) => {
      if (!meta || !meta.layers) return;
      const next = nextStageAfter(kind, body, meta.wanted);
      const nextKey = sheetKeyOf(next.kind, next.body);
      const nextInfo = SHEETS[nextKey] || SHEETS["default.loop"];
      const standbyKey = meta.activeSlot === "a" ? "b" : "a";
      const standbyLayer = meta.layers[standbyKey];
      if (!standbyLayer) return;
      standbyLayer.removeAttribute("data-cd-wm-active");
      standbyLayer.removeAttribute("data-cd-wm-fade");
      standbyLayer.removeAttribute("data-cd-wm-play");
      stageLayerPaint(standbyLayer, nextKey, nextInfo.frames, nextInfo.frames, 0, next.kind === "loop");
    };

    const bindStripEvents = (el, meta) => {
      if (meta.eventsBound || !meta.layers) return;
      meta.eventsBound = true;
      const onEnd = (ev) => {
        const layer = ev.currentTarget.closest(".cd-wm-layer");
        if (!layer || layer.getAttribute("data-cd-wm-active") !== "1") return;
        if (ev.animationName !== "cd-wm-play-a" && ev.animationName !== "cd-wm-play-b") return;
        if (!el.isConnected || meta.stage === "loop" || meta.stage === "depart") return;
        advanceFromCompletedStage(el, meta);
      };
      const onIter = (ev) => {
        const layer = ev.currentTarget.closest(".cd-wm-layer");
        if (!layer || layer.getAttribute("data-cd-wm-active") !== "1") return;
        if (ev.animationName !== "cd-wm-play-a" && ev.animationName !== "cd-wm-play-b") return;
        if (!el.isConnected || meta.stage !== "loop") return;
        if (meta.wanted !== meta.body && meta.exitOnIteration) {
          meta.exitOnIteration = false;
          enterStage(el, meta, "out", meta.body, 0, false);
        }
      };
      for (const k of ["a", "b"]) {
        const strip = meta.layers[k] && meta.layers[k].querySelector(".cd-wm-strip");
        if (strip) {
          strip.addEventListener("animationend", onEnd);
          strip.addEventListener("animationiteration", onIter);
        }
      }
    };

    function advanceFromCompletedStage(el, meta) {
      cancelTimer(meta.timer);
      meta.timer = 0;
      const next = nextStageAfter(meta.stage, meta.body, meta.wanted);
      enterStage(el, meta, next.kind, next.body, 0, false);
    }

    const scheduleSeamExit = (el, meta) => {
      if (meta.stage !== "loop" || meta.body === meta.wanted) return;
      cancelTimer(meta.seamTimer);
      meta.seamTimer = 0;
      const key = sheetKeyOf("loop", meta.body);
      const info = SHEETS[key] || SHEETS["default.loop"];
      if (meta.body === "blocked" || meta.wanted === "blocked" || info.held) {
        meta.exitOnIteration = false;
        enterStage(el, meta, "out", meta.body, 0, false);
        return;
      }
      prewarmStandbySlot(meta, "loop", meta.body);
      const loopDur = info.frames * FRAME_MS;
      const curMs = readCurrentStageMs(meta) % loopDur;
      if (info.seams && info.seams.length) {
        let nextSeamMs = -1;
        for (let i = 0; i < info.seams.length; i++) {
          const sMs = info.seams[i] * FRAME_MS;
          if (sMs > curMs + 45) {
            nextSeamMs = sMs;
            break;
          }
        }
        if (nextSeamMs > 0) {
          meta.exitOnIteration = false;
          meta.seamTimer = armTimer(() => {
            meta.seamTimer = 0;
            if (!el.isConnected || meta.stage !== "loop" || meta.body === meta.wanted) return;
            enterStage(el, meta, "out", meta.body, 0, false);
          }, Math.max(16, Math.round(nextSeamMs - curMs)));
          return;
        }
        meta.exitOnIteration = true;
        meta.seamTimer = armTimer(() => {
          meta.seamTimer = 0;
          if (!el.isConnected || meta.stage !== "loop" || meta.body === meta.wanted) return;
          meta.exitOnIteration = false;
          enterStage(el, meta, "out", meta.body, 0, false);
        }, Math.max(32, Math.round(loopDur - curMs + 90)));
        return;
      }
      const remainMs = loopDur - curMs;
      if (remainMs <= TAIL_REMAIN_THRESHOLD_MS || info.frames <= TAIL_FRAMES + 4) {
        meta.exitOnIteration = true;
        meta.seamTimer = armTimer(() => {
          meta.seamTimer = 0;
          if (!el.isConnected || meta.stage !== "loop" || meta.body === meta.wanted) return;
          meta.exitOnIteration = false;
          enterStage(el, meta, "out", meta.body, 0, false);
        }, Math.max(32, Math.round(remainMs + 90)));
        return;
      }
      const bodyElapsed = performance.now() - (meta.bodyStartedAt || meta.stageStartedAt);
      if (bodyElapsed < MIN_TAIL_ELAPSED_MS) {
        const holdMs = Math.min(remainMs - TAIL_REMAIN_THRESHOLD_MS, MIN_TAIL_ELAPSED_MS - bodyElapsed);
        meta.seamTimer = armTimer(() => {
          meta.seamTimer = 0;
          if (!el.isConnected || meta.stage !== "loop" || meta.body === meta.wanted) return;
          scheduleSeamExit(el, meta);
        }, Math.max(24, Math.round(holdMs)));
        return;
      }
      meta.exitOnIteration = false;
      enterStage(el, meta, "tail", meta.body, 0, true);
    };

    function enterStage(el, meta, kind, body, seekMs, crossfadeTail) {
      cancelTimer(meta.timer);
      cancelTimer(meta.seamTimer);
      meta.timer = 0;
      meta.seamTimer = 0;
      meta.exitOnIteration = false;
      meta.layers = ensureDualLayers(el);
      bindStripEvents(el, meta);

      const key = sheetKeyOf(kind, body);
      const info = SHEETS[key] || SHEETS["default.loop"];
      const totalFrames = info.frames;
      const isTail = kind === "tail";
      const startFrame = isTail ? Math.max(0, totalFrames - TAIL_FRAMES) : 0;
      const playFrames = isTail ? totalFrames - startFrame : totalFrames;

      const prevSlot = meta.activeSlot;
      const prevLayer = prevSlot ? meta.layers[prevSlot] : null;
      const useSameSlot = !prevLayer || (!crossfadeTail && prevLayer._cdSheetKey === key && meta.stage !== kind);
      const nextSlot = useSameSlot ? prevSlot || "a" : prevSlot === "a" ? "b" : "a";
      const nextLayer = meta.layers[nextSlot];
      const otherLayer = meta.layers[nextSlot === "a" ? "b" : "a"];

      if (crossfadeTail && prevLayer && prevLayer !== nextLayer) {
        const curMs = readCurrentStageMs(meta) % (totalFrames * FRAME_MS);
        const frozenFrame = Math.min(totalFrames - 1, Math.floor(curMs / FRAME_MS));
        prevLayer.removeAttribute("data-cd-wm-play");
        prevLayer.removeAttribute("data-cd-wm-fade");
        prevLayer.setAttribute("data-cd-wm-active", "1");
        prevLayer.style.setProperty("--cd-wm-start", -(frozenFrame * 20) + "px");
        prevLayer.style.setProperty("--cd-wm-end", -(frozenFrame * 20) + "px");
        if (meta.fadeCleanupTimer) cancelTimer(meta.fadeCleanupTimer);
        meta.fadeCleanupTimer = armTimer(() => {
          meta.fadeCleanupTimer = 0;
          if (prevLayer && prevLayer !== meta.layers[meta.activeSlot]) {
            prevLayer.removeAttribute("data-cd-wm-active");
          }
        }, 340);
      } else if (otherLayer) {
        otherLayer.removeAttribute("data-cd-wm-active");
        otherLayer.removeAttribute("data-cd-wm-fade");
        otherLayer.removeAttribute("data-cd-wm-play");
      }

      const strip = stageLayerPaint(nextLayer, key, totalFrames, playFrames, startFrame, kind === "loop");
      const nextParity = meta.parity === "a" ? "b" : "a";
      meta.parity = nextParity;
      meta.activeSlot = nextSlot;
      if (meta.body !== body || kind === "in" || kind === "grow") {
        meta.bodyStartedAt = performance.now() - (seekMs || 0);
      }
      meta.stage = kind;
      meta.body = body;
      meta.sheetKey = key;
      meta.stageStartedAt = performance.now() - (seekMs || 0);

      nextLayer.setAttribute("data-cd-wm-active", "1");
      nextLayer.setAttribute("data-cd-wm-stage", kind);
      if (crossfadeTail) nextLayer.setAttribute("data-cd-wm-fade", "1");
      else nextLayer.removeAttribute("data-cd-wm-fade");

      if (info.held && kind === "loop") {
        nextLayer.removeAttribute("data-cd-wm-play");
        nextLayer.setAttribute("data-cd-wm-held", "1");
      } else {
        nextLayer.removeAttribute("data-cd-wm-held");
        nextLayer.setAttribute("data-cd-wm-play", nextParity);
      }

      el.setAttribute("data-cd-dot-state", body);
      el.setAttribute("data-cd-dot-stage", kind);

      if (strip && !(info.held && kind === "loop")) {
        const durMs = playFrames * FRAME_MS;
        const clampedSeek = kind === "loop" ? (seekMs || 0) % durMs : Math.min(Math.max(0, seekMs || 0), Math.max(0, durMs - FRAME_MS));
        snapAnimToFrameGrid(strip, clampedSeek);
      }

      if (!crossfadeTail) prewarmStandbySlot(meta, kind, body);

      if (kind === "grow" || kind === "in" || kind === "out" || kind === "tail") {
        const remainDur = Math.max(32, Math.round(playFrames * FRAME_MS - (seekMs || 0)));
        meta.timer = armTimer(() => {
          meta.timer = 0;
          if (!el.isConnected || meta.stage !== kind) return;
          advanceFromCompletedStage(el, meta);
        }, remainDur + 110);
      } else if (kind === "loop" && meta.wanted !== meta.body) {
        scheduleSeamExit(el, meta);
      }
    }

    const snapshotMetaForHandover = (meta, now) => {
      if (!meta || meta.stage === "depart") return null;
      return {
        leftAt: now,
        kind: meta.stage === "tail" ? "out" : meta.stage,
        body: meta.body || meta.wanted || "think",
        ms: meta.stage === "tail" ? 0 : readCurrentStageMs(meta)
      };
    };

    const trackDot = (el, targetActivity, isBlocked) => {
      if (!el) return;
      warmSheets();
      const wanted = isBlocked === true ? "blocked" : normalizeBody(targetActivity);
      let meta = markMeta.get(el);
      const now = performance.now();
      if (!meta) {
        const cid = _bus.getActiveThreadId() || "home";
        const prev = lastLeftByCid.get(cid);
        if (prev) lastLeftByCid.delete(cid);
        const canHandover = Boolean(prev && now - prev.leftAt <= HANDOVER_MS && prev.body);
        meta = {
          stage: "grow",
          body: wanted,
          wanted,
          sheetKey: "",
          parity: "b",
          activeSlot: "a",
          layers: null,
          eventsBound: false,
          exitOnIteration: false,
          stageStartedAt: now,
          bodyStartedAt: now,
          timer: 0,
          seamTimer: 0,
          fadeCleanupTimer: 0,
          cid
        };
        markMeta.set(el, meta);
        if (canHandover) {
          const elapsed = Math.max(0, now - prev.leftAt);
          enterStage(el, meta, prev.kind || "loop", normalizeBody(prev.body), (prev.ms || 0) + elapsed, false);
        } else if (wanted === "blocked") {
          enterStage(el, meta, "in", "blocked", 0, false);
        } else if (switchedIntoCidAt > 0 && now - switchedIntoCidAt < 650) {
          enterStage(el, meta, "loop", wanted, 0, false);
        } else {
          enterStage(el, meta, "grow", wanted, 0, false);
        }
      } else {
        meta.wanted = wanted;
        if (meta.stage === "depart") {
          enterStage(el, meta, "in", wanted, 0, false);
        } else if (meta.stage === "loop" && meta.body !== wanted) {
          scheduleSeamExit(el, meta);
        } else if (meta.stage === "loop" && meta.body === wanted) {
          meta.exitOnIteration = false;
          if (meta.seamTimer) {
            cancelTimer(meta.seamTimer);
            meta.seamTimer = 0;
          }
        } else if (meta.stage === "grow" || meta.stage === "out") {
          prewarmStandbySlot(meta, meta.stage, meta.body);
        }
      }
      tracked.add(el);
    };

    const departDot = (dot, immediateHandover) => {
      const meta = markMeta.get(dot);
      const now = performance.now();
      const cid = (meta && meta.cid) || _bus.getActiveThreadId() || "home";
      if (meta && meta.stage !== "depart") {
        const snap = snapshotMetaForHandover(meta, now);
        if (snap) lastLeftByCid.set(cid, snap);
      }
      tracked.delete(dot);
      if (meta) {
        cancelTimer(meta.timer);
        cancelTimer(meta.seamTimer);
        cancelTimer(meta.fadeCleanupTimer);
        meta.timer = 0;
        meta.seamTimer = 0;
        meta.fadeCleanupTimer = 0;
      }
      if (!dot.isConnected) return;
      if (immediateHandover) {
        dot.remove();
        return;
      }
      if (dot.getAttribute("data-cd-dot-stage") === "depart") return;
      dot.setAttribute("data-cd-dot-stage", "depart");
      if (meta) meta.stage = "depart";
      armTimer(() => {
        if (dot.isConnected) dot.remove();
      }, DEPART_MS + 20);
    };

    const WORKING_LABELS = { en: "Thinking", "zh-CN": "思考中", "zh-TW": "思考中", ja: "思考中", ko: "생각 중" };
    const readWorkingLabel = () => WORKING_LABELS[_bus.getLocale()] || "Thinking";

    const makeInstantEl = () => {
      const wrap = document.createElement("div");
      wrap.className = "cd-instant-wrap";
      wrap.setAttribute("data-cdx-ui", "1");
      wrap.setAttribute("data-cd-instant-loading", "1");
      wrap.innerHTML =
        '<div class="cd-instant-row">' +
        '<span class="cd-dot-ind" data-cdx-ui="1" aria-hidden="true">' + MARK_INNER + "</span>" +
        '<span class="cd-shimmer-text">' + readWorkingLabel() + "</span>" +
        "</div>";
      return wrap;
    };

    const isNativeIconWrapper = (el) => {
      if (!el || el.nodeType !== 1 || el.classList.contains("cd-dot-ind")) return false;
      if (el.hasAttribute("data-activity-icon-slot")) return true;
      const cls = typeof el.className === "string" ? el.className : "";
      if (/(?:^|\s)(?:icon-|firstLineIcon-|glyph-|releaseIcon-)/.test(cls)) return true;
      if (el.querySelector(".pulsing-dot")) return true;
      return false;
    };

    const isIconSlotCandidate = (el) => {
      if (!el || el.nodeType !== 1 || el.classList.contains("cd-dot-ind")) return false;
      const tag = el.tagName;
      if (tag === "BUTTON" || tag === "A" || el.getAttribute("role") === "button") return false;
      if (isNativeIconWrapper(el)) return true;
      const r = el.getBoundingClientRect();
      if (r.width > 48 || r.height > 48) return false;
      if (el.querySelector("svg")) return true;
      return r.width > 0 && r.width <= 36 && r.height > 0 && r.height <= 36 && !(el.textContent || "").trim();
    };

    const resolveDotMount = (el) => {
      if (!el || el.nodeType !== 1) return null;
      if (el.closest("[data-cd-instant-loading], [data-composer-body], [data-composer-request-card]")) return null;
      const cls = typeof el.className === "string" ? el.className : "";
      if (el.classList.contains("sr-only") || cls.includes("KeyboardAnnouncement")) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) return null;

      if (el.classList.contains("pulsing-dot")) {
        if (el.closest("[data-shimmer-visibility-root]")) return null;
        const statusRoot = el.closest('[role="status"]');
        const glyphHost = el.parentElement;
        if (glyphHost && statusRoot && glyphHost !== statusRoot) {
          return { host: glyphHost, mode: "icon-slot", textEl: statusRoot };
        }
        return null;
      }

      const isSafeFlexHost = (node) => {
        if (!node || node.nodeType !== 1) return false;
        const cs = getComputedStyle(node);
        if (cs.display === "grid" || cs.display === "inline-grid") return false;
        if (cs.justifyContent === "space-between" || cs.justifyContent === "space-around" || cs.justifyContent === "space-evenly") return false;
        if (cs.display === "flex" || cs.display === "inline-flex") {
          return cs.flexDirection !== "column" && cs.flexDirection !== "column-reverse";
        }
        return node.childElementCount <= 1;
      };

      const findSiblingIcon = (node, outer) => {
        const p1 = node && node.previousElementSibling;
        if (isIconSlotCandidate(p1)) return p1;
        const p2 = node && node.parentElement && node.parentElement.previousElementSibling;
        if (isIconSlotCandidate(p2)) return p2;
        if (outer && outer.firstElementChild && outer.firstElementChild !== node && isIconSlotCandidate(outer.firstElementChild)) {
          return outer.firstElementChild;
        }
        return null;
      };

      const textSlot = el.querySelector("[data-activity-text-slot]");
      if (textSlot) {
        if (isSafeFlexHost(el)) {
          return { host: el, mode: "before-node", before: textSlot, textEl: textSlot };
        }
        const iconSlot = findSiblingIcon(textSlot, el);
        if (iconSlot) {
          return { host: iconSlot, mode: "icon-slot", textEl: textSlot };
        }
        return { host: textSlot, mode: "inline-row", textEl: textSlot };
      }

      if (el.hasAttribute("data-response-starting")) {
        const outer = el.parentElement;
        if (outer && outer.getBoundingClientRect().height <= 80 && isSafeFlexHost(outer)) {
          return { host: outer, mode: "before-node", before: el, textEl: el };
        }
        const iconSlot = findSiblingIcon(el, outer);
        if (iconSlot) {
          return { host: iconSlot, mode: "icon-slot", textEl: el };
        }
        return { host: el, mode: "inline-row", textEl: el };
      }

      if (el.hasAttribute("data-shimmer-visibility-root")) {
        const textCol = el.parentElement;
        const outerRow = textCol && textCol.parentElement;
        if (outerRow && !outerRow.hasAttribute("data-turn-transcript") && outerRow.getBoundingClientRect().height <= 64 && isSafeFlexHost(outerRow)) {
          return { host: outerRow, mode: "before-node", before: textCol, textEl: el };
        }
        const iconSlot = findSiblingIcon(el, outerRow) || findSiblingIcon(textCol, outerRow);
        if (iconSlot) {
          return { host: iconSlot, mode: "icon-slot", textEl: el };
        }
        if (textCol && isSafeFlexHost(textCol)) {
          return { host: textCol, mode: "before-node", before: el, textEl: el };
        }
        return { host: el, mode: "inline-row", textEl: el };
      }

      if (el.closest("[data-shimmer-visibility-root]")) return null;
      const pDot = el.querySelector(".pulsing-dot");
      if (pDot && pDot.parentElement && pDot.parentElement !== el) {
        return { host: pDot.parentElement, mode: "icon-slot", textEl: el };
      }
      if (!isSafeFlexHost(el)) return null;
      return { host: el, mode: "inline-row", textEl: el };
    };

    const restoreHostNativeIcons = (host) => {
      if (!host || !host.isConnected) return;
      host.removeAttribute("data-cd-dot-host");
      host.removeAttribute("data-cd-status-wrap");
      host.removeAttribute("data-cd-status-row");
      host.querySelectorAll('[data-cd-native-ic="1"]').forEach((el) => el.removeAttribute("data-cd-native-ic"));
    };

    const pruneTracked = () => {
      const now = performance.now();
      for (const dot of [...tracked]) {
        if (dot.isConnected) continue;
        const meta = markMeta.get(dot);
        if (meta) {
          const cid = meta.cid || _bus.getActiveThreadId() || "home";
          const snap = snapshotMetaForHandover(meta, now);
          if (snap) lastLeftByCid.set(cid, snap);
          cancelTimer(meta.timer);
          cancelTimer(meta.seamTimer);
          cancelTimer(meta.fadeCleanupTimer);
          meta.timer = 0;
          meta.seamTimer = 0;
          meta.fadeCleanupTimer = 0;
        }
        tracked.delete(dot);
      }
    };

    const resolvedMountCache = new WeakMap();
    const resolveDotMountFast = (el) => {
      const cached = resolvedMountCache.get(el);
      if (cached && cached.host && cached.host.isConnected && cached.host.querySelector(":scope > .cd-dot-ind")) {
        return cached;
      }
      const next = resolveDotMount(el);
      if (next && next.host) resolvedMountCache.set(el, next);
      return next;
    };

    const syncStatuses = () => {
      if (document.hidden) return;
      pruneTracked();
      const page = _bus.getActivePage();
      if (!page || !page.querySelectorAll) return;
      const now = performance.now();
      const cid = _bus.getActiveThreadId() || "home";
      if (cid !== lastThreadCid) {
        lastThreadCid = cid;
        switchedIntoCidAt = now;
      }
      const hasApproval = Boolean(page.querySelector("[data-composer-request-card]"));
      const isRunning = Boolean(
        page.querySelector(
          '[data-composer-body] button[aria-label*="stop" i]:not(:disabled), [data-composer-body] button[aria-label*="cancel" i]:not(:disabled), [data-composer-body] button[aria-label*="停止"]:not(:disabled), [data-composer-body] button[aria-label*="中止"]:not(:disabled), [data-composer-body] button[aria-label*="중지"]:not(:disabled), [data-composer-rows] button.bg-neutral-solid:not(:disabled)'
        )
      );
      if (isRunning && !decodeScheduled) warmSheets();
      const liveRows = page.querySelectorAll(
        isRunning
          ? '[data-shimmer-visibility-root], [data-response-starting][role="status"], [data-turn-transcript] [role="status"], [data-virtualized-turn]:last-child [data-turn-activity-window] [data-activity-text-slot], [data-virtualized-turn]:last-child .pulsing-dot'
          : '[data-shimmer-visibility-root], [data-response-starting][role="status"]'
      );
      const activeHosts = new Set();

      for (let i = 0; i < liveRows.length; i++) {
        const el = liveRows[i];
        const rawSlotTxt = (el.textContent || "").trim();
        if (
          el.hasAttribute("data-activity-text-slot") &&
          !el.hasAttribute("data-shimmer-visibility-root") &&
          !el.querySelector("[data-shimmer-visibility-root]") &&
          PAST_TOOL_RE.test(rawSlotTxt)
        ) {
          continue;
        }
        const mount = resolveDotMountFast(el);
        if (!mount || !mount.host || activeHosts.has(mount.host)) continue;
        const txt = ((mount.textEl && mount.textEl.textContent) || el.textContent || "").trim();
        if (!txt) continue;
        activeHosts.add(mount.host);

        if (mount.mode === "icon-slot") {
          if (mount.host.getAttribute("data-cd-dot-host") !== "1") mount.host.setAttribute("data-cd-dot-host", "1");
          const ch = mount.host.children;
          for (let k = 0; k < ch.length; k++) {
            const c = ch[k];
            if (!c.classList.contains("cd-dot-ind") && c.getAttribute("data-cd-native-ic") !== "1") {
              c.setAttribute("data-cd-native-ic", "1");
            }
          }
        } else if (mount.mode === "before-node") {
          if (mount.host.getAttribute("data-cd-status-wrap") !== "1") mount.host.setAttribute("data-cd-status-wrap", "1");
          const ch = mount.host.children;
          for (let k = 0; k < ch.length; k++) {
            const c = ch[k];
            if (c === mount.before || c === mount.textEl) break;
            if (c.classList.contains("cd-dot-ind")) continue;
            if (isIconSlotCandidate(c) && c.getAttribute("data-cd-native-ic") !== "1") {
              c.setAttribute("data-cd-native-ic", "1");
            }
          }
        } else {
          if (mount.host.getAttribute("data-cd-status-row") !== "1") mount.host.setAttribute("data-cd-status-row", "1");
          const ch = mount.host.children;
          for (let k = 0; k < ch.length; k++) {
            const c = ch[k];
            if (c.classList.contains("cd-dot-ind")) continue;
            if (isNativeIconWrapper(c) && c.getAttribute("data-cd-native-ic") !== "1") {
              c.setAttribute("data-cd-native-ic", "1");
            }
          }
        }

        let dot = mount.host.querySelector(":scope > .cd-dot-ind");
        if (!dot) {
          dot = document.createElement("span");
          dot.className = "cd-dot-ind";
          dot.setAttribute("data-cdx-ui", "1");
          dot.setAttribute("aria-hidden", "true");
          dot.innerHTML = MARK_INNER;
          if (mount.mode === "before-node" && mount.before && mount.before.parentElement === mount.host) {
            mount.host.insertBefore(dot, mount.before);
          } else {
            mount.host.insertBefore(dot, mount.host.firstChild);
          }
        }
        const blocked = hasApproval && /^(?:waiting|needs|awaiting|等待|待機|대기|需要|確認待ち|승인 대기)/i.test(txt);
        trackDot(dot, classifyWithContext(txt, page, el, now), blocked);
      }

      page.querySelectorAll('[data-cd-dot-host="1"] > .cd-dot-ind, [data-cd-status-wrap="1"] > .cd-dot-ind, [data-cd-status-row="1"] > .cd-dot-ind').forEach((dot) => {
        const host = dot.parentElement;
        if (!activeHosts.has(host)) {
          restoreHostNativeIcons(host);
          departDot(dot, activeHosts.size > 0);
        }
      });

      const transcript = page.querySelector("[data-turn-transcript]");
      const existingInstant = page.querySelector("[data-cd-instant-loading]");
      if (cid !== lastProseCid) {
        lastProseCid = cid;
        lastProseLen = 0;
        lastProseGrewAt = 0;
        lastAnsNode = null;
      }
      if (isRunning && activeHosts.size === 0 && !hasApproval && transcript) {
        const answers = transcript.querySelectorAll('[data-turn-response="answer"], [data-local-conversation-final-assistant="true"]');
        const lastAns = answers.length ? answers[answers.length - 1] : null;
        if (lastAns !== lastAnsNode) {
          lastAnsNode = lastAns;
          lastProseLen = 0;
          lastProseGrewAt = 0;
        }
        const curLen = lastAns ? (lastAns.textContent || "").length : 0;
        if (curLen > lastProseLen) {
          if (lastProseLen > 0) lastProseGrewAt = now;
          lastProseLen = curLen;
        }
      } else if (!isRunning) {
        lastProseLen = 0;
        lastProseGrewAt = 0;
        lastAnsNode = null;
      }
      const isStreamingProse = isRunning && lastProseLen > 0 && now - lastProseGrewAt < 1200;
      const needInstant = isRunning && activeHosts.size === 0 && !hasApproval && !isStreamingProse && Boolean(transcript);
      if (needInstant) {
        const instAct = classifyWithContext("", page, transcript, now);
        if (!existingInstant) {
          const inst = makeInstantEl();
          transcript.appendChild(inst);
          const d = inst.querySelector(".cd-dot-ind");
          if (d) trackDot(d, instAct, false);
        } else {
          const d = existingInstant.querySelector(".cd-dot-ind");
          if (d) trackDot(d, instAct, false);
        }
      } else if (existingInstant) {
        const prevDot = existingInstant.querySelector(".cd-dot-ind");
        const prevMeta = prevDot ? markMeta.get(prevDot) : null;
        const snap = snapshotMetaForHandover(prevMeta, performance.now());
        if (snap) lastLeftByCid.set(cid, snap);
        existingInstant.remove();
      }
    };

    _bus.statusKick = syncStatuses;
    _bus.slowTicks.push(syncStatuses);
    _bus.visHandlers.push(syncStatuses);
    _bus.langHandlers.push(() => {
      const lbl = readWorkingLabel();
      document.querySelectorAll(".cd-instant-row .cd-shimmer-text").forEach((el) => {
        if (el.textContent !== lbl) el.textContent = lbl;
      });
    });

    window.__cdDots = {
      active: () => tracked.size,
      sheets: () => Object.keys(SHEET_URLS).length,
      list: () => {
        const out = [];
        for (const d of tracked) {
          const m = markMeta.get(d);
          if (m) out.push({ stage: m.stage, body: m.body, wanted: m.wanted, sheet: m.sheetKey, connected: d.isConnected });
        }
        return out;
      }
    };

    armTimer(() => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => warmSheets(), { timeout: 2500 });
      } else {
        warmSheets();
      }
    }, 1200);
    syncStatuses();

    onClean(() => {
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      tracked.clear();
      predecoded.length = 0;
      decodedKeys.clear();
      lastLeftByCid.clear();
      lastAnsNode = null;
      try {
        delete window.__cdDots;
      } catch {}
      document.querySelectorAll(".cd-dot-ind, [data-cd-instant-loading]").forEach((el) => el.remove());
      document.querySelectorAll('[data-cd-native-ic="1"]').forEach((el) => el.removeAttribute("data-cd-native-ic"));
      document.querySelectorAll('[data-cd-dot-host="1"], [data-cd-status-wrap="1"], [data-cd-status-row="1"]').forEach((el) => {
        el.removeAttribute("data-cd-dot-host");
        el.removeAttribute("data-cd-status-wrap");
        el.removeAttribute("data-cd-status-row");
      });
    });
  })();
