import { chromium } from "playwright";
import { mkdirSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import assert from "node:assert/strict";
const root = resolve("dist-pages");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
const server = createServer(async (req, res) => {
  let path = new URL(req.url, "http://localhost").pathname;
  if (path.endsWith("/")) path += "index.html";
  const file = resolve(root, "." + path);
  if (!file.startsWith(root + sep)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res
      .writeHead(200, {
        "Content-Type": mime[extname(file)] || "application/octet-stream",
      })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
});
const live = process.argv.includes("--live");
if (!live) await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = live
  ? "https://m1tosss.github.io/vilka-pwa/"
  : "http://127.0.0.1:" + server.address().port + "/vilka-pwa/";
mkdirSync("test-results", { recursive: true });
const ctx = await chromium.launchPersistentContext(
  mkdtempSync("test-results/gh-profile-"),
  {
    executablePath: process.env.CHROMIUM || undefined,
    ...(live && process.env.HTTPS_PROXY
      ? { proxy: { server: process.env.HTTPS_PROXY } }
      : {}),
    locale: "ru-RU",
    timezoneId: "Asia/Omsk",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  },
);
try {
  const p = ctx.pages()[0] || (await ctx.newPage());
  const errors = [];
  p.setDefaultTimeout(15000);
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()]);
  });
  p.on("request", (r) => {
    if (!r.url().startsWith(base) || r.url().includes("/api/"))
      errors.push(r.url());
  });
  p.on("pageerror", (e) => errors.push(String(e)));
  const client = await ctx.newCDPSession(p);
  await client.send("Page.enable");
  const home = await p.goto(base, { waitUntil: "domcontentloaded" });
  assert.equal(home.status(), 200);
  await p.getByText("Моё меню", { exact: true }).waitFor();
  await p.waitForFunction(() => navigator.serviceWorker?.controller);
  assert.equal(
    await p.evaluate(() => navigator.serviceWorker.ready.then((r) => r.scope)),
    base,
  );
  const manifest = await client.send("Page.getAppManifest");
  assert.deepEqual(manifest.errors, []);
  const data = JSON.parse(manifest.data);
  assert.equal(new URL(data.start_url, manifest.url).href, base);
  assert.equal(new URL(data.scope, manifest.url).href, base);
  assert.equal(data.display, "standalone");
  assert.deepEqual(
    (await client.send("Page.getInstallabilityErrors")).installabilityErrors,
    [],
  );
  await p.evaluate(() =>
    Promise.all(Array.from(document.images, (img) => img.decode())),
  );
  await p.screenshot({
    path: "test-results/" + (live ? "live" : "pages") + ".png",
  });
  await p.getByLabel("Профиль").click();
  await p.getByText("Локальный профиль", { exact: true }).waitFor();
  assert.equal(await p.getByRole("button", { name: "Войти" }).count(), 0);
  await p.getByLabel("Закрыть").click();
  await p
    .getByRole("button", { name: "В избранное", exact: true })
    .first()
    .click();
  await p.locator("nav button").nth(2).click();
  await p.locator(".tick").first().click();
  await p.locator(".done").first().waitFor();
  await p.reload();
  await p.locator(".done").first().waitFor();
  await p.locator("nav button").nth(3).click();
  await p.locator(".offer").first().waitFor();
  assert.equal(await p.locator(".offer").count(), 98);
  assert.deepEqual(errors, []);
  await ctx.setOffline(true);
  await p.reload();
  await p.locator(".offer").first().waitFor();
  assert.equal(await p.locator(".offer").count(), 98);
  await p.locator("nav button").nth(1).click();
  await p.getByRole("button", { name: "Избранное", exact: true }).click();
  assert.equal(await p.locator("article").count(), 1);
  await p.locator("article img").evaluate((img) => img.decode());
  console.log(
    "Verified",
    base,
    "public guest start, installability, all assets within scope, 98 offers, local data and offline restart",
  );
} finally {
  await ctx.close();
  if (!live) server.close();
}
