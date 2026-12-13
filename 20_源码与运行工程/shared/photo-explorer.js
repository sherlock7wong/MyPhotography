(() => {
  const modes = ['Browse by color', 'Diptychs', 'Look closer'];
  const tones = [
    ['Brick red', '#b55b43', 345, 18], ['Sand gold', '#c9a058', 18, 64],
    ['Leaf green', '#7f9162', 64, 165], ['Sky blue', '#6088a4', 165, 252],
    ['Violet', '#93769c', 252, 345], ['Neutral', '#a5a49e']
  ];
  const make = (tag, text = '', cls = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function button(label, action, cls) {
    const node = make('button', label, cls);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  // Keep only the six coverage ratios. A replacement thumbnail gets a new key.
  const palette = new Map();
  async function sample(photo, signal) {
    const source = window.cmsStore.thumbnailFor(photo);
    if (!source || signal.aborted) return null;
    if (palette.has(source)) return palette.get(source);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.fetchPriority = 'low';
    const loaded = await new Promise(resolve => {
      function end(ok) {
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        img.onload = img.onerror = null;
        if (!ok) img.removeAttribute('src');
        resolve(ok);
      }
      const cancel = () => end(false);
      const timer = setTimeout(cancel, 8500);
      signal.addEventListener('abort', cancel, { once: true });
      img.onload = () => end(true);
      img.onerror = cancel;
      img.src = source;
    });
    if (!loaded || signal.aborted) return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 32;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 32, 32);
      const pixels = ctx.getImageData(0, 0, 32, 32).data;
      const ratios = tones.map(() => 0);
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) continue;
        const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
        const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
        if (max < 38 || d / max < .19) { ratios[5]++; continue; }
        const h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        const hue = (h * 60 + 360) % 360;
        const bin = tones.findIndex(([, , start, end]) => start > end ? hue >= start || hue < end : hue >= start && hue < end);
        ratios[bin]++;
      }
      const scores = ratios.map(n => n / 1024);
      palette.set(source, scores);
      return scores;
    } catch { return null; }
  }

  window.mountPhotoExplorer = photos => {
    if (document.querySelector('.photo-explorer')) return;
    const store = window.cmsStore;
    const section = make('div', '', 'photo-explorer');
    section.setAttribute('role', 'group');
    section.setAttribute('aria-label', 'Explore photographs');
    const slot = document.querySelector('[data-explorer-tools]');
    if (slot) slot.append(section);
    else document.querySelector('#photography-results').closest('section').before(section);
    const dialog = make('dialog', '', 'photo-explorer-dialog');
    dialog.setAttribute('aria-label', 'Explore photographs');
    dialog.innerHTML = '<header><h2>Explore photographs</h2><button type="button" data-close>Close ×</button></header><nav aria-label="Viewing mode"></nav><div class="explorer-controls"></div><p class="explorer-status" role="status"></p><div class="explorer-stage"></div>';
    document.body.append(dialog);
    const controls = dialog.querySelector('.explorer-controls');
    const stage = dialog.querySelector('.explorer-stage');
    const status = dialog.querySelector('.explorer-status');
    const title = index => photos[index].title || 'Photograph ' + (index + 1);
    const caption = index => make('figcaption', [title(index), photos[index].location, photos[index].year].filter(Boolean).join(' · '));
    let controller, resizeObserver, trigger, mode = 0, tone = 1, detail = 0;
    let pair = [0, Math.min(1, photos.length - 1)];
    function clear() {
      controller?.abort();
      resizeObserver?.disconnect();
      stage.querySelectorAll('img').forEach(img => store.loadPhoto(img, ''));
      stage.replaceChildren();
      controls.replaceChildren();
      status.textContent = '';
    }
    function select(label, selected, change) {
      const field = make('label', label), select = make('select');
      photos.forEach((_, i) => select.add(new Option(title(i), i)));
      select.value = selected;
      select.onchange = () => change(Number(select.value));
      field.append(select);
      return field;
    }
    function viewer(isPair) {
      const choices = make('div', '', 'explorer-choices');
      const bar = make('div', '', 'explorer-zoom');
      const slider = make('input');
      slider.type = 'range'; slider.min = 1; slider.max = 4; slider.step = .1; slider.value = 1;
      slider.setAttribute('aria-label', 'Magnification');
      const output = make('output');
      const label = make('label', isPair ? 'Sync zoom' : 'Zoom');
      label.append(slider, output);
      bar.append(label, button('Reset', () => zoom(1)));
      controls.append(choices, bar);
      stage.className = 'explorer-stage' + (isPair ? ' explorer-pair' : '');
      let x = .5, y = .5, scale = 1;
      const frames = [];
      // Share the focal point in image coordinates, even for mixed orientations.
      function geometry(frame) {
        const img = frame.firstChild, w = frame.clientWidth, h = frame.clientHeight;
        const fit = Math.min(w / (img.naturalWidth || 1), h / (img.naturalHeight || 1));
        const width = Math.max(1, fit * img.naturalWidth), height = Math.max(1, fit * img.naturalHeight);
        const dx = Math.max(0, (width * scale - w) / 2), dy = Math.max(0, (height * scale - h) / 2);
        return { width, height, tx: clamp((.5 - x) * width * scale, -dx, dx), ty: clamp((.5 - y) * height * scale, -dy, dy) };
      }
      function paint() {
        output.value = scale.toFixed(1) + '×';
        slider.value = scale;
        frames.forEach(frame => {
          const { tx, ty } = geometry(frame);
          frame.classList.toggle('is-zoomed', scale > 1);
          frame.firstChild.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + scale + ')';
        });
      }
      function zoom(n) {
        scale = clamp(n, 1, 4);
        if (scale === 1) x = y = .5;
        paint();
      }
      slider.oninput = () => zoom(Number(slider.value));
      resizeObserver = new ResizeObserver(paint);
      const indexes = isPair ? pair : [detail];
      indexes.forEach((index, pos) => {
        const figure = make('figure'), frame = make('div', '', 'explorer-loupe');
        const img = make('img'); img.draggable = false;
        frame.tabIndex = 0;
        frame.setAttribute('role', 'button');
        frame.append(img);
        figure.append(frame, caption(index));
        stage.append(figure);
        frames.push(frame);
        resizeObserver.observe(frame);
        img.addEventListener('load', paint);
        function show(i) {
          img.alt = photos[i].alt || title(i);
          frame.setAttribute('aria-label', 'Zoom ' + title(i));
          figure.lastChild.replaceWith(caption(i));
          store.loadPhoto(img, photos[i].image, { lazy: false, responsive: false, fallback: photos[i].thumbnail });
        }
        show(index);
        choices.append(select(isPair ? (pos ? 'Second photograph' : 'First photograph') : 'Photograph', index, i => {
          if (isPair) pair[pos] = i; else detail = i;
          show(i);
          zoom(1);
        }));
        let drag;
        frame.onpointerdown = e => {
          if (!e.isPrimary || e.button !== 0) return;
          drag = { startX: e.clientX, startY: e.clientY, ...geometry(frame) };
          frame.setPointerCapture(e.pointerId);
        };
        frame.onpointermove = e => {
          if (!drag || !e.isPrimary) return;
          const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
          if (Math.hypot(dx, dy) > 5) drag.moved = true;
          if (scale === 1 || !drag.moved) return;
          x = clamp(.5 - (drag.tx + dx) / (drag.width * scale), 0, 1);
          y = clamp(.5 - (drag.ty + dy) / (drag.height * scale), 0, 1);
          paint();
        };
        frame.onpointercancel = frame.onlostpointercapture = () => { drag = null; };
        frame.onpointerup = e => {
          if (!e.isPrimary || !drag) return;
          if (!drag.moved) {
            const box = frame.getBoundingClientRect();
            x = clamp(.5 + (e.clientX - box.left - box.width / 2) / drag.width, 0, 1);
            y = clamp(.5 + (e.clientY - box.top - box.height / 2) / drag.height, 0, 1);
            zoom(scale === 1 ? 2.5 : 1);
          }
          drag = null;
        };
        frame.onkeydown = e => {
          if (['Enter', ' '].includes(e.key)) zoom(scale === 1 ? 2.5 : 1);
          else if (['+', '='].includes(e.key)) zoom(scale + .5);
          else if (e.key === '-') zoom(scale - .5);
          else if (e.key === 'Escape' && scale > 1) zoom(1);
          else if (scale > 1 && ['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)) {
            x = clamp(x + (e.key === 'ArrowRight' ? .07 : e.key === 'ArrowLeft' ? -.07 : 0), 0, 1);
            y = clamp(y + (e.key === 'ArrowDown' ? .07 : e.key === 'ArrowUp' ? -.07 : 0), 0, 1);
            paint();
          } else return;
          e.preventDefault(); e.stopPropagation();
        };
      });
      if (isPair) choices.append(button('Swap', () => {
        pair.reverse();
        choices.querySelectorAll('select').forEach((s, i) => { s.value = pair[i]; s.onchange(); });
      }));
      paint();
      status.textContent = (isPair ? 'Both frames move together. ' : '') + 'Tap to zoom, then drag or use arrow keys.';
    }
    function colors(signal) {
      controls.classList.add('is-palette');
      stage.className = 'explorer-stage explorer-colors';
      const results = new Map(), matches = new Map();
      let failed = 0, cursor = 0, completed = 0;
      function display(i, scores) {
        if (!scores || scores[tone] < (tone === 5 ? .55 : .08)) return;
        const figure = make('figure'), img = make('img');
        const open = button('', () => { detail = i; render(2); });
        open.setAttribute('aria-label', 'Look closer at ' + title(i));
        img.alt = photos[i].alt || title(i);
        open.append(img); figure.append(open, caption(i));
        matches.set(i, figure);
        stage.append(figure);
        store.loadPhoto(img, store.thumbnailFor(photos[i]), { lazy: true });
      }
      function progress() {
        const done = completed === photos.length;
        status.textContent = matches.size + ' in ' + tones[tone][0].toLowerCase() + ' · ' +
          (done ? (failed ? failed + ' unavailable. Select a color to retry.' : 'All ' + completed + ' reviewed.') : 'Reading ' + completed + ' / ' + photos.length);
        if (done && !stage.contains(document.activeElement) && !dialog.scrollTop) {
          [...matches].sort(([a], [b]) => results.get(b)[tone] - results.get(a)[tone]).forEach(([, el]) => stage.append(el));
        }
      }
      function choose(index) {
        if (completed === photos.length && failed) { tone = index; render(0); return; }
        tone = index;
        controls.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === tone)));
        stage.querySelectorAll('img').forEach(img => store.loadPhoto(img, ''));
        stage.replaceChildren(); matches.clear();
        results.forEach((scores, i) => display(i, scores));
        progress();
      }
      tones.forEach(([name, color], index) => {
        const swatch = button(name, () => choose(index));
        swatch.style.setProperty('--tone', color);
        controls.append(swatch);
      });
      choose(tone);
      async function scan() {
        while (!signal.aborted && cursor < photos.length) {
          const i = cursor++, scores = await sample(photos[i], signal);
          if (signal.aborted) return;
          if (scores) { results.set(i, scores); display(i, scores); } else failed++;
          completed++;
          progress();
        }
      }
      for (let i = 0; i < Math.min(3, photos.length); i++) scan();
    }
    function render(next) {
      clear();
      mode = next;
      controller = new AbortController();
      dialog.scrollTop = 0;
      controls.classList.remove('is-palette');
      dialog.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.mode) === mode)));
      if (!mode) colors(controller.signal); else viewer(mode === 1);
    }
    function launch(e, next) {
      trigger = e.currentTarget;
      dialog.showModal();
      render(next);
    }
    modes.forEach((name, i) => {
      const tab = button(name, () => render(i));
      tab.dataset.mode = i;
      dialog.querySelector('nav').append(tab);
      section.append(button(name, e => launch(e, i), 'explorer-direct'));
    });
    const compact = button('Explore', e => launch(e, mode), 'explorer-compact');
    compact.setAttribute('aria-label', 'Explore photographs');
    section.append(compact);
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      clear();
      trigger?.focus({ preventScroll: true });
    });
    function sync(list) {
      if (list.length !== photos.length || list.some((photo, i) => photo.id !== photos[i].id)) {
        if (dialog.open) dialog.close();
        photos = list;
        detail = 0;
        pair = [0, Math.min(1, photos.length - 1)];
        mode = 0;
      }
      section.hidden = !photos.length;
      section.children[1].hidden = photos.length < 2;
      dialog.querySelector('[data-mode="1"]').hidden = photos.length < 2;
    }
    sync(photos);
    return sync;
  };
})();

