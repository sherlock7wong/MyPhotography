"use strict";
// The generated data directory is private to this run. No network calls outside loopback.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { chromium } = require("playwright");
const { createServer } = require("../../本地服务_local-server/内容服务_content-server.cjs");
const sourceDir = path.resolve(__dirname, "../..");
const root = path.dirname(sourceDir);
const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
const folder = "摄影画册联调_photobook-verification_" + date;
const output = path.join(root, "40_测试与验收证据", folder, "检查_run_" + Date.now());
const temp = path.join(root, "99_临时文件、缓存和构建中间产物", folder);

function fixture() {
  const seed = structuredClone(require("../../shared/site-content.js"));
  const category = seed.categories.find(item => item.status === "Published" && item.visibility === "Public");
  seed.gallery = seed.gallery.slice(0, 7).map(photo => ({ ...photo, category: category.name, categoryId: category.id, status: "Published" }));
  seed.projects = [7, 1, 0, 2].map((count, i) => ({
    ...seed.projects[i], year: i ? "Year to be added" : "2026",
    photoIds: seed.gallery.slice(0, count).map(photo => photo.id),
    sortOrder: i + 1, status: "Published", isVisible: true
  }));
  seed.settings.projectsDefaultId = seed.projects[0].id;
  return seed;
}

async function swipe(page) {
  const touch = await page.context().newCDPSession(page);
  const box = await page.locator("[data-project-book-spread]").boundingBox();
  for (let i = 0; i <= 6; i++) {
    await touch.send("Input.dispatchTouchEvent", {
      type: i ? "touchMove" : "touchStart",
      touchPoints: [{ x: box.x + box.width * (.8 - .1 * i), y: box.y + box.height / 2 }]
    });
  }
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.detach();
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  fs.mkdirSync(temp, { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(temp, "隔离数据_test-data-"));
  const seed = fixture();
  const server = createServer({ sourceDir, dataDir, seed, username: "project-test", password: randomUUID() });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  let browser;
  const errors = [], results = [];
  console.log(output);
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CMS_TEST_BROWSER_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
    for (const width of [390, 1440, 320, 768, 1024]) {
      const mobile = width < 680, reduced = width === 320;
      const context = await browser.newContext({
        viewport: { width, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile,
        reducedMotion: reduced ? "reduce" : "no-preference"
      });
      await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on("pageerror", error => errors.push(error.message));
      const shot = async name => {
        await page.waitForTimeout(650);
        await page.screenshot({ path: path.join(output, name + "_" + width + ".jpg"), quality: 88 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + " overflows at " + width);
      };
      const open = async i => {
        await page.goto(base + "/Project/detail.html?project=" + encodeURIComponent(seed.projects[i].id));
        await page.locator("[data-project-detail-content]").waitFor();
      };
      const status = () => page.locator("[data-project-book-status]").textContent();
      await page.goto(base + "/Project/index.html");
      await page.locator("[data-project-card]").first().waitFor();
      await shot("项目列表_projects");
      const firstImageY = (await page.locator("[data-project-card] img").first().boundingBox()).y;
      assert.ok(firstImageY < 725, "First cover at " + firstImageY);
      assert.equal(await page.locator(".book-link").count(), 2);
      assert.ok(!(await page.locator("body").innerText()).includes("Year to be added"));
      if (width === 1440) {
        const toggle = page.locator("[data-showcase-toggle]");
        await toggle.click();
        const before = await page.locator(".archive-stamp").getAttribute("data-cover-index");
        await toggle.click();
        await page.waitForFunction(index => document.querySelector(".archive-stamp").dataset.coverIndex !== index, before);
        assert.equal(await toggle.evaluate(el => el === document.activeElement), true);
      }
      await page.locator(".book-link").first().click();
      await page.locator("[data-project-book-spread]").waitFor();
      await page.waitForFunction(() => [...document.querySelectorAll(".project-book-page img")].every(img => img.naturalWidth));
      await shot("翻页画册_photobook");
      assert.equal(await status(), mobile ? "Page 1 / 7" : "Page 1–2 / 7");
      if (mobile) await swipe(page);
      else await page.keyboard.press("ArrowRight");
      assert.equal(await status(), mobile ? "Page 2 / 7" : "Page 3–4 / 7");
      assert.equal(await page.locator(".project-book-overlay").count(), reduced ? 0 : mobile ? 1 : 2);
      await page.keyboard.press("End");
      assert.equal(await status(), "Page 7 / 7");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      await page.waitForFunction(() => !document.querySelector(".project-book-overlay"));
      assert.equal(await status(), mobile ? "Page 5 / 7" : "Page 3–4 / 7");
      await page.keyboard.press("Escape");
      assert.ok(await page.locator("#project-photobook").isHidden());
      await page.locator('[data-project-photo-page="2"]').click();
      await page.locator("[data-project-photo]").first().click();
      await page.locator("[data-project-lightbox]").waitFor();
      await page.keyboard.press("Escape");
      await open(1);
      await shot("单张照片_single");
      assert.equal(await page.locator("[data-project-photo]").count(), 1);
      assert.ok(await page.locator("[data-project-photo-pagination]").isHidden());
      assert.ok(await page.locator("[data-project-book-toggle]").isHidden());
      await page.locator("[data-proof-toggle]").click();
      await page.locator("[data-proof-pick]").click();
      assert.ok((await page.locator("[data-proof-enquire]").getAttribute("href")).includes("work="));
      await open(2);
      await shot("项目说明_notes");
      assert.ok(await page.locator("[data-project-notes]").evaluate(el => el.open));
      assert.ok(await page.locator("[data-project-photo-pagination]").isHidden());
      assert.ok(!(await page.locator("body").innerText()).includes("Year to be added"));
      await open(3);
      await page.locator("[data-project-book-toggle]").click();
      assert.equal(await status(), "Page 1 / 2");
      await page.locator("[data-project-book-next]").click();
      assert.equal(await status(), "Page 2 / 2");
      await page.locator("[data-project-book-close]").click();
      results.push({ width, firstImageY, simulatedTouch: mobile, reduced });
      await context.close();
      console.log("PASS", results.at(-1));
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, "视口结果_viewports.json"), JSON.stringify({ results, errors }, null, 2));
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
