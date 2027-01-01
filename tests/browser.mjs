import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
});
const port = Number(process.env.VILKA_TEST_PORT);
assert.ok(
  port > 1024 && port < 65536,
  "Use npm run test:browser to run with a disposable database",
);
const url = "http://127.0.0.1:" + port + "/";
const ctx = await browser.newContext({
  locale: "ru-RU",
  timezoneId: "Asia/Omsk",
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});
const p = await ctx.newPage();
const errors = [];
p.setDefaultTimeout(5000);
p.on("pageerror", (err) => errors.push(String(err)));
p.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("ERR_INTERNET_DISCONNECTED"))
    errors.push(m.text().slice(0, 200));
});
const btn = (name, base = p) =>
  base.getByRole("button", { name, exact: typeof name === "string" }).first();
const dialog = p.locator("dialog");
const inModal = (name) => btn(name, dialog).click();
const click = (name) => btn(name).click();
const nav = async (i) => {
  await p.locator("nav button").nth(i).click();
  await p.waitForTimeout(140);
};
const text = async (locator, part) => {
  await locator.filter({ hasText: part }).first().waitFor({ state: "visible" });
};
const state = () =>
  p.evaluate(() => JSON.parse(localStorage.getItem("vilka:guest")));
const close = () => inModal("Закрыть");
mkdirSync("test-results", { recursive: true });
const screen = async (name) => {
  await p.waitForTimeout(220);
  await p.screenshot({ path: "test-results/" + name + ".png" });
};
const overflow = async () =>
  assert.equal(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth > innerWidth ||
        Array.from(document.querySelectorAll("dialog")).some(
          (el) => el.scrollWidth > el.clientWidth + 1,
        ),
    ),
    false,
    "Overflow on " + p.url(),
  );
