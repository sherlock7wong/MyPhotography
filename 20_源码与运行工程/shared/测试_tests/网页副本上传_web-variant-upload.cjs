"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { chromium } = require("playwright");
const seed = require("../site-content.js");
const client = fs.readFileSync(path.join(__dirname, "../cms-data.js"), "utf8");
const root = path.resolve(__dirname, "../../..");
const evidence = path.join(root, "40_测试与验收证据/网页副本上传_web-variant-upload_2026-10-30", "运行_run_" + Date.now());
const origin = "https://upload-fixture.invalid";
const digest = value => crypto.createHash("sha256").update(value).digest("hex");
async function run() {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CMS_TEST_BROWSER_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
 const checks = [], errors = [];
 fs.mkdirSync(evidence, { recursive: true });
 try {
  for (const scenario of ["png-alpha", "jpeg", "webp", "legacy-resume", "optional-encode-failure", "optional-network-failure", "optional-size-limit"]) {
   const context = await browser.newContext(), sessions = new Map(), uploads = [], variants = [];
   const page = await context.newPage(); page.on("pageerror", error => errors.push(error.message));
   await context.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url()), endpoint = url.pathname;
    assert.equal(url.origin, origin, "fixtures must not contact other services");
    const reply = (status, value) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(value) });
    if (endpoint === "/admin/") return route.fulfill({ status: 200, contentType: "text/html", body: '<!doctype html><html><head><meta name="cms-mode" content="cloud"></head><body><main></main></body></html>' });
    if (endpoint === "/api/cms-status") return reply(200, { storage: "cloud-d1-b2", cloudOriginals: true, maxUploadBytes: 50000000, webVariants: true });
    if (endpoint === "/api/admin/upload-sessions" && request.method() === "POST") {
     const metadata = request.postDataJSON(), id = metadata.clientRequestId; sessions.set(id, metadata);
     return reply(200, { id, uploadUrls: Object.fromEntries(["original", "display", "thumbnail"].map(role => [role, "/api/admin/upload-sessions/" + id + "/" + role])), completeUrl: "/api/admin/upload-sessions/" + id + "/complete" });
    }
    const session = /^\/api\/admin\/upload-sessions\/([^/]+)(?:\/(.+))?$/.exec(endpoint);
    if (session) {
     const id = session[1], metadata = sessions.get(id), role = session[2]; assert.ok(metadata);
     if (!role) return reply(200, { id, roles: ["original", "display", "thumbnail"].map(role => ({ role, bytes: metadata[role].bytes, state: scenario === "legacy-resume" && role === "original" ? "uploaded" : "reserved" })) });
     if (role === "complete") return reply(200, { id, url: "/media/" + id + (metadata.display.contentType === "image/png" ? ".png" : ".webp"), thumbnailUrl: "/media/" + id + ".thumb.webp", originalDownloadUrl: "/api/admin/originals/" + id });
     const bytes = request.postDataBuffer(); assert.equal(digest(bytes), metadata[role].sha256); assert.equal(bytes.length, metadata[role].bytes);
     uploads.push({ role, contentType: metadata[role].contentType, bytes }); return reply(200, { uploaded: true, role });
    }
    const variant = /^\/api\/admin\/media\/([^/]+)\/web-variants(?:\/(800|1600))?$/.exec(endpoint);
    if (variant) {
     const metadata = sessions.get(variant[1]); assert.ok(metadata);
     if (!variant[2]) return reply(200, { sourceSha256: metadata.display.sha256, variants: [] });
     if (scenario === "optional-network-failure") return reply(503, { error: "generated failure" });
     const bytes = request.postDataBuffer(), headers = request.headers(); assert.equal(headers["x-photo-source-sha256"], metadata.display.sha256); assert.equal(headers["x-photo-sha256"], digest(bytes)); assert.equal(headers["content-type"], "image/webp");
     variants.push({ size: Number(variant[2]), bytes }); return reply(200, { ready: true, sha256: digest(bytes) });
    }
    throw new Error("Unexpected fixture endpoint: " + endpoint);
   });
   try {
    await page.goto(origin + "/admin/"); await page.evaluate(value => { window.cmsSiteContent = value; window.cmsPages = { safeUrl: value => value }; }, seed);
    await page.addScriptTag({ content: client });
    const result = await page.evaluate(async scenario => {
     const canvas = document.createElement("canvas"); canvas.width = 1800; canvas.height = 1200; const ctx = canvas.getContext("2d");
     ctx.fillStyle = "#345b32"; ctx.fillRect(30, 30, 1700, 1100); ctx.fillStyle = "#f5e6bb"; ctx.fillRect(200, 200, 800, 600);
     const type = scenario === "jpeg" ? "image/jpeg" : scenario === "webp" ? "image/webp" : "image/png";
     const blob = await new Promise(resolve => canvas.toBlob(resolve, type, .9)), file = new File([blob], "generated-photo." + type.split("/")[1], { type });
     if (scenario === "legacy-resume") {
      const descriptor = async (blob, name) => { const bytes = await blob.arrayBuffer(), hex = async algorithm => [...new Uint8Array(await crypto.subtle.digest(algorithm, bytes))].map(byte => byte.toString(16).padStart(2, "0")).join(""); return { ...(name === undefined ? {} : { name }), contentType: blob.type, bytes: blob.size, sha1: await hex("SHA-1"), sha256: await hex("SHA-256") }; };
      const original = await descriptor(file, file.name), display = await descriptor(blob);
      const small = document.createElement("canvas"); small.width = 400; small.height = 267; small.getContext("2d").drawImage(canvas, 0, 0, 400, 267);
      const thumbnail = await descriptor(await new Promise(resolve => small.toBlob(resolve, "image/webp", .75)));
      localStorage.setItem("wong.cms.upload-recovery.v1." + original.sha256 + "." + original.bytes, JSON.stringify({ id: "20000000-0000-4000-8000-000000000001", metadata: { original, display, thumbnail } }));
     }
     if (scenario === "optional-encode-failure") {
      const originalToBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(callback, ...args) { if (Math.max(this.width, this.height) === 800) return callback(null); return originalToBlob.call(this, callback, ...args); };
     }
     let blockedVariantEncodes = 0;
     if (scenario === "optional-size-limit") {
      const originalToBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(callback, ...args) {
       if (Math.max(this.width, this.height) === 800) { blockedVariantEncodes++; return callback(new Blob([new Uint8Array(2000001)], { type: "image/webp" })); }
       return originalToBlob.call(this, callback, ...args);
      };
     }
     const url = await window.cmsStore.uploadImageFile(file);
     return { url, warning: window.cmsStore.lastUploadWarning, blockedVariantEncodes, recovery: Object.keys(localStorage).filter(key => key.startsWith("wong.cms.upload-recovery")) };
    }, scenario);
    assert.ok(/^\/media\//.test(result.url)); assert.equal(result.recovery.length, 0);
    assert.equal(uploads.filter(item => item.role === "original").length, scenario === "legacy-resume" ? 0 : 1, "completed original is not uploaded again");
    assert.equal(uploads.find(item => item.role === "display").contentType, scenario === "legacy-resume" ? "image/png" : "image/webp");
    if (scenario.startsWith("optional-")) assert.ok(result.warning.includes("轻量副本")); else { assert.equal(result.warning, ""); assert.deepEqual(variants.map(item => item.size), [800, 1600]); }
    if (scenario === "optional-size-limit") { assert.equal(result.blockedVariantEncodes, 1); assert.equal(variants.length, 0, "oversized optional variants are not silently downscaled"); }
    if (scenario === "png-alpha") {
     const display = uploads.find(item => item.role === "display");
     const alpha = await page.evaluate(async data => { const image = new Image(); image.src = "data:image/webp;base64," + data; await image.decode(); const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1; const ctx = canvas.getContext("2d"); ctx.drawImage(image, 0, 0); return ctx.getImageData(0, 0, 1, 1).data[3]; }, display.bytes.toString("base64"));
     assert.equal(alpha, 0, "transparent PNG keeps transparency in web display");
    }
    checks.push({ scenario, passed: true, originalUploads: uploads.filter(item => item.role === "original").length, variants: variants.length }); console.log("PASS " + scenario);
   } catch (error) { checks.push({ scenario, passed: false, error: error.stack }); console.log("FAIL " + scenario + ": " + error.message); }
   finally { await context.close(); }
  }
 } finally {
  await browser.close(); const passed = checks.length === 7 && checks.every(item => item.passed) && errors.length === 0;
  fs.writeFileSync(path.join(evidence, "上传验收_upload-acceptance.json"), JSON.stringify({ passed, checks, errors, generatedImages: true, mockCloudApis: true, productionRequests: false, evidence }, null, 2));
  console.log(JSON.stringify({ passed, checks: checks.length, errors: errors.length, evidence })); if (!passed) process.exitCode = 1;
 }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
