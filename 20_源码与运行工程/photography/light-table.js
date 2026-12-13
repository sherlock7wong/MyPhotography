(() => {
  "use strict";

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  window.wongLightTable = function createLightTable(root, options = {}) {
    root.innerHTML = `
      <div class="lt-heading">
        <div>
          <h2 tabindex="-1">Light table</h2>
          <p data-light-summary></p>
        </div>
        <button type="button" data-light-exit><span aria-hidden="true">← </span>Back to gallery</button>
      </div>
      <div class="lt-toolbar" data-light-toolbar>
        <label class="lt-group-label">
          <span class="sr-only">Collection</span>
          <select data-light-group></select>
        </label>
        <p data-light-help></p>
        <div class="lt-controls" aria-label="Light table zoom">
          <button type="button" data-light-zoom-out aria-label="Zoom out">−</button>
          <output data-light-scale aria-label="Magnification"></output>
          <button type="button" data-light-zoom-in aria-label="Zoom in">+</button>
          <button type="button" data-light-fit>Fit to view</button>
          <button type="button" data-light-actual aria-label="Actual size"><span>Actual size</span><span>1:1</span></button>
        </div>
      </div>
      <p class="lt-empty" data-light-empty hidden>No photographs match this view.</p>
      <div class="lt-stage" data-light-viewport tabindex="0" aria-label="Photograph canvas. Use the arrow keys to pan, plus or minus to zoom.">
        <div class="lt-world" data-light-world></div>
      </div>
      <div class="lt-legend">
        <button type="button" data-light-titles aria-pressed="false">Show titles</button>
      </div>
      <dialog class="lt-dialog" data-light-dialog aria-label="Photograph viewer">
        <article class="lt-viewer">
          <header class="lt-viewer-top">
            <button type="button" data-light-close>Back to light table</button>
            <button type="button" data-light-favorite hidden aria-pressed="false">Save</button>
          </header>
          <figure>
            <div class="lt-image-stack"></div>
            <figcaption>
              <h3 data-light-title dir="auto"></h3>
              <p data-light-meta dir="auto"></p>
            </figcaption>
          </figure>
        </article>
      </dialog>`;
    const find = selector => root.querySelector(selector);
    const heading = find("h2");
    const help = find("[data-light-help]");
    const toolbar = find("[data-light-toolbar]");
    const titles = find("[data-light-titles]");
    const stage = find("[data-light-viewport]");
    const world = find("[data-light-world]");
    const empty = find("[data-light-empty]");
    const select = find("[data-light-group]");
    const scaleDisplay = find("[data-light-scale]");
    const zoomIn = find("[data-light-zoom-in]");
    const zoomOut = find("[data-light-zoom-out]");
    const dialog = find("[data-light-dialog]");
    const close = find("[data-light-close]");
    const favorite = find("[data-light-favorite]");
    const imageStack = find(".lt-image-stack");
    const mobile = window.matchMedia("(max-width: 700px)");
    const touch = window.matchMedia("(pointer: coarse)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const camera = { x: 0, y: 0, scale: 1 };
    const groups = new Map();
    const pointers = new Map();
    const photosByCard = new WeakMap();
    let items;
    let groupKey = "";
    let bounds = { width: 0, height: 0 };
    let drag, pinch, pendingTap, pendingFit, loaded, opener, viewing, openingPose;
    let highlighted, highlightTimer;
    let suppressPointerClick = false;
    let usedKeyboard = false;
    let fitMode = true;

    function hint() {
      help.textContent = touch.matches
        ? "Swipe to explore · Pinch to zoom"
        : "Drag to explore · Ctrl / ⌘ + scroll to zoom";
      if (options.lightboxEnabled !== false) help.textContent += touch.matches ? " · Tap a print" : " · Select a print";
    }

    function applyCamera() {
      const place = (offset, extent, frame) => {
        const centered = (frame - extent) / 2;
        const margin = Math.min(120, frame * .16);
        if (extent <= frame) return clamp(offset, centered - margin, centered + margin);
        return clamp(offset, frame - extent - margin, margin);
      };
      camera.x = place(camera.x, bounds.width * camera.scale, stage.clientWidth);
      camera.y = place(camera.y, bounds.height * camera.scale, stage.clientHeight);
      world.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})`;
      const minimum = fitScale(world);
      scaleDisplay.value = `${Math.round(camera.scale * 100)}%`;
      zoomOut.disabled = camera.scale <= minimum + .005;
      zoomIn.disabled = camera.scale >= 2 - .005;
    }

    // Split the long side at a boundary between collections, using their
    // print counts as weights. The extra weight reserves space for a heading.
    function partition(entries, x, y, width, height, boxes) {
      if (entries.length === 1) {
        boxes.push({ ...entries[0], x, y, width, height });
        return;
      }
      const total = entries.reduce((sum, item) => sum + item.weight, 0);
      let split = 1, before = entries[0].weight;
      while (split < entries.length - 1 && before + entries[split].weight / 2 <= total / 2) {
        before += entries[split++].weight;
      }
      const left = entries.slice(0, split), right = entries.slice(split);
      const across = width > height * 1.18;
      const seam = Math.round(((across ? width : height) - 14) * before / total);
      if (across) {
        partition(left, x, y, seam, height, boxes);
        partition(right, x + seam + 14, y, width - seam - 14, height, boxes);
      } else {
        partition(left, x, y, width, seam, boxes);
        partition(right, x, y + seam + 14, width, height - seam - 14, boxes);
      }
    }

    function pack() {
      const entries = [...groups.values()].map(region => {
        const count = region.lastElementChild.childElementCount;
        return { region, count, weight: count + 1 };
      });
      const density = Math.sqrt((items.length + groups.size) * 23500 / (stage.clientWidth * stage.clientHeight));
      let width = Math.ceil(stage.clientWidth * Math.max(1, density));
      let height = Math.ceil(stage.clientHeight * Math.max(1, density));
      const boxes = [];
      partition(entries, 12, 12, width - 24, height - 24, boxes);
      // Keep every group usable when the weight distribution would leave
      // an unusually thin strip, including on narrow touch screens.
      if (boxes.some(box => box.width < 136 || box.height < 156)) {
        boxes.length = 0;
        width = mobile.matches ? 456 : Math.min(width, 1280);
        height = 12;
        for (const entry of entries) {
          const rows = Math.ceil(entry.count / Math.floor(width / 145));
          const groupHeight = 60 + rows * 138;
          boxes.push({ ...entry, x: 12, y: height, width: width - 24, height: groupHeight });
          height += groupHeight + 14;
        }
      }
      world.style.width = width + "px";
      world.style.height = height + "px";
      for (const box of boxes) {
        const { region, width: w, height: h, count } = box;
        Object.assign(region.style, { left: box.x + "px", top: box.y + "px", width: w + "px", height: h + "px" });
        // Try every feasible column count. Prefer the largest usable print
        // without sacrificing an entire row to a single overhanging card.
        let columns = 1, best = 0;
        for (let n = 1; n <= count; n++) {
          const rows = Math.ceil(count / n);
          const cellWidth = (w - 26 - (n - 1) * 10) / n;
          const cellHeight = (h - 60 - (rows - 1) * 10) / rows;
          const score = Math.min(cellWidth / 1.16, cellHeight);
          if (score > best) { best = score; columns = n; }
        }
        const rows = Math.ceil(count / columns);
        region.style.setProperty("--lt-columns", columns);
        region.style.setProperty("--lt-row", (h - 60 - (rows - 1) * 10) / rows + "px");
      }
      bounds = { width, height };
    }

    function fitScale(target) {
      return Math.min(1, stage.clientWidth / Math.max(1, target.offsetWidth),
        stage.clientHeight / Math.max(1, target.offsetHeight));
    }

    function fit(key = groupKey) {
      if (!items?.length || !stage.clientWidth) return;
      if (!bounds.width) pack();
      const target = groups.get(key) || world;
      camera.scale = fitScale(target);
      camera.x = (stage.clientWidth - target.offsetWidth * camera.scale) / 2 - target.offsetLeft * camera.scale;
      camera.y = (stage.clientHeight - target.offsetHeight * camera.scale) / 2 - target.offsetTop * camera.scale;
      fitMode = true;
      applyCamera();
    }

    function zoom(scale, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
      const next = clamp(scale, fitScale(world), 2);
      if (next === camera.scale) return;
      const ratio = next / camera.scale;
      fitMode = false;
      camera.x = x - (x - camera.x) * ratio;
      camera.y = y - (y - camera.y) * ratio;
      camera.scale = next;
      applyCamera();
    }

    function pan(x, y) {
      fitMode = false;
      camera.x = x;
      camera.y = y;
      applyCamera();
    }

    function centerCard(card) {
      const frame = stage.getBoundingClientRect();
      const current = card.getBoundingClientRect();
      if (current.left >= frame.left && current.right <= frame.right &&
          current.top >= frame.top && current.bottom <= frame.bottom) return;
      pan(camera.x + (frame.left + frame.right - current.left - current.right) / 2,
        camera.y + (frame.top + frame.bottom - current.top - current.bottom) / 2);
    }

    function highlight(card) {
      clearTimeout(highlightTimer);
      highlighted?.classList.remove("lt-return");
      highlighted = card;
      card.classList.add("lt-return");
      highlightTimer = setTimeout(() => card.classList.remove("lt-return"), 1500);
    }

    function focus() {
      root.scrollIntoView({ block: "start", behavior: "instant" });
      heading.focus({ preventScroll: true });
    }

    function locate(id) {
      const card = world.querySelector('[data-light-photo="' + CSS.escape(id) + '"]');
      if (!card || !stage.clientWidth) return;
      focus();
      const key = photosByCard.get(card).category;
      if (groupKey && groupKey !== key && groups.has(key)) {
        groupKey = select.value = key;
        fit();
      }
      centerCard(card);
      card.focus({ preventScroll: true });
      highlight(card);
    }

    function drawPhoto(image, photo) {
      if (options.loadPhoto) options.loadPhoto(image, photo);
      else if (photo.thumbnail || photo.image) image.src = photo.thumbnail || photo.image;
    }

    function observePhotos() {
      loaded?.disconnect();
      loaded = "IntersectionObserver" in window ? new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || observer !== loaded) continue;
          observer.unobserve(entry.target);
          const photo = photosByCard.get(entry.target.closest("[data-light-photo]"));
          if (photo) drawPhoto(entry.target, photo);
        }
      }, { root: stage, rootMargin: "130px" }) : null;
    }

    function makePrint(photo, number) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lt-print";
      button.dataset.lightPhoto = photo.id;
      button.setAttribute("aria-label", photo.title);
      button.title = photo.title;
      photosByCard.set(button, photo);

      const image = document.createElement("img");
      image.draggable = false;
      image.decoding = "async";
      image.alt = "";
      image.addEventListener("load", () => {
        if (!image.naturalHeight) return;
        button.style.setProperty("--lt-ratio", image.naturalWidth / image.naturalHeight);
        button.dataset.imageReady = "";
      });
      const label = document.createElement("span");
      label.textContent = String(number).padStart(2, "0");
      const title = document.createElement("span");
      title.textContent = photo.title;
      title.dir = "auto";
      button.append(image, label, title);
      if (loaded) loaded.observe(image);
      else drawPhoto(image, photo);
      return button;
    }

    function render(photos) {
      if (photos.length === items?.length && photos.every((photo, index) => items[index] === photo)) {
        syncFavorite();
        return;
      }
      const keep = groupKey;
      items = photos.slice();
      const categories = new Map();
      for (const photo of photos) {
        const key = String(photo.category || "photographs");
        if (!categories.has(key)) categories.set(key, { label: photo.categoryLabel || "Photographs", photos: [] });
        categories.get(key).photos.push(photo);
      }

      world.replaceChildren();
      groups.clear();
      observePhotos();
      select.replaceChildren(new Option("All collections", ""));
      find("[data-light-summary]").textContent = categories.size + (categories.size === 1 ? " collection" : " collections")
        + " / " + photos.length + (photos.length === 1 ? " photograph" : " photographs");
      for (const [key, group] of categories) {
        let number = 0;
        const region = document.createElement("section");
        region.className = "lt-collection";
        const label = document.createElement("h3");
        label.textContent = group.label;
        label.dir = "auto";
        const count = document.createElement("small");
        count.textContent = String(group.photos.length).padStart(2, "0");
        label.append(count);
        const prints = document.createElement("div");
        prints.className = "lt-prints";
        for (const photo of group.photos) prints.append(makePrint(photo, ++number));
        region.append(label, prints);
        world.append(region);
        groups.set(key, region);
        select.add(new Option(group.label, key));
      }
      groupKey = groups.has(keep) ? keep : "";
      select.value = groupKey;
      select.closest("label").hidden = categories.size < 2;
      empty.hidden = photos.length > 0;
      toolbar.hidden = stage.hidden = titles.parentElement.hidden = !photos.length;
      if (!photos.length) return;
      fitMode = true;
      bounds = { width: 0, height: 0 };
      window.cancelAnimationFrame(pendingFit);
      pendingFit = window.requestAnimationFrame(() => fit());
    }

    function syncFavorite() {
      if (!viewing) return;
      favorite.hidden = options.favoritesEnabled === false || !options.onToggleFavorite;
      const saved = Boolean(options.getFavorite?.(viewing.id));
      favorite.setAttribute("aria-pressed", String(saved));
      favorite.textContent = saved ? "Saved" : "Save";
    }

    function imageFor(photo) {
      const image = document.createElement("img");
      image.alt = photo.alt || photo.title;
      image.draggable = false;
      image.decoding = "async";
      return image;
    }

    function showPrint(card) {
      const photo = photosByCard.get(card);
      if (!photo || dialog.open) return;
      if (options.lightboxEnabled === false) {
        centerCard(card);
        highlight(card);
        return;
      }
      viewing = photo;
      opener = card;
      openingPose = { ...camera };
      const source = card.querySelector("img");
      const preview = imageFor(photo);
      const ready = source.naturalWidth > 0 && (source.currentSrc || source.getAttribute("src"));
      if (ready) preview.src = ready;
      imageStack.replaceChildren(preview);
      find("[data-light-title]").textContent = photo.title;
      find("[data-light-meta]").textContent = [photo.categoryLabel, photo.year, photo.location]
        .filter(Boolean).join(" · ");
      dialog.showModal();
      close.focus({ preventScroll: true });
      syncFavorite();

      if (ready && options.loadFullPhoto) {
        const full = imageFor(photo);
        full.alt = "";
        full.className = "lt-full";
        full.addEventListener("load", () => {
          if (!full.naturalWidth || viewing !== photo || !dialog.open) return;
          full.alt = preview.alt;
          preview.alt = "";
          full.classList.add("lt-full-ready");
        });
        imageStack.append(full);
        options.loadFullPhoto(full, photo);
      } else if (!ready) {
        if (options.loadFullPhoto) options.loadFullPhoto(preview, photo);
        else drawPhoto(preview, photo);
      }
      if (ready && !reduced.matches && window.wongMotion?.enabled("pageTransition") !== false) {
        const from = source.getBoundingClientRect();
        const to = imageStack.getBoundingClientRect();
        if (from.width > 0 && to.width > 0 && to.height > 0) {
          const scale = Math.max(.12, Math.min(from.width / to.width, from.height / to.height));
          const x = (from.left + from.right - to.left - to.right) / 2;
          const y = (from.top + from.bottom - to.top - to.bottom) / 2;
          imageStack.animate([
            { transform: `translate(${x}px, ${y}px) scale(${scale})` },
            { transform: "none" }
          ], { duration: 260, easing: "cubic-bezier(.2,.75,.2,1)" });
        }
      }
    }

    dialog.addEventListener("close", () => {
      if (openingPose) {
        Object.assign(camera, openingPose);
        applyCamera();
      }
      viewing = null;
      imageStack.replaceChildren();
      if (opener?.isConnected) {
        opener.focus({ preventScroll: true });
        highlight(opener);
      }
      opener = openingPose = null;
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
    favorite.addEventListener("click", () => {
      if (!viewing) return;
      options.onToggleFavorite?.(viewing.id);
      syncFavorite();
    });
    find("[data-light-exit]").addEventListener("click", () => options.onExit?.());
    find("[data-light-fit]").addEventListener("click", () => fit());
    find("[data-light-actual]").addEventListener("click", () => zoom(1));
    titles.addEventListener("click", () => {
      titles.setAttribute("aria-pressed", String(world.classList.toggle("lt-show-titles")));
    });
    select.addEventListener("change", () => {
      groupKey = select.value;
      fit();
    });
    zoomIn.addEventListener("click", () => zoom(camera.scale * 1.25));
    zoomOut.addEventListener("click", () => zoom(camera.scale / 1.25));
    stage.addEventListener("wheel", event => {
      if ((!event.ctrlKey && !event.metaKey) || !event.deltaY) return;
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      zoom(camera.scale * (event.deltaY < 0 ? 1.13 : .885), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    stage.addEventListener("keydown", event => {
      usedKeyboard = true;
      const step = { ArrowUp: [0, 70], ArrowDown: [0, -70], ArrowLeft: [70, 0], ArrowRight: [-70, 0] }[event.key];
      if (step) pan(camera.x + step[0], camera.y + step[1]);
      else if (event.key === "+" || event.key === "=") zoom(camera.scale * 1.25);
      else if (event.key === "-") zoom(camera.scale / 1.25);
      else return;
      event.preventDefault();
    });
    stage.addEventListener("focusin", event => {
      if (dialog.open || openingPose) return;
      const card = event.target.closest("[data-light-photo]");
      if (card && (usedKeyboard || card.matches(":focus-visible"))) centerCard(card);
    });
    function gesture() {
      const [one, two] = pointers.values();
      const rect = stage.getBoundingClientRect();
      return {
        distance: Math.max(1, Math.hypot(one.x - two.x, one.y - two.y)),
        x: (one.x + two.x) / 2 - rect.left,
        y: (one.y + two.y) / 2 - rect.top
      };
    }

    stage.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      clearTimeout(pendingTap);
      usedKeyboard = false;
      if (!pointers.size) suppressPointerClick = false;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 1) {
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, cameraX: camera.x, cameraY: camera.y,
          moved: false, card: event.target.closest("[data-light-photo]") };
      } else if (pointers.size === 2) {
        const start = gesture();
        pinch = { ...start, scale: camera.scale };
        drag = null;
        suppressPointerClick = true;
        for (const id of pointers.keys()) stage.setPointerCapture(id);
      }
    });
    stage.addEventListener("pointermove", event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch && pointers.size === 2) {
        const next = gesture();
        const oldX = camera.x, oldY = camera.y, oldScale = camera.scale;
        const scale = clamp(pinch.scale * next.distance / pinch.distance, fitScale(world), 2);
        camera.scale = scale;
        pan(next.x - (pinch.x - oldX) * scale / oldScale, next.y - (pinch.y - oldY) * scale / oldScale);
        pinch.x = next.x;
        pinch.y = next.y;
      } else if (drag?.id === event.pointerId) {
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 7) return;
        if (!drag.moved) stage.setPointerCapture(event.pointerId);
        drag.moved = true;
        suppressPointerClick = true;
        stage.classList.add("lt-panning");
        pan(drag.cameraX + dx, drag.cameraY + dy);
      }
    });
    function release(event) {
      if (!pointers.delete(event.pointerId)) return;
      if (!pinch && drag?.id === event.pointerId && !drag.moved && drag.card &&
        event.type === "pointerup" && event.pointerType === "touch" &&
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) {
        // Native click comes first. Chrome can omit it after a preceding touch drag.
        const card = drag.card;
        pendingTap = setTimeout(() => {
          if (!root.hidden && card.isConnected) showPrint(card);
        }, 85);
      }
      if (pointers.size < 2) pinch = null;
      if (drag?.id === event.pointerId || !pointers.size) drag = null;
      if (!pointers.size) stage.classList.remove("lt-panning");
    }
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    stage.addEventListener("click", event => {
      clearTimeout(pendingTap);
      if (event.detail && suppressPointerClick) return;
      const card = event.target.closest("[data-light-photo]");
      if (card) showPrint(card);
    });
    new ResizeObserver(() => {
      if (!stage.clientWidth || !stage.clientHeight || !items?.length) return;
      pack();
      if (fitMode) fit();
      else applyCamera();
    }).observe(stage);
    touch.addEventListener("change", hint);
    hint();

    return { render, fit, focus, locate };
  };
})();