try {
  await p.goto(url);
  await text(p.locator("h1"), "Моё меню");
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("В избранное");
  await click("2 человека");
  await inModal("Увеличить");
  await inModal("Применить");
  assert.equal((await state()).people, 3);
  await click(/Открыть рецепт Овсянка/);
  await text(dialog, "180 г");
  await inModal("Увеличить");
  await text(dialog, "240 г");
  await screen("dish");
  await inModal("Сохранить");
  await nav(2);
  await text(p.locator(".editItem"), "240 г");
  await click("Добавить");
  await dialog.locator("input[list]").fill("Пакет");
  await inModal("Добавить");
  await click("Куплено Пакет");
  await text(p.locator(".done"), "Пакет");
  await click("Вперёд");
  assert.equal(await p.locator(".done").count(), 0);
  await click("Назад");
  await text(p.locator(".done"), "Пакет");
  await p.reload();
  await text(p.locator(".done"), "Пакет");
  await p.locator(".editItem").filter({ hasText: "Овсяные хлопья" }).click();
  await inModal("Уже есть дома");
  assert.equal(
    await p.locator(".editItem").filter({ hasText: "Овсяные хлопья" }).count(),
    0,
  );
  await click(/Дома · 1/);
  await click("Убрать запас");
  await click("Список");
  await p.locator(".editItem").filter({ hasText: "Овсяные хлопья" }).click();
  await dialog.locator("input[name=cost]").fill("75.49");
  await inModal("Сохранить");
  await text(p.locator(".money"), "75,49");
  await screen("shopping");
  await click("Сравнить по архиву");
  await text(dialog, "Два магазина");
  await dialog.locator("summary").first().click();
  await screen("comparison");
  await text(dialog, "94,99");
  await dialog.locator("input[type=checkbox]").uncheck();
  assert.equal((await dialog.innerText()).includes("94,99"), false);
  await close();
  await click("Записать расход");
  await dialog.locator("input[name=cost]").fill("123.45");
  await inModal("Сохранить расход");
  await nav(4);
  await text(p.locator(".money"), "123,45");
  await click("Месяц");
  await text(p.locator(".money"), "123,45");
  assert.ok(
    await p
      .locator(".chart small")
      .evaluateAll((nodes) =>
        nodes.every((x) => x.scrollHeight <= x.clientHeight + 1),
      ),
  );
  await screen("stats");
  await nav(1);
  await click("Избранное");
  assert.equal(await p.locator("article").count(), 1);
  await click(/Открыть рецепт Овсянка/);
  await inModal("Добавить в меню");
  await nav(0);
  assert.equal(await p.locator(".menuCards article").count(), 4);
  await click(/Заменить Овсянка/);
  await inModal(/Открыть рецепт/);
  await inModal("Заменить блюдо");
  await click("Составить меню");
  await inModal("На день");
  await inModal("Увеличить");
  await inModal("Составить меню");
  assert.equal(await p.locator(".menuCards article").count(), 4);
  await click("Составить меню");
  await inModal("На день");
  await inModal("Очистить выбранные дни");
  await inModal("Подтвердить очистку периода");
  await text(p.locator(".empty"), "День пока свободен");
  await click("Составить меню");
  await inModal("Составить меню");
  await nav(3);
  assert.equal(await p.locator(".offer").count(), 98);
  await click("Скидки");
  await p.getByLabel("Категория").selectOption({ label: "Молочные продукты" });
  await p
    .getByLabel("Филиал")
    .selectOption({ label: "Ярче! · ул. Лермонтова, 136" });
  await p.getByLabel("Поиск товаров").fill("йогурт греческий 260г");
  await screen("prices");
  await p.locator(".offer").first().click();
  await inModal("7 дней");
  await text(dialog, "Во всех проверках цена одинаковая.");
  await screen("history");
  await inModal("Добавить в покупки");
  await nav(2);
  await text(p.locator(".editItem"), "260г");
  await click("Профиль");
  await inModal("Тёмная тема");
  await close();
  for (let w of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width: w, height: 850 });
    for (let i = 0; i < 5; i++) {
      await nav(i);
      await overflow();
      if (w === 320 && i === 3) await screen("small");
      if (w === 1440 && i === 0) await screen("night");
    }
  }
  console.log(
    "guest, shopping, recipes, comparison, price history and layouts passed",
  );
  await nav(0);
  await click("Профиль");
  await inModal("Светлая тема");
  await inModal("Войти");
  await inModal("Зарегистрироваться");
  const login = "qa_" + randomUUID().slice(-10);
  const password = randomUUID();
  const credentials = async () => {
    await dialog.locator("input[name=login]").fill(login);
    await dialog.locator("input[name=pass]").fill(password);
  };
  await credentials();
  const save = p.waitForResponse((r) => r.url().endsWith("/api/plan"));
  await inModal("Создать аккаунт");
  assert.equal((await save).status(), 200);
  await p.reload();
  await btn("3 человека").waitFor();
  const update = p.waitForResponse((r) => r.url().endsWith("/api/plan"));
  await click("3 человека");
  await inModal("Увеличить");
  await inModal("Применить");
  assert.equal((await update).status(), 200);
  await click("Профиль");
  await inModal("Выйти");
  await btn("2 человека").waitFor();
  assert.equal((await state()).expenses.length, 0);
  await click("Профиль");
  await inModal("Войти");
  await credentials();
  await inModal("Войти");
  await btn("4 человека").waitFor();
  await click("Профиль");
  await inModal("Выйти");
  await btn("2 человека").waitFor();
  await ctx.setOffline(true);
  await p.reload();
  await text(p.locator("main"), "гостевой план");
  await click("В избранное");
  await p.reload();
  await btn("Удалить из избранного").waitFor();
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
  console.log(
    "registration, sync, second login, guest separation, offline reload passed",
  );
} catch (e) {
  await screen("failure");
  console.error(errors, (await p.locator("body").innerText()).slice(-900));
  throw e;
} finally {
  await browser.close();
}
