// 单张浏览：桌面和手机都是一次一张，点照片左半边上一张、右半边下一张。
(() => {
  const seriesIds = ["field-color", "field-monochrome", "color", "monochrome"];
  const root = document.documentElement;
  const main = document.querySelector("main");
  const nav = document.querySelector(".menu-panel");
  if (!main || !nav) return;

  // 从原页面收集每个系列的照片（FC–05 作为 Field / Color 第一张）
  const toItem = (img, title) => ({
    src: img.getAttribute("src"),
    srcset: img.getAttribute("srcset") || "",
    width: img.getAttribute("width"),
    height: img.getAttribute("height"),
    alt: img.getAttribute("alt") || "",
    title,
    linkNumber: Number(img.closest(".photo-button")?.dataset.linkNumber),
    align: img.closest(".photo-button")?.dataset.align || "", // 个别照片可设 data-align="right"（只在电脑上靠右）
  });
  const series = {};
  for (const id of seriesIds) {
    const section = document.getElementById(id);
    if (!section) continue;
    series[id] = [...section.querySelectorAll(".photo-button")].map((b) => toItem(b.querySelector("img"), b.dataset.title));
  }
  const opening = document.querySelector(".photo-first-card .photo-button");
  if (opening && series["field-color"]) series["field-color"].unshift(toItem(opening.querySelector("img"), opening.dataset.title));

  // 右侧舞台
  const viewer = document.createElement("section");
  viewer.className = "viewer";
  viewer.setAttribute("aria-label", "Photograph viewer");
  viewer.innerHTML = `<figure class="viewer-figure"><div class="viewer-stage" tabindex="0" aria-roledescription="carousel" aria-label="Photograph viewer — use left and right arrow keys or click left and right to browse"><img class="viewer-image" alt="" decoding="async" /></div><figcaption class="viewer-caption"><span class="viewer-title"></span><span class="viewer-count"></span></figcaption><div class="viewer-note"><p class="viewer-note-title"></p><p class="viewer-note-text"></p></div></figure>`;
  main.prepend(viewer);
  const stage = viewer.querySelector(".viewer-stage");
  const recovery = document.createElement("p");
  recovery.className = "viewer-recovery";
  recovery.setAttribute("role", "status");
  viewer.prepend(recovery);

  const mobileRecovery = matchMedia("(max-width: 768px), (max-width: 1100px) and (orientation: portrait) and (pointer: coarse), (max-width: 932px) and (max-height: 520px) and (pointer: coarse)");
  const layoutRecovery = () => {
    const scrollTop = viewer.scrollTop;
    viewer.classList.remove("is-recovery-reflow");
    if (!recovery.textContent || !mobileRecovery.matches) return;
    if (recovery.getBoundingClientRect().bottom + 8 > stage.getBoundingClientRect().top) {
      viewer.classList.add("is-recovery-reflow");
      viewer.scrollTop = scrollTop;
    }
  };
  let image = viewer.querySelector(".viewer-image");
  const titleEl = viewer.querySelector(".viewer-title");
  const countEl = viewer.querySelector(".viewer-count");
  const caption = viewer.querySelector(".viewer-caption");
  const note = viewer.querySelector(".viewer-note");
  const layoutNotices = () => {
    const scrollTop = viewer.scrollTop;
    viewer.classList.remove("is-opening-note-flow");
    layoutRecovery();
    if (mobileRecovery.matches && viewer.classList.contains("has-note") &&
        !viewer.classList.contains("is-recovery-reflow") &&
        note.getBoundingClientRect().top < caption.getBoundingClientRect().bottom + 20) {
      const stageTop = stage.getBoundingClientRect().top - viewer.getBoundingClientRect().top;
      viewer.style.setProperty("--opening-stage-top", stageTop + "px");
      viewer.classList.add("is-opening-note-flow");
    }
    if (scrollTop) viewer.scrollTop = scrollTop;
  };
  const noteTitle = viewer.querySelector(".viewer-note-title");
  const noteText = viewer.querySelector(".viewer-note-text");
  // 开场文字：取原 About 的标题和第一段，只放在打开网站时的第一张（Field / Color 第 1 张）下面
  const about = document.querySelector("#about");
  const openingText = {
    title: about?.querySelector("h2")?.textContent || "",
    text: about?.querySelector(".text-block p")?.textContent.trim() || "",
  };

  // 侧栏底部：邮箱与 Instagram 图标
  const links = document.createElement("div");
  links.className = "viewer-links";
  links.innerHTML = `<a href="mailto:gongjiajie5@icloud.com" aria-label="Email"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/></svg></a><a href="https://www.instagram.com/kyokaketsu/" target="_blank" rel="noreferrer" aria-label="Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/></svg></a>`;
  nav.after(links);

  let current = "field-color";
  let index = 0;
  let hasRendered = false;
  let lastAspect = 0;
  let activeTransition = null;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const preload = (item) => { if (!item) return; const i = new Image(); i.sizes = "100vw"; i.srcset = item.srcset; i.src = item.src; };
  // 预览（翻页稳定）：先在后台把下一张解码好，再连同编号、页码一起换上；
  // 解码前旧照片和旧编号保持不动，不会出现「编号已变、照片未到」或中间一帧空白
  let renderToken = 0;
  const render = (recoveryMessage = "") => {
    const list = series[current] || [];
    const item = list[index];
    if (!item) return;
    const token = ++renderToken;
    const shownIndex = index;
    const shownSeries = current;
    const next = new Image();
    next.className = "viewer-image";
    next.decoding = "async";
    next.sizes = "100vw"; // 让固有宽度不小于可用宽度，再由 max-width / max-height 等比收缩
    next.srcset = item.srcset;
    next.src = item.src;
    next.width = item.width;
    next.height = item.height;
    next.alt = item.alt;
    next.draggable = false; // 按下时手稍微移动也算点击，不变成拖走图片
    const decoded = next.decode ? next.decode().catch(() => {}) : new Promise((done) => { next.onload = next.onerror = done; });
    // 网络太慢时最多等 2.5 秒，之后照常换上（浏览器边下边显示）
    Promise.race([decoded, new Promise((done) => setTimeout(done, 2500))]).then(() => {
      if (token !== renderToken) return; // 期间又翻了页，以最新一次为准
      const wasAlignRight = viewer.classList.contains("is-align-right");
      const isAlignRight = item.align === "right";
      const nextAspect = Number(item.width) && Number(item.height) ? Number(item.width) / Number(item.height) : 0;
      const canTransition =
        hasRendered &&
        typeof document.startViewTransition === "function" &&
        !reducedMotion.matches &&
        !viewer.classList.contains("is-opening-note-flow") &&
        !viewer.classList.contains("is-recovery-reflow") &&
        wasAlignRight === isAlignRight &&
        (!mobileRecovery.matches || (lastAspect > 0 && nextAspect > 0 && Math.abs(lastAspect - nextAspect) < 0.08));

      const commit = () => {
        if (token !== renderToken) return;
        if (viewer.classList.contains("is-opening-note-flow")) viewer.scrollTop = 0;
        image.replaceWith(next);
        image = next;
        titleEl.textContent = item.title;
        shownToken = token;
        shownAt = performance.now();
        countEl.textContent = `${shownIndex + 1} / ${list.length}`;
        for (const link of nav.querySelectorAll(".nav-sub")) {
          const active = link.getAttribute("href") === "#" + shownSeries;
          link.classList.toggle("is-current", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
          if (active) {
            let progress = link.querySelector(".series-progress");
            if (!progress) {
              progress = document.createElement("span");
              progress.className = "series-progress";
              link.append(progress);
            }
            progress.textContent = countEl.textContent;
          } else {
            link.querySelector(".series-progress")?.remove();
          }
        }
        // 开场文字只在 Field / Color 第 1 张出现（手机端显示，桌面端隐藏）
        const isOpening = shownSeries === "field-color" && shownIndex === 0;
        noteTitle.textContent = isOpening ? openingText.title : "";
        noteText.textContent = isOpening ? openingText.text : "";
        viewer.classList.toggle("has-note", isOpening);
        viewer.classList.toggle("is-align-right", isAlignRight);

        recovery.textContent = "";
        layoutNotices();
        if (recoveryMessage) {
          const showRecovery = () => {
            if (token !== renderToken) return;
            recovery.textContent = recoveryMessage;
            layoutNotices();
          };
          if (next.naturalWidth) showRecovery();
          else if (!next.complete) next.addEventListener("load", showRecovery, { once: true });
        }

        updateCursor(lastSide);
        // 预览（网址记第几张）：第 1 张仍是 #color，之后写成 #color/3；只替换、不新增返回记录
        // 首页那张（Field / Color 第 1 张）保持不带井号的网址
        // 调序后保留旧分享链接，页码仍按实际观看顺序显示。
        const linkNumber = item.linkNumber || shownIndex + 1;
        const hash = shownSeries === "field-color" && !shownIndex ? "" : `#${shownSeries}${linkNumber > 1 ? "/" + linkNumber : ""}`;
        history.replaceState(null, "", hash || location.pathname + location.search);
      };

      hasRendered = true;
      lastAspect = nextAspect;
      if (canTransition) {
        try {
          activeTransition?.skipTransition?.();
          activeTransition = document.startViewTransition(commit);
        } catch {
          commit();
        }
      } else {
        commit();
      }
    });
    // 预加载前后各一张，再多备一张下一张（连点时少等）
    preload(list[index + 1]);
    preload(list[index + 2]);
    preload(list[index - 1]);
  };
  // 按住方向键时浏览器每秒发约 30 次：等这张真的出现并停留 0.4 秒，才翻下一张
  let shownToken = 0;
  let shownAt = 0;
  const holdTooSoon = (e) => e.repeat && (shownToken !== renderToken || performance.now() - shownAt < 400);
  const go = (step) => {
    const list = series[current] || [];
    const next = index + step;
    if (next < 0 || next >= list.length) return; // 到头不再反应
    index = next;
    render();
  };
  const openSeries = (id) => {
    if (!series[id]) return;
    current = id;
    index = 0;
    history.replaceState(null, "", `#${id}`);
    render();
  };

  // 照片左半边（和更左）上一张，右半边（和更右）下一张：按照片自己的中线分，手机横屏、竖幅照片也一样
  let lastSide = "next";
  const sideOf = (event) => {
    const photo = image.getBoundingClientRect();
    const r = photo.width ? photo : stage.getBoundingClientRect();
    return event.clientX - r.left < r.width / 2 ? "prev" : "next";
  };
  const updateCursor = (side) => {
    const list = series[current] || [];
    const atEnd = side === "prev" ? index === 0 : index === list.length - 1;
    stage.classList.toggle("is-prev", side === "prev" && !atEnd);
    stage.classList.toggle("is-next", side === "next" && !atEnd);
    stage.classList.toggle("is-end", atEnd);
  };
  stage.addEventListener("mousemove", (e) => { lastSide = sideOf(e); updateCursor(lastSide); });
  // 手指左右滑：左滑下一张、右滑上一张，松手才翻；双指、放大时、斜着滑、滑得太短都不算
  let swipeFrom = null;
  let swipedAt = -1000;
  // 听在 document 上：翻页过渡（约 140ms）期间触摸会落到 <html>，按位置算，连着滑不丢
  const onStage = (e, t) => {
    if (e.target !== root) return stage.contains(e.target);
    const r = stage.getBoundingClientRect();
    return t.clientX >= r.left && t.clientX <= r.right && t.clientY >= r.top && t.clientY <= r.bottom;
  };
  document.addEventListener("touchstart", (e) => {
    swipedAt = -1000; // 新的一次触摸：滑完马上点也算数
    const t = e.touches[0];
    swipeFrom = e.touches.length === 1 && onStage(e, t) && (window.visualViewport?.scale || 1) <= 1.05 ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener("touchcancel", () => { swipeFrom = null; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (!swipeFrom || !root.classList.contains("is-viewer")) return;
    const dx = e.changedTouches[0].clientX - swipeFrom.x;
    const dy = e.changedTouches[0].clientY - swipeFrom.y;
    swipeFrom = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    swipedAt = performance.now();
    go(dx < 0 ? 1 : -1);
  }, { passive: true });
  // 鼠标点照片不留下焦点，之后按键盘时照片外不会冒出方框；用 Tab 走到照片时方框仍在
  stage.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    document.activeElement?.blur?.();
  });
  stage.addEventListener("click", (e) => {
    if (performance.now() - swipedAt < 400) return; // 滑动后浏览器补发的点击不算
    go(sideOf(e) === "prev" ? -1 : 1);
  });
  // 翻页过渡（约 140ms）期间浏览器把点击交给 <html>，按位置补回，连点不丢
  document.addEventListener("click", (e) => {
    if (e.target !== root || !root.classList.contains("is-viewer")) return;
    const r = stage.getBoundingClientRect();
    if (!r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    go(sideOf(e) === "prev" ? -1 : 1);
  });

  // 目录点击切换系列（不再滚动页面）
  document.addEventListener("click", (e) => {
    if (!root.classList.contains("is-viewer")) return;
    const a = e.target.closest(".menu-panel a, .brand");
    if (!a) return;
    // 按着 Ctrl / ⌘ / Shift 点＝想开新标签或新窗口：挡住 script.js 的旧处理，交给浏览器
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) { e.stopImmediatePropagation(); return; }
    const href = a.getAttribute("href") || "";
    const id = href === "#top" ? "field-color" : href.slice(1);
    if (!series[id]) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // 再点正在看的系列只收起手机菜单，照片、页码、网址都不动；站名仍回首页
    if (!(id === current && !a.classList.contains("brand"))) openSeries(id);
    a.blur(); // 之后按方向键时不显示目录上的焦点框
    // 手机菜单开着时，选完系列顺手关上
    if (document.querySelector(".site-sidebar")?.classList.contains("is-open")) document.querySelector(".menu-toggle")?.click();
  }, true);

  // 准备换系列时先备好那个系列的第 1 张：鼠标移到或 Tab 到系列名备这一张，手机打开菜单时备其余三张
  const warm = (id) => { if (id !== current && series[id]) preload(series[id][0]); };
  const warmLink = (e) => {
    const href = e.target.closest?.(".nav-sub")?.getAttribute("href");
    if (href) warm(href.slice(1));
  };
  nav.addEventListener("mouseover", warmLink);
  nav.addEventListener("focusin", warmLink);
  document.querySelector(".menu-toggle")?.addEventListener("click", () => {
    if (mobileRecovery.matches) seriesIds.forEach(warm);
  });

  document.addEventListener("keydown", (e) => {
    if (!root.classList.contains("is-viewer")) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); if (!holdTooSoon(e)) go(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); if (!holdTooSoon(e)) go(-1); }
  });

  root.classList.add("is-viewer");
  // 打开时读 #系列/第几张；编号不存在就从该系列第 1 张开始
  // 聊天软件常把紧跟在链接后面的标点一起算进网址（#color/3。）：只取前面有效的部分
  const cleanHash = (hash) => hash.slice(1).replace(/%2f/gi, "/").toLowerCase().replace(/[^a-z0-9/-].*$/s, "").replace(/[/-]+$/, "");
  const readHash = (hash) => {
    const parts = cleanHash(hash).split("/");
    const [startId, startNo] = parts;
    let recoveryMessage = "";
    if (seriesIds.includes(startId) && series[startId]) {
      current = startId;
      index = 0;
      if (parts.length > 2 || startNo) {
        const number = parts.length === 2 && /^[0-9]+$/.test(startNo) ? Number(startNo) : NaN;
        if (Number.isSafeInteger(number) && number >= 1 && number <= series[startId].length) {
          index = series[startId].findIndex((photo, i) => (photo.linkNumber || i + 1) === number);
          if (index < 0) index = 0;
        } else {
          const label = nav.querySelector(`a[href="#${startId}"]`)?.firstChild.textContent.trim(); // 只取系列名，不带后面的页码
          recoveryMessage = `Photo link unavailable. Start of ${label || startId}.`;
        }
      }
    }
    return recoveryMessage;
  };
  const recoveryMessage = readHash(location.hash);
  // 同一标签页里换成另一条照片链接（或按返回键回到上一条）时，跟着换照片
  window.addEventListener("hashchange", (e) => {
    if (!root.classList.contains("is-viewer")) return;
    const hash = new URL(e.newURL).hash;
    if (!hash || hash === "#top") { current = "field-color"; index = 0; render(); return; }
    if (seriesIds.includes(cleanHash(hash).split("/")[0])) render(readHash(hash));
  });
  let layoutFrame = 0;
  const scheduleNoticeLayout = () => {
    cancelAnimationFrame(layoutFrame);
    layoutFrame = requestAnimationFrame(layoutNotices);
  };
  window.addEventListener("resize", scheduleNoticeLayout);
  if (typeof ResizeObserver === "function") {
    const noticeObserver = new ResizeObserver(scheduleNoticeLayout);
    noticeObserver.observe(note);
    noticeObserver.observe(caption);
    noticeObserver.observe(recovery);
  }
  render(recoveryMessage);
})();
