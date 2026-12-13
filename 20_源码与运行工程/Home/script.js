(async function () {
  function updateCurrentDate() {
    const now = new Date();
    const time = document.querySelector("[data-current-date]");
    if (time) {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(now);
      const part = type => parts.find(item => item.type === type)?.value;
      time.dateTime = [part("year"), part("month"), part("day")].join("-");
      time.textContent = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Shanghai", day: "2-digit", month: "short", year: "numeric"
      }).format(now);
    }
    // Refresh at the next Shanghai midnight, including pages left open overnight.
    const shanghai = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const elapsed = ((shanghai.getUTCHours() * 60 + shanghai.getUTCMinutes()) * 60
      + shanghai.getUTCSeconds()) * 1000 + shanghai.getUTCMilliseconds();
    clearTimeout(dateTimer);
    dateTimer = setTimeout(updateCurrentDate, 86400000 - elapsed + 50);
  }
  let dateTimer;
  updateCurrentDate();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateCurrentDate();
  });

  if ((await window.cmsStore?.ready) === false) return;
  const cmsData = window.cmsStore?.getPublicData?.();
  const cmsRender = window.cmsRender;
  const hero = document.querySelector("[data-hero]");
  const photoStage = document.querySelector(".photo-stage");
  const photoStrip = document.querySelector("[data-photo-strip]");
  const photoIndex = document.querySelector("[data-photo-index]");
  const heroControl = document.querySelector(".hero-control");
  const nextFrame = document.querySelector("[data-next-frame]");
  const openEdit = document.querySelector("[data-open-edit]");
  const comparison = document.querySelector(".comparison-section");
  const editingNotes = document.querySelector(".comparison-note-details");
  const compactNotes = matchMedia("(max-width: 640px)");
  const setEditingNotesLayout = () => { if (editingNotes) editingNotes.open = !compactNotes.matches; };
  setEditingNotesLayout();
  compactNotes.addEventListener("change", setEditingNotesLayout);
  let featured = [];
  let comparisonConfig = {};
  let resetComparison = () => {};

  function renderCmsHome(data) {
    if (!data || !cmsRender) return;
    cmsRender.applySeo("home");
    cmsRender.applyChrome("home");
    const settings = data.settings || {};
    const homeHero = settings.homeHero || {};
    const gallery = Array.isArray(data.gallery) ? data.gallery : [];
    const text = (value, fallback) => String(value ?? fallback ?? "");
    const title = document.querySelector("#home-title");
    if (title) title.textContent = text(homeHero.heroHeadline, title.textContent);
    const archiveMeta = document.querySelector(".archive-meta");
    if (archiveMeta) {
      const strong = archiveMeta.querySelector("strong");
      const values = archiveMeta.querySelectorAll("b");
      if (strong) strong.textContent = text(homeHero.archiveNo, strong.textContent);
      if (values[1]) values[1].textContent = text(homeHero.basedIn || settings.globalInfo?.defaultLocation, values[1].textContent);
    }

    // Match the photography overview before selecting featured records.
    // Public data already excludes drafts and non-public categories.
    featured = gallery
      .filter(photo => !Array.isArray(photo.displayScopes) || photo.displayScopes.includes("overview"))
      .filter(photo => photo.featured === true)
      .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));
    if (photoStrip) {
      photoStrip.classList.add("is-print-stack");
      photoStrip.innerHTML = featured.map((photo, index) => {
        const number = String(index + 1).padStart(2, "0");
        const display = window.cmsPages.safeUrl(photo.image || cmsRender.defaultImage, true) || cmsRender.defaultImage;
        const image = window.cmsStore.thumbnailFor(photo) || display;
        const meta = [photo.year, photo.categoryLabel || photo.category, photo.film]
          .filter(value => value && !/^(?:null|undefined)$/i.test(String(value).trim())).join("  /  ");
        return '<button class="film-card" type="button" data-photo-card data-index="' + (index + 1)
          + '" data-photo-id="' + cmsRender.escapeAttr(photo.id) + '" aria-pressed="false" aria-label="Focus frame '
          + number + ': ' + cmsRender.escapeAttr(photo.title || "Untitled") + '">'
          + '<span class="film-meta">' + cmsRender.escapeHtml(meta || "Selected frame") + '</span>'
          + '<img data-cms-lazy-src="' + cmsRender.escapeAttr(image) + '" data-cms-fallback="' + cmsRender.escapeAttr(display) + '" alt="' + cmsRender.escapeAttr(photo.altText || photo.title || "Selected photograph")
          + '" width="320" height="400" decoding="async" loading="lazy" fetchpriority="low" />'
          + '<span class="film-foot" aria-hidden="true">' + number + ' / SELECTED</span></button>';
      }).join("");
    }
    if (photoIndex) {
      photoIndex.innerHTML = featured.map((photo, index) =>
        '<button type="button" data-photo-node="' + (index + 1) + '" aria-label="Focus frame '
        + String(index + 1).padStart(2, "0") + ': ' + cmsRender.escapeAttr(photo.title || "Untitled") + '">'
        + String(index + 1).padStart(2, "0") + '</button>'
      ).join("");
    }
    const empty = document.querySelector("[data-featured-empty]");
    if (empty) {
      empty.hidden = featured.length > 0;
      empty.textContent = "Selected photographs will appear here soon.";
    }
    if (heroControl) heroControl.hidden = !featured.length || data.componentVisibility?.home?.["Photo Strip"] === false;
    if (nextFrame) {
      nextFrame.hidden = !featured.length || data.componentVisibility?.home?.["Photo Strip"] === false;
      nextFrame.disabled = featured.length < 2;
    }

    comparisonConfig = settings.homeComparison || {};
    renderComparison(comparisonConfig, featured[0]);

  }
  function renderComparison(globalConfig, photo) {
    const section = document.querySelector(".comparison-section");
    const stage = document.querySelector("[data-comparison-stage]");
    if (!section || !stage) return;
    const config = window.cmsHomeComparison.configuration({homeComparison:globalConfig}, photo, location.href);
    const safeImage = value => window.cmsPages.safeUrl(String(value || ""), true);
    const photoImage = photo ? safeImage(photo.image || cmsRender.defaultImage) || cmsRender.defaultImage : "";
    const before = safeImage(config.beforeImage);
    const imageKey = value => { try { const url=new URL(value,location.href);url.hash="";return url.href; } catch (_) { return ""; } };
    const hasPair = Boolean(photo && before && imageKey(before) !== imageKey(photoImage));
    const mode = !photo ? "empty" : hasPair ? "pair" : "single";
    const beforeImage = stage.querySelector("[data-comparison-before]");
    const afterImage = stage.querySelector("[data-comparison-after]");
    section.dataset.comparisonMode = mode;
    section.dataset.comparisonPhotoId = photo?.id || "";
    stage.classList.remove("is-demo");
    stage.classList.toggle("is-single", mode === "single");
    window.cmsStore.loadPhoto(afterImage, photo ? photoImage : "", { lazy: true, priority: "low" });
    window.cmsStore.loadPhoto(beforeImage, hasPair ? before : "", { lazy: true, priority: "low" });
    const photoAlt = photo?.altText || photo?.title || "所选照片";
    beforeImage.alt = hasPair ? config.beforeAlt || photoAlt + "的原片画面" : "";
    afterImage.alt = photo ? photoAlt + "的成片画面" : "";
    const title = section.querySelector("[data-comparison-title]");
    if (title && globalConfig.title !== undefined) title.textContent = String(globalConfig.title);
    for (const [key, selector] of Object.entries({lightNote:"[data-comparison-light]",toneNote:"[data-comparison-tone]",detailNote:"[data-comparison-detail]"})) {
      const node=section.querySelector(selector);if(node)node.textContent=photo?String(config[key]??""):"";
    }
    section.querySelector("[data-comparison-work]").textContent = photo ? config.workTitle || photo.title || "Untitled" : "暂无精选照片";
    section.querySelector("[data-comparison-badge]").textContent = !photo ? "等待精选 / NO SELECTION" : hasPair ? "原片 / 成片" : "成片 / FINISHED";
    const disclosure = section.querySelector("#comparison-disclosure");
    disclosure.hidden = hasPair || !photo;
    disclosure.textContent = "这张照片暂未配置原片，当前展示成片。";
    stage.querySelector("[data-comparison-range]").setAttribute("aria-describedby",hasPair?"comparison-instructions":"comparison-disclosure");
    resetComparison();
  }

  function setupComparison() {
    const stage = document.querySelector("[data-comparison-stage]");
    const range = stage?.querySelector("[data-comparison-range]");
    if (!stage || !range) return;
    const images = [...stage.querySelectorAll("img")];
    const buttons = [...document.querySelectorAll("[data-comparison-view]")];
    const status = stage.querySelector("[data-comparison-status]");
    const finishedImage = stage.querySelector("[data-comparison-after]");
    const beforeLabel = stage.querySelector("[data-label-before]");
    const afterLabel = stage.querySelector("[data-label-after]");
    const setPosition = value => {
      const position = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
      range.value = String(position);
      stage.style.setProperty("--comparison-position", position + "%");
      range.setAttribute("aria-valuetext", "原片显示 " + position + "%，成片显示 " + (100 - position) + "%");
      beforeLabel.hidden = position < 15;
      afterLabel.hidden = position > 85;
      buttons.forEach(button => button.setAttribute("aria-pressed", String(
        Number(button.dataset.comparisonView) === (position === 0 ? 0 : position === 100 ? 100 : 50)
      )));
    };
    const updateLoadState = () => {
      const empty = stage.closest(".comparison-section").dataset.comparisonMode === "empty";
      const pair = stage.closest(".comparison-section").dataset.comparisonMode === "pair";
      const visibleImages = pair ? images : images.filter(image => image.matches("[data-comparison-after]"));
      const error = !empty && visibleImages.some(image => image.dataset.cmsPhotoError === "true" || (image.hasAttribute("src") && image.complete && image.naturalWidth === 0 && !image.dataset.cmsPhotoPending));
      const ready = !empty && visibleImages.every(image => image.complete && image.naturalWidth > 0);
      if (ready && finishedImage.naturalHeight) {
        stage.style.setProperty("--comparison-image-ratio", finishedImage.naturalWidth / finishedImage.naturalHeight);
      } else if (empty) {
        stage.style.removeProperty("--comparison-image-ratio");
      }
      stage.classList.toggle("has-load-error", error);
      stage.setAttribute("aria-busy", String(!empty && !ready && !error));
      range.disabled = !ready || !pair;
      buttons.forEach(button => button.disabled = !ready || !pair);
      status.hidden = ready;
      status.textContent = empty ? "暂无精选照片可对照，请在后台设置摄影总览精选。"
        : error ? "对照图片暂时无法加载，请稍后重试。" : "正在载入影像…";
    };
    images.forEach(image => {
      image.addEventListener("load", updateLoadState);
      image.addEventListener("error", updateLoadState);
      new MutationObserver(updateLoadState).observe(image, {
        attributes: true, attributeFilter: ["data-cms-photo-error", "data-cms-photo-pending"]
      });
    });
    range.addEventListener("input", () => setPosition(range.value));
    let pointerId = null;
    const moveToPointer = event => {
      const rect = stage.getBoundingClientRect();
      if (rect.width) setPosition((event.clientX - rect.left) / rect.width * 100);
    };
    range.addEventListener("pointerdown", event => {
      if (range.disabled || !event.isPrimary || event.button !== 0) return;
      if (event.pointerType === "mouse") event.preventDefault();
      pointerId = event.pointerId;
      range.focus({ preventScroll: true });
      range.setPointerCapture(pointerId);
      moveToPointer(event);
    });
    range.addEventListener("pointermove", event => {
      if (event.pointerId === pointerId) moveToPointer(event);
    });
    const endDrag = event => {
      if (event.pointerId !== pointerId) return;
      if (range.hasPointerCapture(pointerId)) range.releasePointerCapture(pointerId);
      pointerId = null;
    };
    range.addEventListener("pointerup", endDrag);
    range.addEventListener("pointercancel", endDrag);
    range.addEventListener("lostpointercapture", () => { pointerId = null; });
    buttons.forEach(button => button.addEventListener("click", () => setPosition(button.dataset.comparisonView)));
    const reset = () => {
      if (pointerId !== null && range.hasPointerCapture(pointerId)) range.releasePointerCapture(pointerId);
      pointerId = null;
      setPosition(stage.closest(".comparison-section").dataset.comparisonMode === "pair" ? 50 : 0);
      updateLoadState();
    };
    reset();
    return reset;
  }
  renderCmsHome(cmsData);
  window.cmsPages?.apply("home");
  const useFeaturedFolio = featured.length > 0 && Boolean(photoStrip && photoStage && !photoStage.hidden);
  hero?.classList.toggle("is-featured-folio", useFeaturedFolio);
  const canOpenEdit = useFeaturedFolio && comparison && !comparison.hidden;
  if (openEdit) openEdit.hidden = !canOpenEdit;
  resetComparison = setupComparison() || resetComparison;

  const photoCards = Array.from(document.querySelectorAll("[data-photo-card]"));
  const photoNodes = Array.from(document.querySelectorAll("[data-photo-node]"));
  const countLabel = document.querySelector("[data-selection-count]");
  const titleLabel = document.querySelector("[data-selection-title]");
  let selectedIndex = Math.max(1, Math.min(featured.length, Math.trunc(Number(cmsData?.settings?.homeDefaultIndex) || 1)));
  let activeIndex = selectedIndex;

  function sizeFeaturedPaper(image) {
    if (!useFeaturedFolio) return;
    const ratio = image.naturalHeight ? image.naturalWidth / image.naturalHeight : 0;
    if (ratio > 0) photoStrip.style.setProperty("--folio-native", String(ratio));
    // Fit the white mount to the print without moving the controls.
    if (ratio > 0) photoStrip.style.setProperty("--folio-print-aspect", String(ratio));
    else photoStrip.style.removeProperty("--folio-print-aspect");
  }
  photoStrip?.addEventListener("load", event => {
    if (event.target.matches(".film-card.is-active img")) sizeFeaturedPaper(event.target);
  }, true);

  function setActiveArchive(index) {
    if (!featured[index - 1]) return;
    activeIndex = index;
    photoCards.forEach(card => {
      const active = Number(card.dataset.index) === index;
      const depth = (Number(card.dataset.index) - index + featured.length) % featured.length;
      card.classList.toggle("is-active", active);
      card.dataset.depth = String(depth);
      card.hidden = depth > 2;
      card.tabIndex = active ? 0 : -1;
      card.inert = !active;
      card.setAttribute("aria-pressed", String(active));
      const image = card.querySelector("img");
      if (image) image.fetchPriority = active ? "high" : "low";
      if (active && image) {
        sizeFeaturedPaper(image);
        window.cmsStore.loadPhoto(image, featured[index - 1].image, { priority: "high" });
      }
    });
    photoNodes.forEach(node => {
      const active = Number(node.dataset.photoNode) === index;
      node.classList.toggle("is-active", active);
      if (active) node.setAttribute("aria-current", "true");
      else node.removeAttribute("aria-current");
    });
    const node = photoNodes[index - 1];
    if (photoIndex && node) {
      const rowRect = photoIndex.getBoundingClientRect();
      const nodeRect = node.getBoundingClientRect();
      if (nodeRect.left < rowRect.left || nodeRect.right > rowRect.right) {
        photoIndex.scrollTo({ left: node.offsetLeft - (photoIndex.clientWidth - node.offsetWidth) / 2, behavior: "auto" });
      }
    }
    if (countLabel) countLabel.textContent = String(index).padStart(2, "0") + " / " + String(featured.length).padStart(2, "0");
    if (titleLabel) titleLabel.textContent = featured[index - 1].title || "Untitled";
  }
  function selectArchive(index) {
    if (!featured[index - 1]) return;
    selectedIndex = index;
    setActiveArchive(index);
    renderComparison(comparisonConfig, featured[index - 1]);
    if (canOpenEdit) {
      const paired = comparison.dataset.comparisonMode === "pair";
      openEdit.firstChild.textContent = paired ? "Compare " : "View print ";
      photoCards[index - 1].setAttribute("aria-label", (paired ? "Compare edits for " : "View print of ") + (featured[index - 1].title || "selected photograph"));
    }
  }
  photoNodes.forEach(node => node.addEventListener("click", () => {
    selectArchive(Number(node.dataset.photoNode));
  }));

  function handleArchiveKeys(event) {
    if (!featured.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 1 : event.key === "End" ? featured.length
      : Math.min(featured.length, Math.max(1, activeIndex + (event.key === "ArrowRight" ? 1 : -1)));
    selectArchive(next);
    if (photoIndex?.contains(event.target)) photoNodes[next - 1]?.focus({ preventScroll: true });
    else photoCards[next - 1]?.focus({ preventScroll: true });
  }
  photoStage?.addEventListener("keydown", handleArchiveKeys);
  photoIndex?.addEventListener("keydown", handleArchiveKeys);
  let drag, dragged = false, opening = false;
  function enterEditingRoom() {
    if (!canOpenEdit || opening) return;
    const stage = comparison.querySelector("[data-comparison-stage]");
    const from = photoCards[selectedIndex - 1]?.querySelector("img");
    if (!stage || !from) return;
    const move = () => {
      comparison.classList.add("is-visible");
      stage.scrollIntoView({ block: "center", behavior: "instant" });
      const range = stage.querySelector("[data-comparison-range]");
      (range.disabled ? stage : range).focus({ preventScroll: true });
    };
    const motion = window.wongMotion;
    if (!motion?.enabled("pageTransition") || !document.startViewTransition || !from.naturalWidth) {
      move();
      return;
    }
    opening = true;
    from.style.viewTransitionName = "selected-print";
    const transition = motion.transition(() => {
      from.style.removeProperty("view-transition-name");
      stage.style.viewTransitionName = "selected-print";
      move();
    });
    const tidy = () => {
      from.style.removeProperty("view-transition-name");
      stage.style.removeProperty("view-transition-name");
      opening = false;
    };
    if (transition) transition.finished.then(tidy, tidy);
    else tidy();
  }
  openEdit?.addEventListener("click", enterEditingRoom);
  photoStrip?.addEventListener("click", event => {
    if (event.detail && dragged) return;
    if (event.target.closest(".film-card.is-active")) enterEditingRoom();
  });
  photoStrip?.addEventListener("pointerdown", event => {
    if (event.isPrimary) dragged = false;
    if (featured.length < 2 || !event.isPrimary || event.button !== 0 || !event.target.closest(".film-card.is-active")) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, card: event.target.closest(".film-card") };
    drag.card.setPointerCapture(event.pointerId);
  });
  photoStrip?.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    if (Math.hypot(dx, event.clientY - drag.y) > 7) dragged = true;
    if (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(event.clientY - drag.y)) return;
    if (window.wongMotion?.motionAllowed === false) return;
    drag.card.style.setProperty("--drag-x", dx + "px");
    drag.card.style.setProperty("--drag-turn", Math.max(-20, Math.min(20, dx / 11)) + "deg");
  });
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    const { x, y, card } = drag;
    drag = null;
    card.style.removeProperty("--drag-x");
    card.style.removeProperty("--drag-turn");
    const dx = event.clientX - x;
    if (event.type !== "pointerup" || Math.hypot(dx, event.clientY - y) > 7) dragged = true;
    if (event.type !== "pointerup" || Math.abs(dx) < 42 || Math.abs(dx) <= Math.abs(event.clientY - y)) return;
    const focused = photoStrip.contains(document.activeElement);
    selectArchive((selectedIndex - 1 + (dx < 0 ? 1 : -1) + featured.length) % featured.length + 1);
    if (focused) photoCards[selectedIndex - 1]?.focus({ preventScroll: true });
  }
  photoStrip?.addEventListener("pointerup", finishDrag);
  photoStrip?.addEventListener("pointercancel", finishDrag);
  photoStrip?.addEventListener("lostpointercapture", finishDrag);
  photoStrip?.addEventListener("dragstart", event => event.preventDefault());
  selectArchive(selectedIndex);

  nextFrame?.addEventListener("click", () => {
    if (featured.length < 2) return;
    selectArchive(selectedIndex % featured.length + 1);
  });
  const revealSections = document.querySelectorAll(".reveal-section");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealSections.forEach(section => observer.observe(section));
  } else revealSections.forEach(section => section.classList.add("is-visible"));

  if (hero && matchMedia("(pointer: fine)").matches) {
    hero.addEventListener("mousemove", event => {
      if (window.wongMotion && !window.wongMotion.enabled("parallax")) return;
      const rect = hero.getBoundingClientRect();
      hero.style.setProperty("--hero-x", ((event.clientX - rect.left) / rect.width - 0.5) * 10 + "px");
      hero.style.setProperty("--hero-y", ((event.clientY - rect.top) / rect.height - 0.5) * 6 + "px");
    });
    const reset = () => {
      hero.style.setProperty("--hero-x", "0px");
      hero.style.setProperty("--hero-y", "0px");
    };
    hero.addEventListener("mouseleave", reset);
    window.addEventListener("wong:motionchange", reset);
    window.addEventListener("blur", reset);
  }
  await window.cmsStore?.finishLoading?.();
})();
