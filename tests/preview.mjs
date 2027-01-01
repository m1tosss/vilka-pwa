import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";

const port = Number(process.env.VILKA_TEST_PORT);
assert.ok(
  port > 1024 && port < 65536 && process.env.VILKA_TEST_PROFILE,
  "Use npm run test:preview with a disposable profile and database",
);
const base = "http://127.0.0.1:" + port;
const context = await chromium.launchPersistentContext(
  process.env.VILKA_TEST_PROFILE,
  {
    executablePath: process.env.CHROMIUM || undefined,
    locale: "ru-RU",
    timezoneId: "Asia/Omsk",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  },
);
mkdirSync("test-results", { recursive: true });
try {
  const page = context.pages()[0] || (await context.newPage());
  page.setDefaultTimeout(6000);
  const devtools = await context.newCDPSession(page);
  await devtools.send("Page.enable");
  await page.goto(base);
  await page.locator("h1").waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  const manifest = await devtools.send("Page.getAppManifest");
  assert.deepEqual(manifest.errors, []);
  const metadata = JSON.parse(manifest.data);
  assert.equal(metadata.display, "standalone");
  assert.equal(metadata.start_url, "/");
  assert.deepEqual(
    (await devtools.send("Page.getInstallabilityErrors")).installabilityErrors,
    [],
  );
  const dimensions = await page.evaluate(async (icons) => {
    return Promise.all(
      icons.map(async ({ src }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img.naturalWidth + "x" + img.naturalHeight;
      }),
    );
  }, metadata.icons);
  assert.deepEqual(
    dimensions,
    metadata.icons.map((i) => i.sizes),
  );
  await page.getByLabel("Профиль").click();
  await page.getByText("Установить «Вилку»", { exact: true }).click();
  await page.getByText("iPhone и iPad", { exact: true }).waitFor();
  await page.getByLabel("Закрыть").click();
  await context.setOffline(true);
  await page.reload();
  await page.getByText("Моё меню", { exact: true }).waitFor();
  await page.evaluate(() =>
    Promise.all(Array.from(document.images, (img) => img.decode())),
  );
  await page.screenshot({ path: "test-results/offline.png" });
  await context.setOffline(false);
  await page.close();
  console.log(
    "Standalone manifest, launch icons, installation checks and offline start passed",
  );

  const embedded = await context.newPage();
  embedded.setDefaultTimeout(6000);
  await embedded.setViewportSize({ width: 1057, height: 780 });
  const preview = "https://vilka.example.test";
  // Fulfil the parent page locally and serve the child from the throwaway server.
  // Never send browser requests to real sites, including the simulated parent.
  await embedded.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin === preview) {
      const headers = await req.allHeaders();
      const response = await fetch(base + u.pathname, {
        headers: {
          "content-type": headers["content-type"] || "application/json",
          "x-vilka": headers["x-vilka"] || "",
          cookie: headers.cookie || "",
          "sec-fetch-site": headers["sec-fetch-site"] || "none",
        },
        method: req.method(),
        body: req.postDataBuffer() || undefined,
      });
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body: Buffer.from(await response.arrayBuffer()),
      });
    }
    return route.fulfill({
      contentType: "text/html",
      body:
        '<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}iframe{border:0;width:100vw;height:100vh}</style><iframe src="' +
        preview +
        '/"></iframe>',
    });
  });
  const frame = embedded.frameLocator("iframe");
  await embedded.goto("https://chatgpt.com/local-fixture");
  await frame.getByText("Моё меню", { exact: true }).waitFor();
  await frame
    .locator(".card img")
    .last()
    .evaluate((img) => img.decode());
  await frame.locator("body").evaluate(async (el) => {
    await el.ownerDocument.fonts.ready;
    await Promise.all(
      [...el.querySelectorAll("img")].map((img) => img.decode()),
    );
  });
  await embedded.screenshot({ path: "test-results/embed.png" });
  await frame.getByLabel("Профиль").click();
  await frame.getByText("Установить «Вилку»", { exact: true }).click();
  await frame.getByText("Открыть отдельно", { exact: true }).waitFor();
  await frame.getByRole("button", { name: "Войти" }).click();
  await frame.getByRole("button", { name: "Зарегистрироваться" }).click();
  const login = "qa_" + randomUUID().slice(-10);
  await frame.locator("input[name=login]").fill(login);
  await frame.locator("input[name=pass]").fill(randomUUID());
  const saved = embedded.waitForResponse((r) => r.url().endsWith("/api/plan"));
  await frame.getByRole("button", { name: "Создать аккаунт" }).click();
  assert.equal((await saved).status(), 200);
  await embedded.reload();
  await frame.getByLabel("Профиль").click();
  await frame.getByText(login, { exact: true }).waitFor();
  await frame.getByRole("button", { name: "Выйти" }).click();
  await frame.getByLabel("Профиль").click();
  await frame.getByText("Гостевой режим", { exact: true }).waitFor();
  await frame.getByLabel("Закрыть").click();
  await frame.locator("nav button").nth(3).click();
  await frame.locator(".offer").first().waitFor();
  assert.equal(await frame.locator(".offer").count(), 98);
  const blocked = embedded.waitForEvent("console", {
    predicate: (m) => m.text().includes("frame-ancestors"),
  });
  await embedded.goto("https://unrelated.example.test/");
  await blocked;
  console.log(
    "Embedded menu, sign-in, session persistence, logout, prices and blocking unrelated parents passed",
  );
} finally {
  await context.close();
}
