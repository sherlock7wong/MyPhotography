(async function () {
  if ((await window.cmsStore?.ready) === false) return;
  const data = window.cmsStore?.getPublicData?.();
  const render = window.cmsRender;
  const collections = window.projectCollections;
  if (!data || !render || !collections) return;
  const projects = Array.isArray(data.projects) ? data.projects : [];
  const params = new URL(location.href).searchParams;
  const requestedId = params.get("project") || "";
  const project = projects.find(item => String(item.id) === requestedId);
  const fromValue = params.get("fromPage") || "1";
  const parsed = /^\d+$/.test(fromValue) ? Number(fromValue) : 1;
  const fromPage = Math.max(1, Math.min(Math.max(1, Math.ceil(projects.length / collections.pageSize)), parsed));
  const labels = data.settings?.pageContent?.projects || {};
  const safeUrl = (value, image = false) => window.cmsPages.safeUrl(value, image);
  const text = (selector, value) => { const node = document.querySelector(selector); if (node) node.textContent = value || ""; };
  render.applyChrome("projects");
  document.querySelector("[data-project-back]").href = "index.html?page=" + fromPage;
  const switcher = document.querySelector("[data-project-switch]");
  switcher.innerHTML = projects.map(item => '<a href="' + render.escapeAttr(safeUrl(collections.detailUrl(item.id, fromPage))) + '"' + (item.id === project?.id ? ' class="is-active" aria-current="page"' : '') + '>' + render.escapeHtml(item.title || "Untitled Project") + '</a>').join("");
  if (!projects.length) switcher.closest(".project-switcher").hidden = true;
  function revealCurrentProject() {
    const selected = switcher.querySelector('[aria-current="page"]');
    if (!selected || switcher.scrollWidth <= switcher.clientWidth) return;
    const bounds = switcher.getBoundingClientRect(), active = selected.getBoundingClientRect();
    if (active.left < bounds.left || active.right > bounds.right) switcher.scrollLeft += active.left - bounds.left - (switcher.clientWidth - active.width) / 2;
  }
  revealCurrentProject();
  window.addEventListener("resize", revealCurrentProject);


  if (!project) {
    document.querySelector("[data-project-missing]").hidden = false;
    window.cmsPages?.apply("projects");
    render.applySeo("projects", { projectId: requestedId });
    return;
  }
  const categories = new Map((data.categories || []).map(item => [item.id, item.name]));
  const theme = project.theme || (project.categoryIds || []).map(id => categories.get(id)).filter(Boolean).join(" / ");
  const displayYear = value => String(value || "").trim().replace(/^year to be added$/i, "");
  const year = displayYear(project.year);
  text("[data-project-detail-title]", project.title || "Untitled Project");
  text("[data-project-detail-theme]", theme);
  text("[data-project-detail-location]", project.location);
  text("[data-project-detail-year]", year);
  text("[data-project-detail-description]", project.description);
  document.querySelector("[data-project-detail-theme]").hidden = !theme;
  document.querySelector("[data-project-detail-description]").hidden = !project.description;
  document.querySelector("[data-project-detail-location]").parentElement.hidden = !project.location;
  document.querySelector("[data-project-detail-year]").parentElement.hidden = !year;
  const photos = collections.photos(data, project);
  const cover = document.querySelector("[data-project-detail-cover]");
  const coverUrl = safeUrl(project.coverImage, true);
  const duplicateCover = photos.length === 1 && coverUrl === safeUrl(photos[0].image, true);
  if (coverUrl && !duplicateCover) { window.cmsStore.loadPhoto(cover, coverUrl, { priority: "high" }); cover.alt = project.coverAlt || project.title || "Project cover"; }
  else cover.parentElement.hidden = true;
  const unit = labels.detailPhotoUnit ?? "images";
  const photoUnit = photos.length === 1 && unit === "images" ? "image" : unit;
  text("[data-project-photo-unit]", photoUnit);
  const pageSize = collections.pageSize;
  const pageCount = Math.ceil(photos.length / pageSize);
  const grid = document.querySelector("[data-project-photo-grid]");
  const pagination = document.querySelector("[data-project-photo-pagination]");
  const pageGroups = document.querySelector("[data-project-photo-groups]");
  const dialog = document.querySelector("[data-project-lightbox]");
  const image = dialog.querySelector("[data-project-lightbox-image]");
  const filmStage = dialog.querySelector("[data-project-film-stage]");
  const filmFrame = dialog.querySelector("[data-project-film-frame]");
  const loading = dialog.querySelector("[data-project-image-loading]");
  const imageError = dialog.querySelector("[data-project-image-error]");
  const previous = dialog.querySelector("[data-project-lightbox-prev]");
  const next = dialog.querySelector("[data-project-lightbox-next]");
  const close = dialog.querySelector("[data-project-lightbox-close]");
  const number = value => String(value).padStart(2, "0");
  let photoPage = 1, activeIndex = 0, previousOverflow = "";
  let imageRequest = 0, pendingImage, fitRequest;
  let naturalWidth = 4, naturalHeight = 3;
  const find = selector => document.querySelector(selector);
  const bookToggle = find("[data-project-book-toggle]");
  const book = find("#project-photobook");
  const spread = find("[data-project-book-spread]");
  const bookPrev = find("[data-project-book-prev]");
  const bookNext = find("[data-project-book-next]");
  const singlePage = matchMedia("(max-width: 680px)");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let bookIndex = 0;
  let bookSwipe = null;
  let turnAnimations = [];
  const motionAllowed = () => !reduceMotion.matches && document.documentElement.dataset.wongMotion !== "reduced";
  // A pair gets title and end papers so both photographs still have a page turn.
  const turnSize = () => singlePage.matches || photos.length === 2 ? 1 : 2;
  text("[data-project-book-title]", project.title || "Photobook");

  // Keep the old resting page under the returning face until it lands on the spine.
  function finishTurn() {
    turnAnimations.forEach(animation => animation.cancel());
    turnAnimations = [];
    spread.querySelectorAll(".project-book-overlay").forEach(leaf => leaf.remove());
  }

  function animateTurn(oldPages, direction, tilt) {
    const forward = direction > 0;
    const lifted = forward ? oldPages.at(-1) : oldPages[0];
    if (!direction || !motionAllowed() || !lifted?.animate) return;
    const landing = forward ? spread.firstElementChild : spread.lastElementChild;
    const duration = singlePage.matches ? 390 : 610;
    oldPages.forEach(leaf => {
      leaf.setAttribute("aria-hidden", "true");
      leaf.classList.add("project-book-overlay", forward ? "project-book-forward" : "project-book-backward");
      spread.append(leaf);
    });
    // The two faces meet edge-on. A narrow screen only shows the page leaving the binding.
    const options = { duration, easing: "cubic-bezier(.4,.04,.28,1)" };
    const rotate = angle => "rotateY(" + (angle * direction) + "deg)";
    const edge = singlePage.matches ? 1 : .5;
    const outgoing = lifted.animate([
      { transform: rotate(-tilt), filter: "brightness(1)" },
      { transform: rotate(-90), filter: "brightness(.68)", offset: edge },
      { transform: rotate(-91), filter: "brightness(.68)" }
    ], options);
    turnAnimations.push(outgoing);
    if (!singlePage.matches) {
      turnAnimations.push(landing.animate([
        { transform: rotate(91), filter: "brightness(.75)" },
        { transform: rotate(90), filter: "brightness(.75)", offset: edge },
        { transform: rotate(0), filter: "brightness(1)" }
      ], options));
    }
    outgoing.onfinish = () => { if (turnAnimations.includes(outgoing)) finishTurn(); };
  }

  function renderBook(direction = 0, tilt = 0) {
    finishTurn();
    resetSwipe();
    const pageSize = turnSize();
    const first = bookIndex - bookIndex % pageSize;
    const last = Math.min(first + pageSize, photos.length);
    const oldPages = [...spread.children].filter(node => node.matches(".project-book-page"));
    const titlePage = !singlePage.matches && photos.length === 2 && first === 0;
    const leaves = Array.from({ length: singlePage.matches ? 1 : 2 }, (_, offset) => {
      const index = first + offset - Number(titlePage);
      const photo = photos[index];
      const leaf = document.createElement("figure");
      leaf.className = "project-book-page";
      leaf.dataset.side = offset || singlePage.matches ? "right" : "left";
      if (!photo) {
        leaf.setAttribute("aria-hidden", "true");
        leaf.classList.add("project-book-endpaper");
        leaf.textContent = project.title || "Photobook";
        return leaf;
      }
      const image = document.createElement("img");
      image.alt = photo.altText || photo.title || "Photograph";
      image.decoding = "async";
      image.draggable = false;
      const caption = document.createElement("figcaption");
      caption.textContent = [number(index + 1), photo.title].filter(Boolean).join(" / ");
      leaf.append(image, caption);
      const display = safeUrl(photo.image, true) || render.defaultImage;
      const source = window.cmsStore.webPhotoFor?.(display, spread) || display;
      window.cmsStore.loadPhoto(image, source, { fallback: display });
      return leaf;
    });
    const focusedButton = document.activeElement;
    spread.replaceChildren(...leaves);
    bookPrev.disabled = first === 0;
    bookNext.disabled = last === photos.length;
    book.style.setProperty("--read-progress", last / photos.length);
    text("[data-project-book-status]", "Page " + (first + 1) + (last > first + 1 ? "–" + last : "") + " / " + photos.length);
    animateTurn(oldPages, direction, tilt);
    if ((bookPrev.disabled && focusedButton === bookPrev) || (bookNext.disabled && focusedButton === bookNext)) {
      spread.focus({ preventScroll: true });
    }
  }

  function turnBook(direction, tilt = 0) {
    if (book.hidden || (direction < 0 ? bookPrev.disabled : bookNext.disabled)) return;
    const pageSize = turnSize();
    bookIndex = bookIndex - bookIndex % pageSize + direction * pageSize;
    renderBook(direction, tilt);
  }

  bookToggle.hidden = photos.length < 2;
  function showBook(open, direct = false) {
    if (bookToggle.hidden) return;
    book.hidden = !open;
    bookToggle.setAttribute("aria-expanded", String(open));
    if (open) {
      renderBook();
      spread.focus({ preventScroll: true });
      book.scrollIntoView({ block: "center", behavior: !direct && motionAllowed() ? "smooth" : "instant" });
    } else {
      finishTurn();
      resetSwipe();
      const url = new URL(location.href);
      if (url.searchParams.get("view") === "book") {
        url.searchParams.delete("view");
        history.replaceState(history.state, "", url);
      }
      bookToggle.focus();
    }
  }
  bookToggle.addEventListener("click", () => showBook(book.hidden));
  find("[data-project-book-close]").addEventListener("click", () => showBook(false));
  bookPrev.addEventListener("click", () => turnBook(-1));
  bookNext.addEventListener("click", () => turnBook(1));
  singlePage.addEventListener("change", () => { if (!book.hidden) renderBook(); });
  const stopMotion = () => { if (!motionAllowed()) { finishTurn(); resetSwipe(); } };
  window.addEventListener("wong:motionchange", stopMotion);
  reduceMotion.addEventListener("change", stopMotion);
  book.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      showBook(false);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      bookIndex = event.key === "Home" ? 0 : photos.length - 1;
      renderBook();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      turnBook(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  function resetSwipe() {
    bookSwipe?.leaf?.style.removeProperty("transform");
    bookSwipe?.leaf?.style.removeProperty("transform-origin");
    bookSwipe = null;
  }
  spread.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    finishTurn();
    bookSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    spread.setPointerCapture(event.pointerId);
  });
  spread.addEventListener("pointermove", event => {
    if (event.pointerId !== bookSwipe?.id || !motionAllowed()) return;
    const dx = event.clientX - bookSwipe.x;
    const forward = dx < 0;
    bookSwipe.leaf?.style.removeProperty("transform");
    bookSwipe.leaf?.style.removeProperty("transform-origin");
    bookSwipe.tilt = 0;
    if (Math.abs(dx) <= Math.max(6, Math.abs(event.clientY - bookSwipe.y)) || (forward ? bookNext : bookPrev).disabled) return;
    bookSwipe.leaf = forward ? spread.lastElementChild : spread.firstElementChild;
    bookSwipe.tilt = Math.min(28, Math.abs(dx) * .22);
    if (singlePage.matches && !forward) bookSwipe.leaf.style.transformOrigin = "right center";
    bookSwipe.leaf.style.transform = "rotateY(" + (forward ? -1 : 1) * bookSwipe.tilt + "deg)";
  });
  spread.addEventListener("pointerup", event => {
    if (event.pointerId !== bookSwipe?.id) return;
    const dx = event.clientX - bookSwipe.x;
    const dy = event.clientY - bookSwipe.y;
    const tilt = bookSwipe.tilt;
    resetSwipe();
    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy)) {
      turnBook(dx < 0 ? 1 : -1, tilt);
      spread.focus({ preventScroll: true });
    }
  });
  spread.addEventListener("lostpointercapture", resetSwipe);
  spread.addEventListener("pointercancel", resetSwipe);

  const proofDesk = find("#project-proof-desk");
  const tray = find("[data-proof-tray]");
  const playSelection = find("[data-proof-play]");
  const pause = find("[data-proof-pause]");
  const flip = find("[data-proof-flip]");
  const back = find("[data-proof-back]");
  const favoriteKey = "wong.photography.favorites";
  const selectable = photos.map(photo => !photo.legacyCover && Boolean(photo.id));
  const canSelect = data.settings?.photographyView?.favoritesEnabled !== false && selectable.some(Boolean);
  let favorites = new Set(), sheet = false, storageAvailable = !window.cmsStore.isDraftPreview;
  let playOrder = null, playing = false, timer, opener, viewerActive = false;

  function readFavorites() {
    if (!storageAvailable) return;
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteKey) || "[]");
      favorites = new Set(Array.isArray(saved) ? saved : []);
    } catch (_) { /* Keep session selections when storage is unavailable. */ }
  }
  function selectedIndices() {
    return photos.flatMap((photo, index) => selectable[index] && favorites.has(photo.id) ? [index] : []);
  }
  function refreshSelection() {
    if (!sheet) return;
    const selected = selectedIndices();
    grid.querySelectorAll("[data-proof-pick]").forEach(button => {
      const index = Number(button.dataset.proofPick), marked = favorites.has(photos[index].id);
      button.setAttribute("aria-pressed", String(marked));
      button.setAttribute("aria-label", (marked ? "Remove " : "Select ") + (photos[index].title || "frame " + (index + 1)));
    });
    text("[data-proof-count]", selected.length ? selected.length + (selected.length === 1 ? " frame" : " frames") : "Circle a frame number to add it.");
    text("[data-proof-jump]", "View selection (" + selected.length + ")");
    const list = find("[data-proof-list]");
    list.replaceChildren(...selected.map(index => {
      const row = document.createElement("li"), label = document.createElement("span"), button = document.createElement("button");
      label.textContent = number(index + 1) + " · " + (photos[index].title || "Untitled");
      button.type = "button"; button.textContent = "×"; button.dataset.proofRemove = index;
      button.setAttribute("aria-label", "Remove " + label.textContent);
      row.append(label, button); return row;
    }));
    playSelection.disabled = !selected.length;
    const enquire = find("[data-proof-enquire]");
    enquire.hidden = !selected.length || selected.length > 5;
    find("[data-proof-limit]").hidden = selected.length <= 5;
    enquire.removeAttribute("href");
    if (!enquire.hidden) {
      const url = new URL("../Contact/index.html", location.href);
      url.searchParams.set("project", project.id);
      selected.forEach(index => url.searchParams.append("work", photos[index].id));
      enquire.href = url.href;
    }
  }
  function changePick(index, removeOnly = false) {
    if (!canSelect || !selectable[index]) return;
    readFavorites();
    const id = photos[index].id;
    if (removeOnly || favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    if (storageAvailable) {
      try { localStorage.setItem(favoriteKey, JSON.stringify([...favorites])); } catch (_) { storageAvailable = false; }
    }
    refreshSelection();
  }
  readFavorites();
  find("[data-proof-tools]").hidden = !photos.length;
  find("[data-proof-toggle]").hidden = !canSelect;
  find("[data-proof-series]").hidden = photos.length < 2;
  find("[data-proof-toggle]").addEventListener("click", event => {
    sheet = !sheet; proofDesk.classList.toggle("is-proof-sheet", sheet);
    event.currentTarget.setAttribute("aria-pressed", String(sheet));
    tray.hidden = find("[data-proof-jump]").hidden = !sheet;
    renderPhotoPage(photoPage, { updateHistory: false });
  });
  tray.addEventListener("click", event => {
    const remove = event.target.closest("[data-proof-remove]");
    if (!remove) return;
    const index = Number(remove.dataset.proofRemove);
    changePick(index, true);
    (tray.querySelector("[data-proof-remove]") || grid.querySelector('[data-proof-pick="' + index + '"]') || find("[data-proof-toggle]")).focus({ preventScroll: true });
  });
  window.addEventListener("storage", event => {
    if (event.key === favoriteKey || event.key === null) { readFavorites(); refreshSelection(); }
  });
  window.addEventListener("pageshow", () => { readFavorites(); refreshSelection(); });
  text("[data-project-photo-count]", String(photos.length));
  text("[data-project-total-photo-count]", String(photos.length));
  text("[data-project-photo-page-count]", String(pageCount));
  text("[data-project-film-brand]", data.settings?.globalInfo?.brandName || "WonG");
  const content = find("[data-project-detail-content]");
  const notes = find("[data-project-notes]");
  find("[data-project-photos-empty]").hidden = !!photos.length;
  find("[data-project-page-index]").hidden = pageCount < 2;
  find("[data-project-browse]").hidden = photos.length < 2;
  find(".project-collection-facts").hidden = photos.length < 2;
  find("[data-project-overview-page]").parentElement.hidden = pageCount < 2;
  find(".project-collection-heading").hidden = photos.length < 2;
  pagination.hidden = pageCount < 2;
  notes.hidden = !project.description && !project.location && !year;
  notes.open = !photos.length;
  content.dataset.emptyCollection = String(!photos.length);
  content.dataset.singleCollection = String(photos.length === 1);
  content.hidden = false;

  function readPhotoPage() {
    const value = new URL(location.href).searchParams.get("photoPage") || "1";
    return Math.max(1, Math.min(Math.max(1, pageCount), /^\d+$/.test(value) ? Number(value) : 1));
  }
  function writePhotoUrl(replace = false, index = (photoPage - 1) * pageSize) {
    const url = new URL(location.href);
    url.searchParams.set("photoPage", String(photoPage));
    const state = { ...(history.state || {}), projectPhotoPage: photoPage, projectPhotoIndex: index };
    if (url.href !== location.href || replace) history[replace ? "replaceState" : "pushState"](state, "", url);
  }
  function renderPagination() {
    const start = (photoPage - 1) * pageSize;
    const summary = document.createElement("span");
    summary.className = "gallery-page-summary";
    summary.setAttribute("role", "status");
    summary.append(document.createTextNode((photos.length ? start + 1 : 0) + "–" + Math.min(start + pageSize, photos.length) + " / " + photos.length + " "));
    const unit = document.createElement("span");
    unit.dataset.projectPhotoUnit = "";
    unit.textContent = photoUnit;
    summary.append(unit);
    const controls = document.createElement("div"); controls.className = "gallery-page-controls";
    function button(label, target, disabled = false) {
      const node = document.createElement("button");
      node.type = "button"; node.dataset.projectPhotoPage = String(target); node.textContent = label; node.disabled = disabled;
      node.setAttribute("aria-controls", "project-photo-results");
      if (typeof target === "number") { node.setAttribute("aria-label", "Page " + target); if (target === photoPage) node.setAttribute("aria-current", "page"); }
      return node;
    }
    controls.append(button(labels.pagePrevText ?? "← Prev", "prev", photoPage <= 1));
    const visible = Array.from({ length: pageCount }, (_, i) => i + 1).filter(page => page === 1 || page === pageCount || Math.abs(page - photoPage) <= 1);
    let last = 0;
    for (const page of visible) {
      if (page - last > 1) { const gap = document.createElement("span"); gap.textContent = "…"; gap.setAttribute("aria-hidden", "true"); controls.append(gap); }
      controls.append(button(number(page), page)); last = page;
    }
    controls.append(button(labels.pageNextText ?? "Next →", "next", !photos.length || photoPage >= pageCount));
    pagination.replaceChildren(summary, controls);
    pagination.dataset.currentPage = String(photos.length ? photoPage : 0);
    pagination.dataset.pageCount = String(pageCount);
  }
  function renderPageGroups() {
    pageGroups.innerHTML = Array.from({ length: pageCount }, (_, index) => {
      const start = index * pageSize, page = index + 1;
      const preview = photos.slice(start, start + 3).map(photo => '<img data-cms-lazy-src="' + render.escapeAttr(window.cmsStore.thumbnailFor(photo)) + '" data-cms-fallback="' + render.escapeAttr(safeUrl(photo.image, true) || render.defaultImage) + '" alt="" width="56" height="38" loading="lazy" decoding="async" />').join("");
      return '<button class="project-page-group" type="button" data-project-photo-group="' + page + '" aria-label="Page ' + page + ': ' + (start + 1) + '–' + Math.min(start + pageSize, photos.length) + '" aria-controls="project-photo-results"' + (page === photoPage ? ' aria-current="page"' : '') + '><span class="project-page-group-number">' + number(page) + '</span><span class="project-page-group-previews" aria-hidden="true">' + preview + '</span></button>';
    }).join("");
    const selected = pageGroups.querySelector('[aria-current="page"]');
    if (selected && pageGroups.scrollWidth > pageGroups.clientWidth) {
      const bounds = pageGroups.getBoundingClientRect(), active = selected.getBoundingClientRect();
      if (active.left < bounds.left || active.right > bounds.right) pageGroups.scrollLeft += active.left - bounds.left - (pageGroups.clientWidth - active.width) / 2;
    }
  }
  function renderPhotoPage(nextPage, { updateHistory = true, replace = false, index } = {}) {
    photoPage = Math.max(1, Math.min(Math.max(1, pageCount), nextPage));
    const start = (photoPage - 1) * pageSize;
    grid.innerHTML = photos.slice(start, start + pageSize).map((photo, localIndex) => {
      const index = start + localIndex, title = photo.title || "";
      const meta = [photo.location, displayYear(photo.year) || photo.date].filter(Boolean).join(" · ");
      const label = sheet && selectable[index]
        ? '<button type="button" class="project-proof-number" data-proof-pick="' + index + '" aria-pressed="false"><span>' + number(index + 1) + '</span></button>'
        : '<span class="project-photo-number">' + number(index + 1) + '</span>';
      return '<figure class="project-photo-card"><button type="button" data-project-photo="' + render.escapeAttr(photo.id) + '" data-photo-index="' + index + '" aria-label="' + render.escapeAttr("Open photograph: " + (title || index + 1)) + '"><img data-cms-lazy-src="' + render.escapeAttr(safeUrl(photo.image, true) || render.defaultImage) + '" alt="' + render.escapeAttr(photo.altText || title || "Project photograph") + '" width="800" height="600" loading="lazy" decoding="async" /></button><figcaption>' + label + '<div><h3>' + render.escapeHtml(title) + '</h3>' + (meta ? '<p>' + render.escapeHtml(meta) + '</p>' : '') + '</div></figcaption></figure>';
    }).join("");
    grid.dataset.currentPage = String(photos.length ? photoPage : 0);
    text("[data-project-current-photo-page]", String(photos.length ? photoPage : 0));
    renderPagination(); renderPageGroups();
    refreshSelection();
    if (updateHistory) writePhotoUrl(replace, index);
    window.cmsPages?.apply("projects");
    document.querySelectorAll("[data-project-photo-unit]").forEach(node => { node.textContent = photoUnit; });
  }
  function changePage(page, target) {
    if (page === photoPage) return;
    renderPhotoPage(page);
    if (target?.dataset.projectPhotoPage) {
      const value = target.dataset.projectPhotoPage;
      (pagination.querySelector('[data-project-photo-page="' + value + '"]:not(:disabled)') || pagination.querySelector('[aria-current="page"]'))?.focus({ preventScroll: true });
    } else pageGroups.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    const bounds = grid.getBoundingClientRect();
    if (bounds.top < 0) grid.scrollIntoView({ block: "start", behavior: "auto" });
  }
  pagination.addEventListener("click", event => {
    const button = event.target.closest("[data-project-photo-page]"); if (!button || button.disabled) return;
    const value = button.dataset.projectPhotoPage;
    changePage(value === "prev" ? photoPage - 1 : value === "next" ? photoPage + 1 : Number(value), button);
  });
  pageGroups.addEventListener("click", event => {
    const button = event.target.closest("[data-project-photo-group]"); if (button) changePage(Number(button.dataset.projectPhotoGroup), button);
  });

  function fitFilmFrame() {
    if (!dialog.open || filmFrame.hidden) return;
    const bounds = filmStage.getBoundingClientRect(), style = getComputedStyle(filmFrame);
    const value = key => parseFloat(style[key]) || 0;
    const insetX = value("paddingLeft") + value("paddingRight") + value("borderLeftWidth") + value("borderRightWidth");
    const insetY = value("paddingTop") + value("paddingBottom") + value("borderTopWidth") + value("borderBottomWidth");
    const width = Math.max(1, bounds.width - insetX), height = Math.max(1, bounds.height - insetY);
    const ratio = Math.min(width / naturalWidth, height / naturalHeight);
    filmFrame.style.width = Math.floor(naturalWidth * ratio + insetX) + "px";
    filmFrame.style.height = Math.floor(naturalHeight * ratio + insetY) + "px";
  }
  function scheduleFilmFit() { cancelAnimationFrame(fitRequest); fitRequest = requestAnimationFrame(fitFilmFrame); }
  function loadPhoto(photo) {
    const token = ++imageRequest;
    pendingImage?.cancel();
    naturalWidth = 4; naturalHeight = 3;
    image.hidden = true; image.removeAttribute("src");
    filmFrame.setAttribute("aria-busy", "true");
    loading.hidden = false; imageError.hidden = true; scheduleFilmFit();
    const probe = new Image(); let timeout;
    const finish = success => {
      clearTimeout(timeout); probe.onload = probe.onerror = null;
      if (token !== imageRequest) return;
      pendingImage = null;
      filmFrame.setAttribute("aria-busy", "false"); loading.hidden = true; imageError.hidden = success;
      if (success) {
        naturalWidth = probe.naturalWidth; naturalHeight = probe.naturalHeight;
        image.src = probe.src; image.alt = photo.altText || photo.title || "Project photograph"; image.hidden = false;
      }
      if (playOrder) { if (success) scheduleSlide(); else setPlaying(false); }
      scheduleFilmFit();
    };
    probe.onload = () => finish(probe.naturalWidth > 0 && probe.naturalHeight > 0);
    probe.onerror = () => finish(false);
    timeout = setTimeout(() => finish(false), 12000);
    pendingImage = { cancel() { clearTimeout(timeout); probe.onload = probe.onerror = null; probe.src = ""; } };
    probe.src = safeUrl(photo.image, true) || render.defaultImage;
  }
  function showPhoto(index, { synchronizePage = true } = {}) {
    if (!photos.length) return;
    clearTimeout(timer);
    showBack(false);
    activeIndex = (index + photos.length) % photos.length;
    const nextPage = Math.floor(activeIndex / pageSize) + 1;
    if (synchronizePage && nextPage !== photoPage) renderPhotoPage(nextPage, { index: activeIndex });
    else if (synchronizePage) writePhotoUrl(true, activeIndex);
    const photo = photos[activeIndex];
    image.draggable = false;
    text("[data-project-lightbox-title]", photo.title || "");
    text("[data-project-lightbox-meta]", [photo.location, displayYear(photo.year) || photo.date].filter(Boolean).join(" · "));
    text("[data-project-lightbox-description]", photo.description || "");
    const position = playOrder ? playOrder.indexOf(activeIndex) : activeIndex;
    const length = playOrder ? playOrder.length : photos.length;
    text("[data-project-lightbox-position]", number(position + 1) + " / " + number(length));
    text("[data-project-film-title]", photo.title || "");
    text("[data-project-film-label]", labels.detailFilmLabel ?? "Projects");
    previous.disabled = playOrder ? position <= 0 : photos.length < 2;
    next.disabled = playOrder ? position >= length - 1 : photos.length < 2;
    if (playOrder && next.disabled) setPlaying(false);
    else if (playOrder) pause.textContent = playing ? "Pause" : "Play";
    dialog.dataset.photoId = String(photo.id || "");
    loadPhoto(photo);
  }
  function showBack(visible) {
    flip.textContent = visible ? "See photograph" : "See back";
    flip.setAttribute("aria-pressed", String(visible));
    back.hidden = !visible; filmFrame.hidden = visible;
    if (!visible) { scheduleFilmFit(); return; }
    setPlaying(false);
    const photo = photos[activeIndex];
    const facts = [
      ["Work", photo.title], ["Series", project.title],
      ["Frame", number(activeIndex + 1) + " / " + number(photos.length)],
      ["Location", photo.location], ["Date", photo.date || displayYear(photo.year)],
      ["Notes", photo.description]
    ];
    back.replaceChildren(...facts.filter(([, value]) => value !== null && value !== undefined && String(value).trim()).map(([name, value]) => {
      const line = document.createElement("div"), label = document.createElement("strong"), field = document.createElement("span");
      label.textContent = name; field.textContent = value; line.append(label, field); return line;
    }));
  }
  function scheduleSlide() {
    clearTimeout(timer);
    if (playing && dialog.open && !document.hidden && !image.hidden && back.hidden) timer = setTimeout(() => stepPhoto(1), 5000);
  }
  function setPlaying(value) {
    playing = value;
    pause.textContent = value ? "Pause" : next.disabled ? "Replay" : "Play";
    scheduleSlide();
  }
  function stepPhoto(delta) {
    if (!playOrder) { showPhoto(activeIndex + delta); return; }
    const index = playOrder[playOrder.indexOf(activeIndex) + delta];
    if (index !== undefined) showPhoto(index, { synchronizePage: false });
  }
  function togglePlaying() {
    if (!playOrder || playOrder.length < 2) return;
    if (!playing && (next.disabled || !imageError.hidden)) showPhoto(next.disabled ? playOrder[0] : activeIndex, { synchronizePage: false });
    if (!back.hidden) showBack(false);
    setPlaying(!playing);
  }
  function openPhoto(index, order = null, source = null) {
    if (!photos[index]) return;
    playOrder = order; opener = source;
    playing = Boolean(order && order.length > 1);
    pause.hidden = !order || order.length < 2;
    pause.textContent = "Pause";
    text("[data-proof-scope]", order ? source === playSelection ? "Selection" : "Series" : "");
    dialog.classList.toggle("is-projecting", Boolean(order));
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal(); viewerActive = true;
    showPhoto(index, { synchronizePage: !order }); scheduleFilmFit();
    (order && order.length > 1 ? pause : close).focus({ preventScroll: true });
  }
  function closePhoto() { if (dialog.open) { dialog.close(); finishClose(); } }
  grid.addEventListener("click", event => {
    const pick = event.target.closest("[data-proof-pick]");
    if (pick) { changePick(Number(pick.dataset.proofPick)); return; }
    const button = event.target.closest("[data-project-photo]");
    if (button) openPhoto(Number(button.dataset.photoIndex));
  });
  find("[data-proof-series]").addEventListener("click", event => openPhoto(0, photos.map((_, index) => index), event.currentTarget));
  playSelection.addEventListener("click", () => {
    const selected = selectedIndices();
    if (selected.length) openPhoto(selected[0], selected, playSelection);
  });
  flip.addEventListener("click", () => showBack(back.hidden));
  pause.addEventListener("click", togglePlaying);
  document.addEventListener("visibilitychange", () => { if (document.hidden && playOrder) setPlaying(false); });
  previous.addEventListener("click", () => stepPhoto(-1));
  next.addEventListener("click", () => stepPhoto(1));
  close.addEventListener("click", closePhoto);
  function finishClose() {
    if (dialog.open || !viewerActive) return;
    viewerActive = false;
    ++imageRequest; pendingImage?.cancel(); pendingImage = null; cancelAnimationFrame(fitRequest);
    document.body.style.overflow = previousOverflow;
    clearTimeout(timer); playing = false; playOrder = null;
    (opener || grid.querySelector('[data-photo-index="' + activeIndex + '"]'))?.focus({ preventScroll: true });
    opener = null;
  }
  dialog.addEventListener("close", finishClose);
  dialog.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); stepPhoto(event.key === "ArrowLeft" ? -1 : 1); }
    if (event.code === "Space" && playOrder && !event.target.closest("button")) { event.preventDefault(); togglePlaying(); }
    if (event.key === "Escape") { event.preventDefault(); closePhoto(); }
  });
  dialog.addEventListener("click", event => { if (event.target === dialog || event.target === filmStage) closePhoto(); });
  let swipe;
  image.addEventListener("pointerdown", event => { if (event.isPrimary && event.pointerType === "touch") swipe = { x: event.clientX, y: event.clientY, id: event.pointerId }; });
  image.addEventListener("pointerup", event => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y; swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) stepPhoto(dx < 0 ? 1 : -1);
  });
  image.addEventListener("pointercancel", () => { swipe = null; });
  window.addEventListener("resize", scheduleFilmFit);
  if ("ResizeObserver" in window) new ResizeObserver(scheduleFilmFit).observe(filmStage);
  window.addEventListener("popstate", event => {
    renderPhotoPage(readPhotoPage(), { updateHistory: false });
    if (dialog.open) {
      if (playOrder) { closePhoto(); return; }
      const candidate = event.state?.projectPhotoIndex;
      const first = (photoPage - 1) * pageSize;
      const index = Number.isInteger(candidate) && candidate >= first && candidate < Math.min(first + pageSize, photos.length) ? candidate : first;
      showPhoto(index, { synchronizePage: false });
    }
  });
  window.addEventListener("pagehide", closePhoto);
  renderPhotoPage(readPhotoPage(), { replace: true });
  if (params.get("view") === "book") showBook(true, true);
  render.applySeo("projects", { projectId: project.id });
})();
