"use strict";

// Run with the existing bundled playwright dependency; no @playwright/test is used.
// All state, images and failure responses below are generated test fixtures.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const zlib = require("node:zlib");
const { chromium } = require("playwright");
const original = require("../site-content.js");
const sourceDir = path.resolve(__dirname, "../..");
const root = path.resolve(sourceDir, "..");
const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date()).replace(/\D/g, "") + "_" + (Date.now() % 1000);
const evidence = path.join(root, "40_测试与验收证据/照片加载第一阶段_phase-one-photo-loading_" + date, "运行_run_" + stamp);
const ids = Array.from({ length: 24 }, (_, index) => "10000000-0000-4000-8000-" + String(index).padStart(12, "0"));
const display = index => "/media/" + ids[index] + ".png";
const thumbnail = index => "/media/" + ids[index] + ".thumb";
const routes = ["/Home/index.html", "/about/index.html", "/photography/index.html"];
const projectId = "generated-photo-loading-project";
const inputFiles = ["shared/cms-data.js", "shared/effects.css", "shared/effects.js", "Home/index.html", "Home/script.js", "about/index.html", "about/script.js", "photography/index.html", "photography/script.js", "Project/index.html", "Project/script.js", "Project/detail.html", "Project/detail.js"];
const fingerprintInputs = () => inputFiles.map(file => ({ file, mtime: fs.statSync(path.join(sourceDir, file)).mtime.toISOString(), sha256: crypto.createHash("sha256").update(fs.readFileSync(path.join(sourceDir, file))).digest("hex") }));

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function png(width, height, index) {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const offset = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const stripe = (Math.floor(x / Math.max(1, width / 8)) + Math.floor(y / Math.max(1, height / 5))) % 2;
      rows[offset + 1 + x * 3] = 65 + (index * 17 + Math.floor(x / width * 85) + stripe * 25) % 150;
      rows[offset + 2 + x * 3] = 60 + (index * 11 + Math.floor(y / height * 80)) % 135;
      rows[offset + 3 + x * 3] = 55 + (index * 23 + stripe * 40) % 140;
    }
  }
  const chunk = (type, data) => {
    const label = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4);
    size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([label, data])));
    return Buffer.concat([size, label, data, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

function fixture() {
  const seed = structuredClone(original);
  seed.profile = { ...seed.profile, displayName: "生成照片验收", avatar: display(0), email: "photo-test@example.test", biography: "生成数据用于本地照片加载验收。\n不代表真实Cloudflare、运营商或摄影作品。", shortIntro: "隔离浏览器测试", tags: ["Generated", "Local test"] };
  seed.categories = ["portrait", "landscape", "personal", "city-humanity"].map((id, index) => ({
    ...structuredClone(original.categories[index % original.categories.length]), id, name: ["Portrait", "Landscape", "Personal", "City Humanity"][index],
    coverImage: display(16 + index), heroImage: display(16 + index), coverAlt: "Generated category " + id,
    status: "Published", visibility: "Public", sortOrder: index + 1
  }));
  seed.gallery = ids.map((id, index) => {
    const category = seed.categories[index < 12 ? 0 : 1];
    return {
      ...structuredClone(original.gallery[index % original.gallery.length]), id, title: "Generated frame " + String(index).padStart(2, "0"),
      image: display(index), altText: "Generated photo " + index, categoryId: category.id, category: category.name,
      year: 2026, date: "Oct 30, 2026", description: "Generated fixture; no real account or production data.",
      displayScopes: ["overview", category.id], featured: index < 8, status: "Published", layout: index === 0 ? "wide" : "normal", sortOrder: index + 1,
      ...(index === 3 ? { thumbnailUrl: "/media/" + id + ".thumb.png" } : {})
    };
  });
  seed.projects = [{ ...structuredClone(original.projects[0]), id: projectId, title: "Generated Photo Loading Project", description: "Generated project for isolated loading acceptance.",
    coverImage: display(20), coverAlt: "Generated project cover", photoIds: ids, categoryIds: ["portrait", "landscape"], status: "Published", isVisible: true, sortOrder: 1 }];
  seed.messages = [];
  seed.settings.integrations = { ...(seed.settings.integrations || {}), refreshSeconds: 0 };
  seed.settings.effects = { ...(seed.settings.effects || {}), lightbox: true };
  seed.settings.globalInfo = { ...seed.settings.globalInfo, brandName: "Generated Photo Test", defaultLocation: "Local fixture" };
  seed.settings.photographyView = { ...seed.settings.photographyView, defaultSort: "latest", defaultView: "grid", defaultPhotoIds: { overview: ids[4], portrait: ids[4], landscape: ids[14] } };
  seed.settings.homeHero = { ...seed.settings.homeHero, heroHeadline: "Generated Photo Test" };
  seed.settings.homeSelection = seed.gallery.slice(0, 8).map(photo => ({ photoId: photo.id }));
  seed.settings.homeComparison = { ...(seed.settings.homeComparison || {}), entries: seed.gallery.slice(0, 8).map((photo, index) => ({ photoId: photo.id, beforeImage: display((index + 1) % 8), beforeAlt: "Generated before photograph", workTitle: photo.title })) };
  seed.settings.pageContent = {};
  seed.componentVisibility = {};
  return seed;
}

async function run() {
  fs.mkdirSync(evidence, { recursive: true });
  const checks = [], failures = [], pageErrors = [], requestLog = [], layouts = [], blockedExternal = [], observations = [];
  const inputReadAt = new Date().toISOString(), inputsBefore = fingerprintInputs();
  const seed = fixture(), images = new Map(), webImages = new Map(), sockets = new Set(), recoveredCases = new Set();
  const heldMedia = new Map(), mediaConcurrency = new Map();
  const holdMedia = (testCase, pathname, response) => new Promise(resolve => {
    const key = testCase + ":" + pathname;
    const release = () => {
      heldMedia.get(key)?.delete(release);
      if (!heldMedia.get(key)?.size) heldMedia.delete(key);
      response.off("close", release); resolve();
    };
    if (!heldMedia.has(key)) heldMedia.set(key, new Set());
    heldMedia.get(key).add(release); response.once("close", release);
  });
  const releaseMedia = (testCase, pathname) => { for (const release of [...(heldMedia.get(testCase + ":" + pathname) || [])]) release(); };
  let base, browser, currentPage;
  const pngFor = (index, small) => {
    const key = index + ":" + small;
    const portrait = index === 21;
    if (!images.has(key)) images.set(key, index === 22 ? png(small ? 317 : 556, small ? 400 : 702, index) : png(small ? (portrait ? 267 : 400) : 1200, small ? (portrait ? 400 : 267) : (portrait ? 1800 : 800), index));
    return images.get(key);
  };
  const server = http.createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://fixture.invalid").pathname;
    const testCase = String(request.headers["x-photo-test-case"] || "unspecified");
    const behavior = request.headers["x-photo-test-behavior"] || "normal";
    const row = { testCase, method: request.method, path: pathname, at: Date.now(), status: null };
    requestLog.push(row);
    if (pathname.startsWith("/media/")) {
      const count = mediaConcurrency.get(testCase) || { active: 0, peak: 0 };
      count.active++; count.peak = Math.max(count.peak, count.active); mediaConcurrency.set(testCase, count);
      const finished = () => { if (row.endedAt) return; row.endedAt = Date.now(); count.active--; };
      response.once("finish", finished); response.once("close", finished);
    }
    const send = (status, type, body) => { if (response.destroyed || response.writableEnded) return; row.status = status; response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }); response.end(body); };
    try {
      if (pathname === "/api/public-state.js") {
        const attempt = requestLog.filter(item => item.testCase === testCase && item.path === pathname).length;
        if (behavior === "state-recover-503" && attempt === 1) return send(503, "text/plain", "Expected temporary state failure");
        if (behavior === "state-manual" && !recoveredCases.has(testCase)) return send(503, "text/plain", "Expected recoverable state failure");
        const wait = Number(request.headers["x-photo-test-state-delay"]) || 0;
        if (wait) await new Promise(resolve => setTimeout(resolve, wait));
        if (behavior === "state-recover-timeout" && attempt === 1) {
          await new Promise(resolve => setTimeout(resolve, 1800));
          const stale = structuredClone(seed); stale.profile.displayName = "Late state must not win";
          return send(200, "text/javascript; charset=utf-8", "window.__CMS_PUBLIC_VERSION__=0;window.__CMS_PUBLIC_STATE__=" + JSON.stringify(stale) + ";");
        }
        return send(200, "text/javascript; charset=utf-8", "window.__CMS_WEB_VARIANTS__=" + String(behavior.startsWith("variants")) + ";window.__CMS_PUBLIC_STATE__=" + JSON.stringify(seed) + ";window.__CMS_PUBLIC_VERSION__=1;");
      }
      if (pathname === "/api/public-version") return send(200, "application/json", '{"version":1}');
      if (pathname === "/api/analytics/pageview") return send(202, "application/json", '{"recorded":true}');
      const web = /^\/media\/([a-f0-9-]{36})\.web-(800|1600)\.webp$/i.exec(pathname);
      if (web) {
        const index = ids.indexOf(web[1]);
        if (index < 0) return send(404, "text/plain", "Unknown generated image");
        const attempt = requestLog.filter(item => item.testCase === testCase && item.path === pathname).length;
        if (behavior === "variants-recover-timeout" && index === 8 && web[2] === "1600" && attempt === 1) { row.delayed = true; await new Promise(resolve => setTimeout(resolve, 1800)); }
        if (behavior === "variants-late-timeout" && index === 21 && web[2] === "1600") { row.delayed = true; await new Promise(resolve => setTimeout(resolve, 550)); }
        if (behavior === "variants-mixed-timeout" && index === 8) { if (web[2] === "1600") { row.hung = true; return; } return send(503, "text/plain", "Expected error after timeout"); }
        if (behavior === "variants-recover-503" && index === 9 && attempt === 1) return send(503, "text/plain", "Expected temporary variant failure");
        if (behavior === "variants-cancel" && index === 14) { row.hung = true; return; }
        if (behavior === "variants-showcase-timeout" && [0, 20].includes(index) && attempt === 1) { row.delayed = true; await new Promise(resolve => setTimeout(resolve, 1800)); }
        if (behavior === "variants-showcase-manual" && [0, 20].includes(index) && !recoveredCases.has(testCase)) return send(503, "text/plain", "Expected cover recovery");
        if (behavior === "variants-manual" && index === 10 && !recoveredCases.has(testCase)) return send(503, "text/plain", "Expected manual recovery");
        if (behavior === "variants-permanent" && index === 11) { row.expectedError = true; return send(404, "text/plain", "Expected permanent variant failure"); }
        if (behavior === "variants-progressive-hold" && index === 12) {
          if (!recoveredCases.has(testCase)) { row.held = true; await holdMedia(testCase, pathname, response); }
          return send(503, "text/plain", "Expected upgrade failure after a successful preview");
        }
        if (behavior === "variants-progressive-switch" && index === 13) { row.held = true; await holdMedia(testCase, pathname, response); }
        if (behavior === "variants-soft-complete" && index === 18) { row.delayed = true; await new Promise(resolve => setTimeout(resolve, 550)); }
        if (behavior === "variants-hard-stall" && index === 19) { row.hung = true; return; }
        if (behavior === "variants-error") return send(503, "text/plain", "Expected generated variant failure");
        return send(200, "image/webp", webImages.get(web[2] + ":" + (index === 22 ? "native" : index === 21)));
      }
      const media = /^\/media\/([a-f0-9-]{36})(\.thumb(?:\.png)?)?\.?(png)?$/i.exec(pathname);
      if (media) {
        const index = ids.indexOf(media[1]), small = Boolean(media[2]);
        if (index < 0) return send(404, "text/plain", "Unknown generated image");
        if (behavior === "variants-showcase-manual" && [0, 20].includes(index) && !recoveredCases.has(testCase)) return send(503, "text/plain", "Expected cover recovery");
        if (behavior === "variants-manual" && index === 10 && !recoveredCases.has(testCase)) return send(503, "text/plain", "Expected manual recovery");
        if (behavior === "variants-permanent" && index === 11) { row.expectedError = true; return send(404, "text/plain", "Expected permanent display failure"); }
        if (behavior === "variants-queue-slots" && small && index >= 12 && index <= 20) { row.delayed = true; await new Promise(resolve => setTimeout(resolve, 650)); }
        if (behavior === "variants-queue-priority" && small && [12, 13, 14].includes(index)) { row.held = true; await holdMedia(testCase, pathname, response); }
        if (behavior === "variants-dom-removal" && [12, 13, 14].includes(index)) { row.hung = true; return; }
        if (behavior === "variants-hard-stall" && index === 19) { row.hung = true; return; }
        if (behavior === "hang" && index === 0) { row.hung = true; return; }
        if (behavior === "errors" && ((index === 1 && small) || index === 2)) return send(404, "text/plain", "Expected generated-image failure");
        return send(200, "image/png", pngFor(index, small));
      }
      if (pathname.startsWith("/api/")) return send(404, "application/json", '{"error":"No non-fixture API is available"}');
      const filename = path.resolve(sourceDir, "." + decodeURIComponent(pathname));
      const relative = path.relative(sourceDir, filename);
      if (relative.startsWith("..") || path.isAbsolute(relative)) return send(403, "text/plain", "Outside fixture source");
      const actual = fs.statSync(filename).isDirectory() ? path.join(filename, "index.html") : filename;
      const extension = path.extname(actual).toLowerCase();
      const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
      let body = fs.readFileSync(actual);
      if (extension === ".html") body = Buffer.from(body.toString("utf8").replace(/<meta\b[^>]*name=["']cms-mode["'][^>]*>/gi, "").replace(/<head([^>]*)>/i, '<head$1><meta name="cms-mode" content="cloud">'));
      return send(200, types[extension] || "application/octet-stream", body);
    } catch (error) { return send(error.code === "ENOENT" ? 404 : 500, "text/plain", error.code || "Fixture error"); }
  });
  server.on("connection", socket => { sockets.add(socket); socket.on("close", () => sockets.delete(socket)); });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  assert.notEqual(port, 5173);
  base = "http://127.0.0.1:" + port;

  async function context(name, options = {}) {
    const { behavior = "normal", stateDelay = 0, fastNetworkTimers = false, ...browserOptions } = options;
    const value = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", ...browserOptions,
      extraHTTPHeaders: { "x-photo-test-case": name, "x-photo-test-behavior": behavior, "x-photo-test-state-delay": String(stateDelay) } });
    if (fastNetworkTimers) await value.addInitScript(() => {
      const originalTimeout = window.setTimeout;
      window.setTimeout = function(callback, duration, ...args) { return originalTimeout.call(this, callback, duration === 15000 ? 300 : duration === 30000 ? 900 : duration, ...args); };
    });
    await value.route("**/*", route => {
      const url = route.request().url();
      if (url.startsWith(base + "/") || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      blockedExternal.push({ testCase: name, url });
      return route.abort("blockedbyclient");
    });
    value.on("page", page => {
      page.setDefaultTimeout(10000);
      page.on("pageerror", error => pageErrors.push({ testCase: name, url: page.url(), message: error.message }));
    });
    return value;
  }
  async function check(name, action) {
    if (process.env.PHOTO_PHASE_ONE_TEST_MATCH && !new RegExp(process.env.PHOTO_PHASE_ONE_TEST_MATCH).test(name)) return;
    try { await action(); checks.push({ name, passed: true }); console.log("PASS " + name); }
    catch (error) {
      checks.push({ name, passed: false }); failures.push({ name, error: error.stack || String(error) }); console.log("FAIL " + name + ": " + error.message);
      if (currentPage && !currentPage.isClosed()) await currentPage.screenshot({ path: path.join(evidence, "失败现场_failure-" + failures.length + ".png"), timeout: 10000 }).catch(() => {});
    }
  }
  async function open(page, route) {
    currentPage = page;
    await page.goto(base + route, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.cmsStore?.ready);
    assert.equal(await page.evaluate(async () => await window.cmsStore.ready), true);
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-cms-pending") && !document.querySelector("main[data-cms-loading]"));
    await page.locator(".main-nav").waitFor({ state: "visible" });
  }
  const requested = (name, pathname) => requestLog.filter(row => row.testCase === name && row.path === pathname);
  async function waitRequests(name, predicate, count) {
    const started = Date.now();
    while (requestLog.filter(row => row.testCase === name && predicate(row)).length < count && Date.now() - started < 5000) await new Promise(resolve => setTimeout(resolve, 25));
    assert.ok(requestLog.filter(row => row.testCase === name && predicate(row)).length >= count, "Expected isolated fixture requests did not start: " + name);
  }
  async function waitImage(page, selector) {
    await page.waitForFunction(selector => { const image = document.querySelector(selector); return image?.complete && image.naturalWidth > 0 && !image.dataset.cmsPhotoPending && !image.dataset.cmsPhotoUpgrading && !image.dataset.cmsPhotoError; }, selector);
  }
  async function screenshot(page, name) { await page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled", timeout: 10000 }); }
  async function probe(page, id, source, width = 300, height = 200) {
    await page.evaluate(({ id, source, width, height }) => {
      const image = document.createElement("img"); image.id = id;
      image.style.cssText = "position:fixed;left:10px;top:110px;width:" + width + "px;height:" + height + "px;object-fit:cover";
      document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, source);
    }, { id, source, width, height });
  }

  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CMS_TEST_BROWSER_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
    const encoder = await browser.newPage();
    const encoded = await encoder.evaluate(() => [800, 1600].flatMap(size => [false, true, "native"].map(portrait => {
      const width = portrait === "native" ? 556 : portrait ? Math.round(size * 2 / 3) : size, height = portrait === "native" ? 702 : portrait ? size : Math.round(size * 2 / 3);
      const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d"); ctx.fillStyle = "#69725d"; ctx.fillRect(0, 0, width, height); ctx.fillStyle = "#f1ebdb"; ctx.fillRect(0, 0, 20, height);
      return { key: size + ":" + portrait, data: canvas.toDataURL("image/webp", .86).split(",")[1] };
    })));
    for (const item of encoded) webImages.set(item.key, Buffer.from(item.data, "base64")); await encoder.close();
    await check("渐进显示已成功缩略图且升级挂起或失败不留空白", async () => {
      const name = "progressive-visible-preview", ctx = await context(name, { behavior: "variants-progressive-hold" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(({ thumb, full }) => {
          const image = document.createElement("img"); image.id = "progressive-preview";
          image.style.cssText = "position:fixed;left:10px;top:110px;width:600px;height:400px;object-fit:cover";
          document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, thumb, { fallback: full });
        }, { thumb: thumbnail(12), full: display(12) });
        await waitRequests(name, row => row.path.includes(ids[12]) && row.path.includes(".web-"), 1);
        await page.waitForFunction(() => { const image = document.querySelector("#progressive-preview"); return image?.complete && image.naturalWidth === 400 && !image.dataset.cmsPhotoPending && Number(getComputedStyle(image).opacity) > .9; }, undefined, { timeout: 2500 }).catch(async error => {
          observations.push({ case: name, previewAtVisibilityFailure: await page.locator("#progressive-preview").evaluate(image => ({ src: image.currentSrc, width: image.naturalWidth, opacity: getComputedStyle(image).opacity, pending: image.dataset.cmsPhotoPending, upgrading: image.dataset.cmsPhotoUpgrading, error: image.dataset.cmsPhotoError })) });
          await screenshot(page, "渐进可见性失败_progressive-visibility-failure"); throw error;
        });
        const preview = await page.locator("#progressive-preview").evaluate(image => ({ src: new URL(image.currentSrc).pathname, width: image.naturalWidth, opacity: Number(getComputedStyle(image).opacity), pending: image.dataset.cmsPhotoPending, upgrading: image.dataset.cmsPhotoUpgrading, error: image.dataset.cmsPhotoError }));
        assert.equal(preview.src, thumbnail(12)); assert.equal(preview.width, 400); assert.ok(preview.opacity > .9);
        assert.notEqual(preview.pending, "true"); assert.equal(preview.upgrading, "true"); assert.notEqual(preview.error, "true");
        await screenshot(page, "渐进小图先显示_progressive-preview-visible");
        recoveredCases.add(name); releaseMedia(name, "/media/" + ids[12] + ".web-800.webp"); releaseMedia(name, "/media/" + ids[12] + ".web-1600.webp");
        await waitImage(page, "#progressive-preview");
        const kept = await page.locator("#progressive-preview").evaluate(image => ({ src: new URL(image.currentSrc).pathname, width: image.naturalWidth, opacity: Number(getComputedStyle(image).opacity), error: image.dataset.cmsPhotoError }));
        assert.equal(kept.src, thumbnail(12)); assert.equal(kept.width, 400); assert.ok(kept.opacity > .9); assert.notEqual(kept.error, "true");
        assert.equal(await page.locator(".cms-loading-notice[data-state=partial-error]").count(), 0);
        assert.equal(requested(name, display(12)).length, 0, "failed clarity upgrade keeps the successful current preview instead of fetching an even larger PNG");
        observations.push({ case: name, successfulPreviewVisibleWhileUpgradeHeld: true, successfulPreviewRetainedAfterUpgradeFailure: true });
      } finally { recoveredCases.add(name); releaseMedia(name, "/media/" + ids[12] + ".web-800.webp"); releaseMedia(name, "/media/" + ids[12] + ".web-1600.webp"); await ctx.close(); }
    });
    await check("模拟可见图片提交失败时保留已经解码的小图", async () => {
      const name = "progressive-visible-commit-error", ctx = await context(name, { behavior: "variants" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(({ thumb, full }) => {
          const image = document.createElement("img"); image.id = "progressive-commit-error";
          image.style.cssText = "position:fixed;left:10px;top:110px;width:600px;height:400px;object-fit:cover";
          const descriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
          window.__fixtureCommitErrors = 0;
          // The network probe remains real. Only assignment to this visible
          // image is made to emit an error, independent of browser cache reuse.
          Object.defineProperty(image, "src", {
            configurable: true,
            get() { return descriptor.get.call(this); },
            set(value) {
              if (String(value).includes(".web-")) {
                window.__fixtureCommitErrors++;
                queueMicrotask(() => this.dispatchEvent(new Event("error")));
              } else descriptor.set.call(this, value);
            }
          });
          document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, thumb, { fallback: full });
        }, { thumb: thumbnail(18), full: display(18) });
        await page.waitForFunction(() => { const image = document.querySelector("#progressive-commit-error"); return window.__fixtureCommitErrors > 0 && image?.dataset.cmsPhotoDegraded === "true" && image.complete && image.naturalWidth === 400 && !image.dataset.cmsPhotoPending && !image.dataset.cmsPhotoUpgrading && Number(getComputedStyle(image).opacity) > .9; });
        const result = await page.locator("#progressive-commit-error").evaluate(image => ({ src: new URL(image.currentSrc).pathname, opacity: Number(getComputedStyle(image).opacity), error: image.dataset.cmsPhotoError, simulatedVisibleCommitErrors: window.__fixtureCommitErrors }));
        assert.equal(result.src, thumbnail(18)); assert.ok(result.opacity > .9); assert.notEqual(result.error, "true");
        assert.equal(await page.locator(".cms-loading-notice[data-state=partial-error]").count(), 0);
        const upgradeGets = requestLog.filter(row => row.testCase === name && row.path.includes(ids[18]) && row.path.includes(".web-"));
        assert.ok(upgradeGets.length >= 1); assert.ok(upgradeGets.every(row => row.status === 200));
        assert.equal(requested(name, display(18)).length, 0);
        observations.push({ case: name, injection: "visible-image-src-setter-error-only; real HTTP probe returned 200", simulatedVisibleCommitErrors: result.simulatedVisibleCommitErrors, successfulPreviewRetained: true, realUpgradeGets: upgradeGets.length, networkFailureSimulated: false });
        await screenshot(page, "提交失败保留小图_commit-error-keeps-preview");
      } finally { await ctx.close(); }
    });
    await check("图片队列最多三项并发且排队超过加载时限仍能正常开始", async () => {
      const name = "queue-nine-images", ctx = await context(name, { behavior: "variants-queue-slots", fastNetworkTimers: true });
      const indices = Array.from({ length: 9 }, (_, index) => index + 12), targetPaths = indices.map(thumbnail);
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(values => {
          values.forEach((src, index) => {
            const image = document.createElement("img"); image.id = "queue-image-" + index;
            image.style.cssText = "position:fixed;left:" + (10 + (index % 3) * 120) + "px;top:" + (110 + Math.floor(index / 3) * 95) + "px;width:100px;height:67px;object-fit:cover";
            document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src, { responsive: false });
          });
        }, targetPaths);
        await waitRequests(name, row => targetPaths.includes(row.path), 3);
        await page.waitForTimeout(350);
        assert.equal(requestLog.filter(row => row.testCase === name && targetPaths.includes(row.path)).length, 3, "only three HTTP bodies may be active before the first response wave");
        for (let index = 0; index < targetPaths.length; index++) await waitImage(page, "#queue-image-" + index);
        const rows = requestLog.filter(row => row.testCase === name && targetPaths.includes(row.path));
        assert.equal(rows.length, targetPaths.length, "queue waiting must not consume retry attempts or replay requests");
        assert.ok(mediaConcurrency.get(name).peak <= 3, JSON.stringify(mediaConcurrency.get(name)));
        const last = Math.max(...rows.map(row => row.at)), first = Math.min(...rows.map(row => row.at));
        assert.ok(last - first > 900, "the final wave must have waited longer than the scaled 30-second active-load budget");
        assert.equal(await page.locator(".cms-loading-notice[data-state=partial-error]").count(), 0);
        observations.push({ case: name, requested: rows.length, peakConcurrentMedia: mediaConcurrency.get(name).peak, finalWaveQueueWaitMs: last - first, timerScaling: { soft15000: 300, hard30000: 900 }, fixtureResponseDelayMs: 650 });
      } finally { await ctx.close(); }
    });
    await check("慢速提示后原请求继续成功且不提前重发或转大图", async () => {
      const name = "soft-timeout-continues", ctx = await context(name, { behavior: "variants-soft-complete", fastNetworkTimers: true });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html"); await probe(page, "soft-slow-photo", display(18), 900, 600);
        const preferred = "/media/" + ids[18] + ".web-1600.webp";
        await waitRequests(name, row => row.path === preferred, 1); await page.waitForTimeout(350);
        const waiting = await page.locator("#soft-slow-photo").evaluate(image => ({ pending: image.dataset.cmsPhotoPending, retrying: image.dataset.cmsPhotoRetrying, error: image.dataset.cmsPhotoError }));
        assert.equal(waiting.pending, "true"); assert.notEqual(waiting.retrying, "true"); assert.notEqual(waiting.error, "true");
        assert.equal(requested(name, preferred).length, 1);
        await waitImage(page, "#soft-slow-photo");
        assert.equal(new URL(await page.locator("#soft-slow-photo").getAttribute("src"), base).pathname, preferred);
        assert.equal(requestLog.filter(row => row.testCase === name && row.path.includes(ids[18])).length, 1);
        assert.equal(await page.locator(".cms-loading-notice[data-state=partial-error]").count(), 0);
      } finally { await ctx.close(); }
    });
    await check("硬超时最终失败后保持有界恢复且不无限循环", async () => {
      const name = "hard-timeout-bounded", ctx = await context(name, { behavior: "variants-hard-stall", fastNetworkTimers: true });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html"); await probe(page, "hard-stalled-photo", display(19), 900, 600);
        await page.waitForFunction(() => document.querySelector("#hard-stalled-photo")?.dataset.cmsPhotoError === "true");
        const rows = requestLog.filter(row => row.testCase === name && row.path.includes(ids[19]));
        assert.ok(rows.length >= 2 && rows.length <= 5, JSON.stringify(rows));
        for (const pathname of new Set(rows.map(row => row.path))) assert.ok(rows.filter(row => row.path === pathname).length <= 2);
        assert.equal(requested(name, display(19)).length, 0);
        await page.waitForTimeout(1500);
        assert.equal(requestLog.filter(row => row.testCase === name && row.path.includes(ids[19])).length, rows.length);
        assert.equal(await page.locator(".main-nav").isVisible(), true);
        observations.push({ case: name, finalAttempts: rows.length, perUrlLimit: 2, perCycleLimit: 5, timerScaling: { soft15000: 300, hard30000: 900 } });
      } finally { await ctx.close(); }
    });
    await check("当前可见高优先照片先于已排队清晰升级开始", async () => {
      const name = "queue-visible-priority", ctx = await context(name, { behavior: "variants-queue-priority" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(({ preview, full, blockers }) => {
          const create = (id, src, options, width, height) => { const image = document.createElement("img"); image.id = id; image.style.cssText = "position:fixed;left:10px;top:110px;width:" + width + "px;height:" + height + "px;object-fit:cover"; document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src, options); };
          create("priority-preview", preview, { fallback: full }, 600, 400);
          blockers.forEach((src, index) => create("priority-blocker-" + index, src, { responsive: false }, 100, 67));
        }, { preview: thumbnail(15), full: display(15), blockers: [12, 13, 14].map(thumbnail) });
        await waitRequests(name, row => row.held && [12, 13, 14].some(index => row.path === thumbnail(index)), 3);
        const upgradedPath = "/media/" + ids[15] + ".web-800.webp";
        assert.equal(requested(name, upgradedPath).length, 0, "queued initial photos occupy the three slots before background upgrade");
        await page.evaluate(src => { const image = document.createElement("img"); image.id = "priority-visible-new"; image.style.cssText = "position:fixed;left:160px;top:110px;width:100px;height:67px"; document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src, { priority: "high", responsive: false }); }, thumbnail(16));
        releaseMedia(name, thumbnail(12));
        await waitRequests(name, row => row.path === thumbnail(16), 1); await waitRequests(name, row => row.path === upgradedPath, 1);
        const highOrder = requestLog.findIndex(row => row.testCase === name && row.path === thumbnail(16)), upgradeOrder = requestLog.findIndex(row => row.testCase === name && row.path === upgradedPath);
        assert.ok(highOrder < upgradeOrder, "new visible photo must start before clarity upgrade when a slot frees");
        releaseMedia(name, thumbnail(13)); releaseMedia(name, thumbnail(14));
        await waitImage(page, "#priority-visible-new"); await waitImage(page, "#priority-preview");
        assert.equal(new URL(await page.locator("#priority-preview").getAttribute("src"), base).pathname, upgradedPath);
        const committed = await page.locator("#priority-preview").evaluate(image => ({ complete: image.complete, naturalWidth: image.naturalWidth, opacity: Number(getComputedStyle(image).opacity), upgrading: image.dataset.cmsPhotoUpgrading }));
        assert.equal(committed.complete, true); assert.equal(committed.naturalWidth, 800); assert.ok(committed.opacity > .9); assert.notEqual(committed.upgrading, "true");
        const noStoreUpgradeGets = requested(name, upgradedPath).length; assert.ok(noStoreUpgradeGets >= 1);
        observations.push({ case: name, visibleRequestOrder: highOrder, upgradeRequestOrder: upgradeOrder, noStoreUpgradeGets, visibleImageCommitDecoded: true, visibleOpacity: committed.opacity, browserCacheReuseBoundary: "Observed current Chrome only; no assumption that another browser reuses the probe response" });
      } finally { for (const index of [12, 13, 14]) releaseMedia(name, thumbnail(index)); await ctx.close(); }
    });
    await check("小图升级期间切换来源后迟到旧图不能覆盖新照片", async () => {
      const name = "progressive-generation-switch", ctx = await context(name, { behavior: "variants-progressive-switch" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(({ thumb, full }) => { const image = document.createElement("img"); image.id = "progressive-switch"; image.style.cssText = "position:fixed;left:10px;top:110px;width:600px;height:400px;object-fit:cover"; document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, thumb, { fallback: full }); }, { thumb: thumbnail(13), full: display(13) });
        await waitRequests(name, row => row.path.includes(ids[13]) && row.path.includes(".web-"), 1);
        await page.evaluate(src => window.cmsStore.loadPhoto(document.querySelector("#progressive-switch"), src, { responsive: false }), display(14));
        await waitImage(page, "#progressive-switch");
        releaseMedia(name, "/media/" + ids[13] + ".web-800.webp"); releaseMedia(name, "/media/" + ids[13] + ".web-1600.webp");
        await page.waitForTimeout(150);
        const actual = await page.locator("#progressive-switch").evaluate(image => ({ src: new URL(image.currentSrc).pathname, opacity: Number(getComputedStyle(image).opacity), error: image.dataset.cmsPhotoError }));
        assert.equal(actual.src, display(14)); assert.ok(actual.opacity > .9); assert.notEqual(actual.error, "true");
      } finally { releaseMedia(name, "/media/" + ids[13] + ".web-800.webp"); releaseMedia(name, "/media/" + ids[13] + ".web-1600.webp"); await ctx.close(); }
    });
    await check("三个旧慢图移出DOM后新可见图不等待超时即可开始", async () => {
      const name = "queue-dom-removal", ctx = await context(name, { behavior: "variants-dom-removal" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        const slowPaths = [12, 13, 14].map(thumbnail);
        await page.evaluate(values => {
          const container = document.createElement("div"); container.id = "queue-removed-container"; document.querySelector("main").append(container);
          values.forEach((src, index) => { const image = document.createElement("img"); image.style.cssText = "position:fixed;left:" + (10 + index * 120) + "px;top:110px;width:100px;height:67px"; container.append(image); window.cmsStore.loadPhoto(image, src, { responsive: false }); });
        }, slowPaths);
        await waitRequests(name, row => slowPaths.includes(row.path), 3);
        const removedAt = await page.evaluate(src => {
          const at = Date.now(); document.querySelector("#queue-removed-container").remove();
          const image = document.createElement("img"); image.id = "queue-new-after-removal"; image.style.cssText = "position:fixed;left:10px;top:110px;width:100px;height:67px";
          document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src, { responsive: false, priority: "high" }); return at;
        }, thumbnail(17));
        await waitRequests(name, row => row.path === thumbnail(17), 1);
        const newRequest = requested(name, thumbnail(17))[0];
        assert.ok(newRequest.at - removedAt < 1000, "removed jobs must release slots before the 15/30-second load deadlines");
        await waitImage(page, "#queue-new-after-removal"); await page.waitForTimeout(150);
        const oldRows = requestLog.filter(row => row.testCase === name && slowPaths.includes(row.path));
        assert.equal(oldRows.length, 3, "removed images must not re-enter the retry queue");
        assert.ok(oldRows.every(row => row.endedAt), "removed HTTP bodies must be cancelled rather than retaining all slots");
        assert.equal(await page.locator(".cms-loading-notice[data-state=partial-error]").count(), 0);
        observations.push({ case: name, newVisibleRequestAfterRemovalMs: newRequest.at - removedAt, removedRequests: oldRows.length, allRemovedBodiesClosed: true });
      } finally { await ctx.close(); }
    });
    await check("弱网图片超时与503有限重试恢复且不转大图", async () => {
      for (const behavior of ["variants-recover-timeout", "variants-recover-503"]) {
        const name = "weak-" + behavior, ctx = await context(name, { behavior, fastNetworkTimers: true });
        try {
          const page = await ctx.newPage(); await open(page, "/about/index.html");
          const index = behavior.endsWith("timeout") ? 8 : 9;
          await probe(page, "weak-recovery", display(index), index === 8 ? 900 : 300, index === 8 ? 600 : 200);
          await waitImage(page, "#weak-recovery");
          await page.waitForTimeout(index === 8 ? 1900 : 100);
          assert.equal(new URL(await page.locator("#weak-recovery").getAttribute("src"), base).pathname, "/media/" + ids[index] + ".web-800.webp");
          assert.equal(requested(name, display(index)).length, 0, "temporary image failure must not cause a full PNG request");
          assert.ok(requestLog.filter(row => row.testCase === name && row.path.includes(ids[index])).length <= 3);
          if (index === 9) assert.equal(requested(name, "/media/" + ids[index] + ".web-800.webp").length, 2);
          assert.equal(await page.locator(".cms-loading-notice[data-state=partial-error]").count(), 0);
        } finally { await ctx.close(); }
      }
    });
    await check("弱网提示只重试失败单图且保留表单和已加载照片", async () => {
      const name = "weak-manual-image", ctx = await context(name, { behavior: "variants-manual" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await probe(page, "weak-healthy", display(7)); await waitImage(page, "#weak-healthy");
        const healthyRequests = requestLog.filter(row => row.testCase === name && row.path.includes(ids[7])).length;
        await probe(page, "weak-manual", display(10));
        await page.waitForFunction(() => document.querySelector("#weak-manual")?.dataset.cmsPhotoError === "true");
        const before = requestLog.filter(row => row.testCase === name && row.path.includes(ids[10])).length;
        assert.equal(before, 4, "two attempts per URL bound the variant and explicit-error display fallback");
        await page.evaluate(() => { const form = document.createElement("form"), input = document.createElement("input"); input.id = "weak-draft"; input.value = "尚未提交的内容"; form.append(input); document.body.append(form); });
        recoveredCases.add(name);
        await page.locator(".cms-loading-notice[data-state=partial-error] button").first().click();
        await waitImage(page, "#weak-manual");
        assert.equal(await page.locator("#weak-draft").inputValue(), "尚未提交的内容");
        assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation").length), 1);
        assert.equal(requestLog.filter(row => row.testCase === name && row.path.includes(ids[7])).length, healthyRequests);
        assert.equal(requestLog.filter(row => row.testCase === name && row.path.includes(ids[10])).length, before + 1);
      } finally { await ctx.close(); }
    });
    await check("弱网先超时后503仍不转完整PNG", async () => {
      const name = "weak-mixed-timeout", ctx = await context(name, { behavior: "variants-mixed-timeout", fastNetworkTimers: true });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html"); await probe(page, "weak-mixed", display(8), 900, 600);
        await page.waitForFunction(() => document.querySelector("#weak-mixed")?.dataset.cmsPhotoError === "true");
        assert.equal(requested(name, display(8)).length, 0);
        assert.equal(requestLog.filter(row => row.testCase === name && row.path.includes(ids[8])).length, 3);
      } finally { await ctx.close(); }
    });
    await check("弱网超时退避间迟到成功不会升级完整PNG", async () => {
      const name = "weak-late-timeout", ctx = await context(name, { behavior: "variants-late-timeout", fastNetworkTimers: true });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html"); await probe(page, "weak-late", display(21), 1100, 700);
        await waitImage(page, "#weak-late"); await page.waitForTimeout(1000);
        assert.equal(new URL(await page.locator("#weak-late").getAttribute("src"), base).pathname, "/media/" + ids[21] + ".web-1600.webp");
        assert.equal(requested(name, display(21)).length, 0);
        assert.equal(requested(name, "/media/" + ids[21] + ".web-1600.webp").length, 1);
        assert.equal(requested(name, "/media/" + ids[21] + ".web-800.webp").length, 0, "late success cancels the queued smaller retry");
      } finally { await ctx.close(); }
    });
    await check("弱网永久错误与反复online不会形成重试风暴", async () => {
      const name = "weak-permanent", ctx = await context(name, { behavior: "variants-permanent" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html"); await probe(page, "weak-permanent", display(11));
        await page.waitForFunction(() => document.querySelector("#weak-permanent")?.dataset.cmsPhotoError === "true");
        const count = () => requestLog.filter(row => row.testCase === name && row.path.includes(ids[11])).length;
        assert.equal(count(), 4);
        await page.evaluate(() => { for (let index = 0; index < 40; index++) window.dispatchEvent(new Event("online")); });
        await page.waitForFunction(() => { const image = document.querySelector("#weak-permanent"); return image?.dataset.cmsPhotoRetrying === "true" && !image.dataset.cmsPhotoError; });
        await page.waitForFunction(() => document.querySelector("#weak-permanent")?.dataset.cmsPhotoError === "true"); assert.equal(count(), 8);
        await page.evaluate(() => { for (let index = 0; index < 40; index++) window.dispatchEvent(new Event("online")); });
        await page.waitForTimeout(1800); assert.equal(count(), 8);
        assert.equal(await page.locator(".main-nav").isVisible(), true);
      } finally { await ctx.close(); }
    });
    await check("弱网旧decode与取消预载不能覆盖新图或继续发请求", async () => {
      const name = "weak-generations", ctx = await context(name, { behavior: "variants-cancel", fastNetworkTimers: true });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(({ old, next, id }) => {
          const image = document.createElement("img"); image.id = "weak-generation"; image.style.cssText = "position:fixed;left:10px;top:110px;width:300px;height:200px;object-fit:cover";
          const decode = image.decode.bind(image); window.__weakDecodeReleases = [];
          image.decode = () => image.src.includes(id) ? new Promise(resolve => window.__weakDecodeReleases.push(resolve)) : decode();
          document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, old); window.__weakNext = next;
        }, { old: display(12), next: display(13), id: ids[12] });
        await page.waitForFunction(() => window.__weakDecodeReleases.length > 0);
        await page.evaluate(() => window.cmsStore.loadPhoto(document.querySelector("#weak-generation"), window.__weakNext));
        await waitImage(page, "#weak-generation");
        await page.evaluate(() => window.__weakDecodeReleases.forEach(resolve => resolve())); await page.waitForTimeout(100);
        assert.equal(new URL(await page.locator("#weak-generation").getAttribute("src"), base).pathname, "/media/" + ids[13] + ".web-800.webp");
        await page.evaluate(({ preferred, full }) => {
          let current = true; window.__weakCancel = () => { current = false; };
          window.__weakPreload = window.cmsStore.preloadPhoto(preferred, { fallback: full, isCurrent: () => current });
        }, { preferred: "/media/" + ids[14] + ".web-800.webp", full: display(14) });
        await page.waitForTimeout(100); await page.evaluate(() => window.__weakCancel());
        assert.equal((await page.evaluate(() => Promise.race([window.__weakPreload, new Promise((_, reject) => setTimeout(() => reject(new Error("Cancelled preload did not settle within the fixture budget")), 4000))]))).success, false);
        await page.waitForTimeout(1000);
        assert.equal(requestLog.filter(row => row.testCase === name && row.path.includes(ids[14])).length, 1);
        assert.equal(requested(name, display(14)).length, 0);
      } finally { await ctx.close(); }
    });
    await check("弱网公开状态503或超时后有限重试且迟到内容不覆盖", async () => {
      for (const behavior of ["state-recover-503", "state-recover-timeout"]) {
        const name = "weak-" + behavior, ctx = await context(name, { behavior, fastNetworkTimers: true });
        try {
          const page = await ctx.newPage(); currentPage = page; await page.goto(base + "/about/index.html", { waitUntil: "domcontentloaded" });
          assert.equal(await page.locator(".main-nav").isVisible(), true);
          assert.equal(await page.evaluate(() => window.__CMS_PUBLIC_STATE__), undefined);
          assert.equal(await page.locator("main").evaluate(node => getComputedStyle(node).visibility), "hidden");
          await page.waitForFunction(() => !document.documentElement.dataset.cmsPending && !document.querySelector("main[data-cms-loading]"));
          await page.waitForTimeout(1900);
          assert.equal(await page.evaluate(() => window.__CMS_PUBLIC_STATE__.profile.displayName), "生成照片验收");
          assert.equal(await page.evaluate(() => window.__CMS_PUBLIC_VERSION__), 1);
          assert.equal(requested(name, "/api/public-state.js").length, 2);
        } finally { await ctx.close(); }
      }
    });
    await check("弱网公开状态耗尽后保留导航并可手动续接且online有上限", async () => {
      const name = "weak-state-manual", ctx = await context(name, { behavior: "state-manual" });
      try {
        const page = await ctx.newPage(); currentPage = page; await page.goto(base + "/about/index.html", { waitUntil: "domcontentloaded" });
        await page.locator(".cms-loading-notice[data-state=error]").waitFor();
        assert.equal(requested(name, "/api/public-state.js").length, 3);
        assert.equal(await page.locator(".main-nav").isVisible(), true);
        assert.equal(await page.evaluate(() => window.__CMS_PUBLIC_STATE__), undefined);
        await page.evaluate(() => { for (let index = 0; index < 40; index++) window.dispatchEvent(new Event("online")); });
        await page.waitForTimeout(3500); assert.equal(requested(name, "/api/public-state.js").length, 6);
        await page.evaluate(() => { for (let index = 0; index < 40; index++) window.dispatchEvent(new Event("online")); });
        await page.waitForTimeout(1000); assert.equal(requested(name, "/api/public-state.js").length, 6);
        recoveredCases.add(name); await page.locator(".cms-loading-notice[data-state=error] button").first().click();
        await page.waitForFunction(() => !document.documentElement.dataset.cmsPending && !document.querySelector("main[data-cms-loading]"));
        assert.equal(requested(name, "/api/public-state.js").length, 7);
        assert.equal(await page.evaluate(() => performance.getEntriesByType("navigation").length), 1);
      } finally { await ctx.close(); }
    });
    await check("弱网真实项目摄影封面超时不转大图且失败可单独重试", async () => {
      for (const route of ["/Project/index.html", "/photography/index.html"]) for (const behavior of ["variants-showcase-timeout", "variants-showcase-manual"]) {
        const name = "weak-cover-" + route + "-" + behavior, ctx = await context(name, { behavior, fastNetworkTimers: true });
        try {
          const page = await ctx.newPage(); await open(page, route);
          const stageSelector = route.startsWith("/Project") ? "[data-cover-showcase]" : "[data-showcase-next]";
          const stage = page.locator(stageSelector), index = route.startsWith("/Project") ? 20 : 0;
          await page.waitForFunction(selector => { const node = document.querySelector(selector); return node?.closest(".archive-stamp")?.dataset.coverIndex !== undefined && !node.hasAttribute("aria-busy"); }, stageSelector);
          if (behavior.endsWith("manual")) {
            assert.equal(await page.locator("[data-showcase-empty]").isVisible(), true);
            recoveredCases.add(name); await stage.click();
          } else if (await page.locator("[data-showcase-empty]").isVisible()) await stage.click();
          await page.waitForFunction(selector => { const node = document.querySelector(selector); return node && !node.hasAttribute("aria-busy") && node.querySelector("span:not([hidden]) img")?.naturalWidth > 0; }, stageSelector);
          try { await waitImage(page, stageSelector + " img"); }
          catch (error) {
            observations.push({ testCase: name, cover: await stage.evaluate(node => ({ busy: node.getAttribute("aria-busy"), disabled: node.disabled, html: node.innerHTML, images: [...node.querySelectorAll("img")].map(image => ({ src: image.src, complete: image.complete, natural: image.naturalWidth, pending: image.dataset.cmsPhotoPending, error: image.dataset.cmsPhotoError })) })) });
            await screenshot(page, "弱网封面失败_weak-cover-failure"); throw error;
          }
          assert.match(await stage.locator("img").first().getAttribute("src"), /\.web-(800|1600)\.webp$/);
          assert.equal(await page.locator("[data-showcase-empty]").isVisible(), false);
          if (behavior.endsWith("timeout")) assert.equal(requested(name, display(index)).length, 0);
          assert.equal(await stage.locator("span:not([hidden]) img").count(), 4);
        } finally { await ctx.close(); }
      }
    });
    await check("延迟云端状态时首页摄影关于旧图不露且导航可见", async () => {
      for (const route of routes) {
        const ctx = await context("state-delay-" + route, { stateDelay: 1000 });
        try {
          const page = await ctx.newPage(); currentPage = page;
          await page.goto(base + route, { waitUntil: "domcontentloaded" });
          const pending = await page.evaluate(() => ({ pending: document.documentElement.dataset.cmsPending, mainVisibility: getComputedStyle(document.querySelector("main")).visibility,
            visibleMainImages: [...document.querySelectorAll("main img")].filter(image => { const rect = image.getBoundingClientRect(), css = getComputedStyle(image); return rect.width > 0 && rect.height > 0 && css.visibility === "visible" && css.display !== "none" && !image.closest("[hidden]"); }).length }));
          assert.equal(pending.pending, "true", route + " cloud pending marker");
          assert.equal(pending.mainVisibility, "hidden", route + " hides stale main content");
          assert.equal(pending.visibleMainImages, 0, route + " no visible old image");
          assert.equal(await page.locator(".main-nav").isVisible(), true);
          await screenshot(page, "状态未到达_state-pending-" + new URL(route, base).pathname.split("/")[1]);
          await page.waitForFunction(() => !document.documentElement.dataset.cmsPending && !document.querySelector("main[data-cms-loading]"));
        } finally { await ctx.close(); }
      }
    });

    await check("单图持续挂起不拖住主体导航或其他图片", async () => {
      for (const route of routes) {
        const name = "hang-" + route, ctx = await context(name, { behavior: "hang" });
        try {
          const page = await ctx.newPage();
          const started = Date.now(); await open(page, route);
          assert.ok(Date.now() - started < 6000, route + " reveals independently of the 10/15-second image timeout");
          await page.waitForFunction(() => [...document.images].some(image => (image.getAttribute("src") || "").includes("10000000-0000-4000-8000-000000000000")) || document.querySelector("[data-showcase-next][aria-busy=true]"));
          await page.evaluate(src => { const image = document.createElement("img"); image.id = "generated-independent-photo"; image.style.cssText = "position:fixed;left:8px;bottom:8px;width:64px;height:42px;z-index:1"; document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src); }, display(3));
          await waitImage(page, "#generated-independent-photo");
          assert.equal(await page.locator("main").evaluate(node => getComputedStyle(node).visibility), "visible");
          assert.equal(await page.locator("main").getAttribute("inert"), null);
          assert.equal(await page.locator(".main-nav").isVisible(), true);
          assert.ok(requestLog.some(row => row.testCase === name && row.hung), route + " actually requested the hanging generated image");
          await screenshot(page, "单图挂起_independent-loading-" + new URL(route, base).pathname.split("/")[1]);
          await page.locator("#generated-independent-photo").evaluate(node => node.remove());
        } finally { await ctx.close(); }
      }
    });

    await check("缩略图失败只回当前展示图且单图错误不阻塞导航", async () => {
      const name = "thumbnail-fallback", ctx = await context(name, { behavior: "errors" });
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html");
        const railImage = '[data-featured-id="' + ids[1] + '"] img';
        await page.locator(railImage).scrollIntoViewIfNeeded(); await waitImage(page, railImage);
        assert.equal(new URL(await page.locator(railImage).getAttribute("src"), base).pathname, display(1));
        assert.equal(requested(name, thumbnail(1)).some(row => row.status === 404), true);
        assert.equal(requested(name, display(1)).some(row => row.status === 200), true);
        assert.equal(await page.locator(railImage).evaluate(image => image.naturalWidth), 1200);
        const explicitImage = '[data-featured-id="' + ids[3] + '"] img';
        await page.locator(explicitImage).scrollIntoViewIfNeeded(); await waitImage(page, explicitImage);
        assert.equal(new URL(await page.locator(explicitImage).getAttribute("src"), base).pathname, "/media/" + ids[3] + ".thumb.png");
        await page.evaluate(src => { const image = document.createElement("img"); image.id = "generated-error-photo"; image.style.cssText = "position:fixed;left:10px;top:110px;width:80px;height:52px"; document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src); }, display(2));
        await page.waitForFunction(() => document.querySelector("#generated-error-photo")?.dataset.cmsPhotoError === "true");
        assert.equal(await page.locator("main").evaluate(node => getComputedStyle(node).visibility), "visible");
        assert.equal(await page.locator("main").getAttribute("inert"), null);
        await screenshot(page, "单图错误_image-error");
        await page.locator('.main-nav a[href*="about"]').click();
        await page.waitForURL(url => url.pathname === "/about/index.html", { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => !document.documentElement.dataset.cmsPending);
      } finally { await ctx.close(); }
    });

    await check("远处与隐藏图片不请求滚动显示后按需加载", async () => {
      const name = "lazy-visibility", ctx = await context(name);
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html");
        const cards = await page.locator("[data-gallery-grid] img").evaluateAll(images => images.map(image => ({ src: image.getAttribute("src"), top: image.getBoundingClientRect().top, viewport: innerHeight })));
        observations.push({ testCase: name, galleryCards: cards });
        for (const image of cards.filter(image => image.top > image.viewport + 220)) assert.equal(image.src, null, "actual distant gallery card has no src");
        await page.evaluate(({ far, hidden }) => {
          const container = document.createElement("div"); container.id = "generated-lazy-probes"; container.style.marginTop = "2500px";
          const image = document.createElement("img"); image.id = "generated-far-photo"; image.width = 180; image.height = 120; container.append(image);
          const box = document.createElement("div"); box.id = "generated-hidden-box"; box.hidden = true;
          const concealed = document.createElement("img"); concealed.id = "generated-hidden-photo"; concealed.width = 180; concealed.height = 120; box.append(concealed); container.append(box); document.querySelector("main").append(container);
          window.cmsStore.loadPhoto(image, far, { lazy: true }); window.cmsStore.loadPhoto(concealed, hidden, { lazy: true });
        }, { far: display(22), hidden: display(23) });
        await page.waitForTimeout(200);
        assert.equal(requested(name, display(22)).length, 0);
        assert.equal(requested(name, display(23)).length, 0);
        await page.locator("#generated-far-photo").scrollIntoViewIfNeeded(); await waitImage(page, "#generated-far-photo");
        assert.equal(requested(name, display(22)).some(row => row.status === 200), true);
        assert.equal(requested(name, display(23)).length, 0);
        await page.locator("#generated-hidden-box").evaluate(node => { node.hidden = false; });
        await page.locator("#generated-hidden-photo").scrollIntoViewIfNeeded(); await waitImage(page, "#generated-hidden-photo");
        assert.equal(requested(name, display(23)).some(row => row.status === 200), true);
      } finally { await ctx.close(); }
    });

    await check("直达分类不加载隐藏精选切分类才加载清晰封面", async () => {
      const name = "direct-category", ctx = await context(name);
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html?category=landscape");
        await waitImage(page, ".portrait-cover img");
        assert.equal(await page.locator(".photography-page").evaluate(node => node.classList.contains("is-landscape-mode")), true);
        assert.equal(new URL(await page.locator(".portrait-cover img").getAttribute("src"), base).pathname, display(17));
        assert.equal(await page.locator(".portrait-cover img").evaluate(image => image.naturalWidth), 1200);
        assert.equal(requested(name, display(0)).length, 0, "hidden showcase display not requested");
        assert.equal(requested(name, thumbnail(0)).length, 0, "hidden featured rail not requested");
        await open(page, "/photography/index.html");
        await page.locator('[data-filter-shortcut="portrait"]').click();
        await page.waitForFunction(() => document.querySelector(".photography-page").classList.contains("is-portrait-mode"));
        await waitImage(page, ".portrait-cover img");
        assert.equal(new URL(await page.locator(".portrait-cover img").getAttribute("src"), base).pathname, display(16));
      } finally { await ctx.close(); }
    });

    await check("小卡片缩略大尺寸清晰且窗口变宽升级展示图", async () => {
      const name = "responsive-card", ctx = await context(name, { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html");
        await page.locator('[data-view="list"]').click();
        const image = "[data-gallery-grid] .photo-card:first-child img";
        await page.locator(image).scrollIntoViewIfNeeded(); await waitImage(page, image);
        const small = await page.locator(image).evaluate(image => ({ src: image.src, width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height, naturalWidth: image.naturalWidth }));
        assert.ok(Math.max(small.width, small.height) <= 400);
        assert.ok(/\.thumb(?:\.png)?$/.test(new URL(small.src).pathname), JSON.stringify(small));
        assert.equal(small.naturalWidth, 400);
        await page.setViewportSize({ width: 390, height: 1000 });
        await page.locator('[data-view="grid"]').click();
        await page.setViewportSize({ width: 720, height: 1000 });
        // The gallery rebuilds its cards in a resize animation frame.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.locator(image).scrollIntoViewIfNeeded(); await waitImage(page, image);
        const grown = await page.locator(image).evaluate(image => ({ src: image.src, width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height, naturalWidth: image.naturalWidth }));
        if (Math.max(grown.width, grown.height) > 400) { assert.ok(!new URL(grown.src).pathname.includes(".thumb")); assert.equal(grown.naturalWidth, 1200); }
        else {
          await page.evaluate(() => { const grid = document.querySelector("[data-gallery-grid]"); grid.style.gridTemplateColumns = "1fr"; window.dispatchEvent(new Event("resize")); });
          await page.waitForFunction(() => { const image = document.querySelector("[data-gallery-grid] .photo-card:first-child img"); return image?.naturalWidth === 1200 && image.getBoundingClientRect().width > 400 && !image.dataset.cmsPhotoPending; });
        }
      } finally { await ctx.close(); }
    });

    await check("精选详情大图清晰且分页排序键盘交互保留", async () => {
      const name = "photo-interactions", ctx = await context(name);
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html");
        await waitImage(page, ".featured-piece img");
        const first = await page.locator(".featured-piece img").first().evaluate(image => ({ src: image.src, width: image.naturalWidth }));
        assert.equal(new URL(first.src).pathname, display(0)); assert.equal(first.width, 1200);
        assert.equal(requested(name, display(1)).length, 0, "next display is not prefetched");
        await page.locator("[data-showcase-next]").click();
        await page.waitForFunction(() => document.querySelector("[data-featured-showcase]").dataset.coverIndex === "1");
        await waitImage(page, ".featured-piece img");
        assert.equal(new URL(await page.locator(".featured-piece img").first().getAttribute("src"), base).pathname, display(1));
        await page.locator('[data-gallery-page="next"]').click();
        await page.waitForFunction(() => document.querySelector("[data-gallery-pagination]").dataset.currentPage === "2");
        await page.locator("[data-sort]").selectOption("oldest");
        assert.equal(await page.locator("[data-sort]").inputValue(), "oldest");
        await page.locator("[data-gallery-grid] [data-photo-id]").first().click();
        await waitImage(page, "[data-detail-image]");
        const detail = await page.locator("[data-detail-image]").evaluate(image => ({ src: image.src, width: image.naturalWidth }));
        assert.ok(!new URL(detail.src).pathname.includes(".thumb")); assert.equal(detail.width, 1200);
        await page.locator(".fx-open-photo").click(); await page.locator(".photo-lightbox[open]").waitFor();
        await waitImage(page, ".photo-lightbox__image");
        assert.equal(await page.locator(".photo-lightbox__image").evaluate(image => image.naturalWidth), 1200);
        const lightboxSource = await page.locator(".photo-lightbox__image").getAttribute("src");
        await page.locator(".photo-lightbox__next").click();
        await page.waitForFunction(src => document.querySelector(".photo-lightbox__image").getAttribute("src") !== src, lightboxSource);
        await page.keyboard.press("Escape"); await page.locator(".photo-lightbox[open]").waitFor({ state: "detached" });
        const card = page.locator("[data-gallery-grid] [data-photo-id]").first();
        await card.focus(); await page.keyboard.press("ArrowRight");
        assert.equal(await page.locator("[data-gallery-grid] [data-photo-id].is-active").count(), 1);
        await page.locator("[data-detail-close]").click();
        assert.equal(await page.locator("[data-detail-panel]").getAttribute("hidden"), "");
      } finally { await ctx.close(); }
    });

    await check("桌面与390宽首屏截图无横向溢出或页面错误", async () => {
      for (const width of [1440, 390]) {
        const ctx = await context("layouts-" + width, { viewport: { width, height: 1000 }, deviceScaleFactor: width === 390 ? 2 : 1, isMobile: width === 390, hasTouch: width === 390 });
        try {
          const page = await ctx.newPage();
          for (const route of routes) {
            await open(page, route);
            await page.waitForFunction(() => getComputedStyle(document.querySelector("main")).visibility === "visible");
            await page.waitForFunction(() => [...document.querySelectorAll("main img")].filter(image => {
              if (image.closest("[hidden]") || getComputedStyle(image).visibility !== "visible") return false;
              const rect = image.getBoundingClientRect();
              let left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right), top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
              for (let parent = image.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
                const css = getComputedStyle(parent), box = parent.getBoundingClientRect();
                if (css.display === "none") return false;
                if (/(hidden|clip|auto|scroll)/.test(css.overflowX)) { left = Math.max(left, box.left); right = Math.min(right, box.right); }
                if (/(hidden|clip|auto|scroll)/.test(css.overflowY)) { top = Math.max(top, box.top); bottom = Math.min(bottom, box.bottom); }
              }
              return right > left && bottom > top;
            }).every(image => !image.dataset.cmsPhotoPending));
            const layout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, mainVisible: getComputedStyle(document.querySelector("main")).visibility }));
            assert.ok(layout.documentWidth <= layout.width + 1, route + " overflow at " + width + ": " + JSON.stringify(layout));
            assert.equal(layout.mainVisible, "visible", route + " at " + width); layouts.push({ route, ...layout });
            await screenshot(page, "页面布局_layout-" + new URL(route, base).pathname.split("/")[1] + "-" + width);
          }
        } finally { await ctx.close(); }
      }
      assert.deepEqual(pageErrors, []);
    });

    await check("项目列表详情与56px小图通过MutationObserver按需加载", async () => {
      for (const width of [1440, 390]) {
        const name = "project-smoke-" + width, ctx = await context(name, { viewport: { width, height: 1000 }, deviceScaleFactor: width === 390 ? 2 : 1, isMobile: width === 390, hasTouch: width === 390 });
        try {
          const page = await ctx.newPage(); await open(page, "/Project/index.html");
          const cover = "[data-project-list] .project-cover-link img";
          await page.locator(cover).scrollIntoViewIfNeeded(); await waitImage(page, cover);
          assert.equal(new URL(await page.locator(cover).getAttribute("src"), base).pathname, display(20));
          assert.equal(await page.locator(cover).evaluate(image => image.naturalWidth), 1200);
          await screenshot(page, "项目列表_project-list-" + width);
          await page.locator("[data-project-list] .project-cover-link").click();
          await page.waitForURL(url => url.pathname === "/Project/detail.html" && url.searchParams.get("project") === projectId, { waitUntil: "domcontentloaded" });
          await page.locator("[data-project-detail-content]").waitFor({ state: "visible" });
          await waitImage(page, "[data-project-detail-cover]");
          assert.equal(await page.locator("[data-project-detail-cover]").evaluate(image => image.naturalWidth), 1200);
          assert.equal(await page.locator("[data-project-photo]").count(), 6);
          const preview = '[data-project-photo-group="1"] img';
          await page.locator(preview).first().scrollIntoViewIfNeeded();
          await waitImage(page, preview);
          const previews = await page.locator(preview).evaluateAll(images => images.map(image => ({ src: image.src, width: image.naturalWidth })));
          assert.ok(previews.length > 0);
          for (const image of previews) { assert.ok(/\.thumb(?:\.png)?$/.test(new URL(image.src).pathname)); assert.equal(image.width, 400); }
          assert.ok(requested(name, thumbnail(0)).some(row => row.status === 200), "56px preview made a real generated-thumbnail request");
          await page.locator("[data-project-photo]").first().scrollIntoViewIfNeeded();
          await waitImage(page, "[data-project-photo] img");
          assert.equal(await page.locator("[data-project-photo] img").first().evaluate(image => image.naturalWidth), 1200);
          await page.locator("[data-project-photo]").first().click();
          await page.locator("[data-project-lightbox][open]").waitFor();
          await waitImage(page, "[data-project-lightbox-image]");
          assert.equal(await page.locator("[data-project-lightbox-image]").evaluate(image => image.naturalWidth), 1200);
          await page.keyboard.press("Escape");
          await page.locator('[data-project-photo-group="2"]').click();
          await page.waitForFunction(() => document.querySelector("[data-project-photo-pagination]").dataset.currentPage === "2");
          await page.locator("[data-project-photo]").first().scrollIntoViewIfNeeded(); await waitImage(page, "[data-project-photo] img");
          assert.equal(new URL(await page.locator("[data-project-photo] img").first().getAttribute("src"), base).pathname, display(6));
          const layout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth }));
          assert.ok(layout.documentWidth <= layout.width + 1); layouts.push({ route: "/Project/detail.html", ...layout });
          await screenshot(page, "项目详情_project-detail-" + width);
        } finally { await ctx.close(); }
      }
    });

    await check("大图包含未请求卡片且四张前后翻页始终使用展示图", async () => {
      const name = "lightbox-display-collection", ctx = await context(name);
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html");
        await page.evaluate(({ displays, thumbnails }) => {
          const grid = document.querySelector("[data-gallery-grid]");
          grid.replaceChildren();
          displays.forEach((display, index) => {
            const card = document.createElement("button"); card.type = "button"; card.className = "photo-card" + (index === 0 ? " is-active" : ""); card.dataset.photoId = "generated-lightbox-probe-" + index;
            card.style.cssText = "position:" + (index < 2 ? "fixed" : "absolute") + ";left:" + (20 + index * 100) + "px;top:" + (index < 2 ? 120 : 6000) + "px;width:78px;padding:0;z-index:2";
            const frame = document.createElement("span"); frame.className = "photo-card-image";
            const image = document.createElement("img"); image.alt = "Generated lightbox probe " + index; image.width = 78; image.height = 42; image.style.cssText = "width:78px;height:42px;object-fit:cover"; frame.append(image);
            const title = document.createElement("span"); title.className = "photo-card-title"; title.textContent = image.alt;
            card.append(frame, title); grid.append(card); window.cmsStore.loadPhoto(image, thumbnails[index], { lazy: true, fallback: display });
          });
          const source = document.querySelector("[data-detail-image]"); source.alt = "Generated lightbox probe 0"; window.cmsStore.loadPhoto(source, displays[0]);
        }, { displays: [8, 9, 10, 11].map(display), thumbnails: [8, 9, 10, 11].map(thumbnail) });
        await waitImage(page, "[data-detail-image]");
        await waitImage(page, '[data-photo-id="generated-lightbox-probe-0"] img');
        const before = await page.locator("[data-gallery-grid] img").evaluateAll(images => images.map(image => ({ src: image.getAttribute("src"), display: image.dataset.cmsPhotoDisplay, naturalWidth: image.naturalWidth })));
        observations.push({ testCase: name, cardsBeforeOpening: before });
        assert.equal(before.length, 4);
        assert.equal(before[2].src, null, "third generated card has not started its lazy request");
        assert.equal(before[3].src, null, "fourth generated card has not started its lazy request");
        for (let index = 0; index < 4; index++) assert.equal(new URL(before[index].display, base).pathname, display(index + 8));
        await page.locator(".fx-open-photo").click(); await page.locator(".photo-lightbox[open]").waitFor();
        async function assertFrame(index) {
          await waitImage(page, ".photo-lightbox__image");
          const value = await page.locator(".photo-lightbox__image").evaluate(image => ({ src: image.src, naturalWidth: image.naturalWidth }));
          assert.equal(new URL(value.src).pathname, display(index + 8)); assert.equal(value.naturalWidth, 1200);
          assert.equal((await page.locator(".photo-lightbox__count").textContent()).trim(), (index + 1) + " / 4");
        }
        await assertFrame(0);
        for (let index = 1; index <= 4; index++) { await page.locator(".photo-lightbox__next").click(); await assertFrame(index % 4); }
        for (let index = 3; index >= 0; index--) { await page.locator(".photo-lightbox__prev").click(); await assertFrame(index); }
        await page.keyboard.press("Escape"); await page.locator(".photo-lightbox[open]").waitFor({ state: "detached" });
      } finally { await ctx.close(); }
    });

    await check("竖缩略横向裁切及DPR3不足时升级78px小图仍用缩略", async () => {
      for (const density of [1, 3]) {
        const name = "thumbnail-resolution-" + density, ctx = await context(name, { deviceScaleFactor: density });
        try {
          const page = await ctx.newPage(); await open(page, "/about/index.html");
          await page.evaluate(({ portraitDisplay, portraitThumbnail, landscapeDisplay, landscapeThumbnail }) => {
            const box = document.createElement("div"); box.id = "generated-resolution-probes"; box.style.cssText = "position:fixed;left:20px;top:150px;z-index:20;display:flex;align-items:start;gap:12px;background:white;padding:8px";
            for (const [id, width, height, source, fallback] of [
              ["portrait-in-wide-box", 386, 184, portraitThumbnail, portraitDisplay],
              ["portrait-in-small-box", 78, 42, portraitThumbnail, portraitDisplay],
              ["landscape-density-box", 160, 100, landscapeThumbnail, landscapeDisplay]
            ]) {
              const image = document.createElement("img"); image.id = id; image.width = width; image.height = height; image.style.cssText = "width:" + width + "px;height:" + height + "px;object-fit:cover;flex:none"; box.append(image);
              window.cmsStore.loadPhoto(image, source, { fallback });
            }
            document.querySelector("main").append(box);
          }, { portraitDisplay: display(21), portraitThumbnail: thumbnail(21), landscapeDisplay: display(20), landscapeThumbnail: thumbnail(20) });
          await waitImage(page, "#portrait-in-wide-box"); await waitImage(page, "#portrait-in-small-box"); await waitImage(page, "#landscape-density-box");
          const values = await page.locator("#generated-resolution-probes img").evaluateAll(images => images.map(image => ({ id: image.id, src: image.src, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height, density: devicePixelRatio })));
          observations.push({ testCase: name, images: values });
          const wide = values.find(image => image.id === "portrait-in-wide-box"), small = values.find(image => image.id === "portrait-in-small-box"), actualDensity = values.find(image => image.id === "landscape-density-box");
          assert.equal(new URL(wide.src).pathname, display(21)); assert.equal(wide.naturalWidth, 1200); assert.equal(wide.naturalHeight, 1800);
          assert.equal(new URL(small.src).pathname, thumbnail(21)); assert.equal(small.naturalWidth, 267); assert.equal(small.naturalHeight, 400);
          assert.equal(actualDensity.density, density);
          assert.equal(new URL(actualDensity.src).pathname, density === 3 ? display(20) : thumbnail(20));
          assert.equal(actualDensity.naturalWidth, density === 3 ? 1200 : 400);
          await screenshot(page, "缩略清晰度_thumbnail-resolution-dpr-" + density);
        } finally { await ctx.close(); }
      }
    });
    await check("摄影首屏预载和侧栏使用网页副本，失败回退且点击大图保持高清", async () => {
      for (const behavior of ["variants", "variants-error"]) {
        const name = "web-photography-" + behavior, ctx = await context(name, { behavior });
        try {
          const page = await ctx.newPage(); await open(page, "/photography/index.html");
          await waitImage(page, ".featured-piece img"); await waitImage(page, "[data-detail-image]");
          const feature = await page.locator(".featured-piece img").first().evaluate(image => ({ src: new URL(image.src).pathname, full: image.dataset.cmsPhotoDisplay }));
          const detail = await page.locator("[data-detail-image]").evaluate(image => ({ src: new URL(image.src).pathname, full: image.dataset.cmsPhotoDisplay }));
          assert.equal(new URL(feature.full, base).pathname, display(0));
          if (behavior === "variants") {
            assert.match(feature.src, /\.web-(800|1600)\.webp$/); assert.match(detail.src, /\.web-(800|1600)\.webp$/);
            assert.equal(requested(name, display(0)).length, 0, "showcase preload must not fetch the full PNG");
            assert.equal(requested(name, new URL(detail.full, base).pathname).length, 0, "sidebar must not fetch full PNG before opening the lightbox");
          } else assert.equal(feature.src, display(0));
          await page.locator(".fx-open-photo").click(); await page.locator(".photo-lightbox[open]").waitFor();
          await waitImage(page, ".photo-lightbox__image");
          assert.equal(new URL(await page.locator(".photo-lightbox__image").getAttribute("src"), base).pathname, new URL(detail.full, base).pathname);
        } finally { await ctx.close(); }
      }
    });
    await check("网页副本按显示尺寸和真实DPR选800或1600，原高清地址保留", async () => {
      for (const density of [1, 2, 3]) {
        const name = "web-responsive-" + density, ctx = await context(name, { behavior: "variants", deviceScaleFactor: density });
        try {
          const page = await ctx.newPage(); await open(page, "/photography/index.html");
          await page.evaluate(src => {
            const image = document.createElement("img"); image.id = "web-variant-probe"; image.style.cssText = "position:fixed;left:10px;top:110px;width:600px;height:400px;object-fit:cover";
            document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src);
          }, display(8));
          await waitImage(page, "#web-variant-probe");
          const result = await page.locator("#web-variant-probe").evaluate(image => ({ src: new URL(image.src).pathname, full: image.dataset.cmsPhotoDisplay, width: image.naturalWidth }));
          assert.equal(result.src, density === 3 ? display(8) : "/media/" + ids[8] + ".web-" + (density === 1 ? 800 : 1600) + ".webp");
          assert.equal(new URL(result.full, base).pathname, display(8));
          assert.equal(result.width, density === 1 ? 800 : density === 2 ? 1600 : 1200);
        } finally { await ctx.close(); }
      }
    });
    await check("竖图裁切和缩略升级先选足够的网页副本，尺寸变化不直跳高清", async () => {
      const name = "web-portrait-upgrade", ctx = await context(name, { behavior: "variants", deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(({ full, thumb }) => {
          for (const [id, width, height, source, options] of [
            ["web-about-portrait", 566, 678, full, {}],
            ["web-thumbnail-portrait", 386, 184, thumb, { fallback: full }],
            ["web-resized-portrait", 78, 120, full, {}]
          ]) {
            const image = document.createElement("img"); image.id = id;
            image.style.cssText = "position:fixed;left:10px;top:110px;width:" + width + "px;height:" + height + "px;object-fit:cover";
            document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, source, options);
          }
        }, { full: display(21), thumb: thumbnail(21) });
        for (const id of ["web-about-portrait", "web-thumbnail-portrait", "web-resized-portrait"]) await waitImage(page, "#" + id);
        const source = id => page.locator("#" + id).evaluate(image => new URL(image.src).pathname);
        assert.equal(await source("web-about-portrait"), "/media/" + ids[21] + ".web-1600.webp");
        assert.equal(await source("web-thumbnail-portrait"), "/media/" + ids[21] + ".web-800.webp");
        await page.locator("#web-resized-portrait").evaluate(image => { image.style.width = "566px"; image.style.height = "678px"; });
        await page.waitForFunction(() => document.querySelector("#web-resized-portrait")?.getBoundingClientRect().width >= 565);
        await page.evaluate(() => window.dispatchEvent(new Event("resize")));
        await page.waitForFunction(() => document.querySelector("#web-resized-portrait")?.src.endsWith(".web-1600.webp"));
        await waitImage(page, "#web-resized-portrait");
        assert.equal(requested(name, display(21)).length, 0, "an adequate WebP variant prevents the full PNG request");
        await screenshot(page, "网页竖图升级_web-portrait-upgrade");
      } finally { await ctx.close(); }
    });
    await check("网页副本已到原生尺寸时不为放大画框重复下载PNG", async () => {
      const name = "web-native-size", ctx = await context(name, { behavior: "variants" });
      try {
        const page = await ctx.newPage(); await open(page, "/about/index.html");
        await page.evaluate(src => {
          const image = document.createElement("img"); image.id = "web-native-size-probe";
          image.style.cssText = "position:fixed;left:10px;top:110px;width:566px;height:678px;object-fit:cover";
          document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src);
        }, display(22));
        await waitImage(page, "#web-native-size-probe");
        assert.equal(new URL(await page.locator("#web-native-size-probe").getAttribute("src"), base).pathname, "/media/" + ids[22] + ".web-800.webp");
        assert.equal(requested(name, display(22)).length, 0);
        assert.equal(requested(name, "/media/" + ids[22] + ".web-1600.webp").length, 0);
      } finally { await ctx.close(); }
    });
    await check("网页副本失败回当前高清，放大查看直接高清且不重复请求", async () => {
      const name = "web-variant-fallback", ctx = await context(name, { behavior: "variants-error" });
      try {
        const page = await ctx.newPage(); await open(page, "/photography/index.html");
        await page.evaluate(src => {
          const image = document.createElement("img"); image.id = "web-fallback-probe"; image.style.cssText = "position:fixed;left:10px;top:110px;width:300px;height:200px";
          document.querySelector("main").append(image); window.cmsStore.loadPhoto(image, src);
        }, display(8));
        await waitImage(page, "#web-fallback-probe");
        assert.equal(new URL(await page.locator("#web-fallback-probe").getAttribute("src"), base).pathname, display(8));
        assert.equal(requested(name, "/media/" + ids[8] + ".web-800.webp").length, 2, "one bounded retry precedes the explicit-error fallback");
        await page.evaluate(src => window.cmsStore.loadPhoto(document.querySelector("#web-fallback-probe"), src, { responsive: false }), display(9));
        await waitImage(page, "#web-fallback-probe");
        assert.equal(new URL(await page.locator("#web-fallback-probe").getAttribute("src"), base).pathname, display(9));
        assert.equal(requested(name, "/media/" + ids[9] + ".web-800.webp").length, 0);
      } finally { await ctx.close(); }
    });
  } finally {
    const inputsAfter = fingerprintInputs(), changedInputs = inputsBefore.filter((row, index) => row.sha256 !== inputsAfter[index].sha256).map(row => row.file);
    const unexpected404 = requestLog.filter(row => row.status === 404 && !row.expectedError && !(row.testCase === "thumbnail-fallback" && [thumbnail(1), thumbnail(2), display(2)].includes(row.path)));
    const report = { passed: checks.length > 0 && failures.length === 0 && pageErrors.length === 0 && unexpected404.length === 0, checks, failures, pageErrors, unexpected404, layouts, requestLog, blockedExternal, observations, mediaConcurrency: Object.fromEntries(mediaConcurrency),
      realChromium: true, realHttp: true, serverPort: port, generatedState: true, generatedImages: { display: "1200x800 PNG; portrait probe 1200x1800", thumbnail: "400x267 PNG; portrait probe 267x400" }, inputReadAt, inputsBefore, inputsAfter, changedInputs,
      productionRequests: false, realDatabaseReads: false, uploads: false, buildExecuted: false,
      validationBoundary: "Generated state and images served by an isolated local HTTP fixture; this does not validate production Cloudflare, real uploads, mobile hardware or mainland carrier speed.", evidence };
    fs.writeFileSync(path.join(evidence, "照片加载结果_photo-loading-results.json"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ passed: report.passed, checks: checks.length, failures: failures.length, pageErrors: pageErrors.length, unexpected404: unexpected404.length, evidence }, null, 2));
    await browser?.close(); for (const socket of sockets) socket.destroy(); await new Promise(resolve => server.close(resolve));
    if (!report.passed) process.exitCode = 1;
  }
}

run().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
