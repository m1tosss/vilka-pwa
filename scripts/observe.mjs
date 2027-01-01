// One private, operator-initiated check of the public offers shown in two Omsk stores.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
const url = "https://xn--80akiai2b0bl4e.xn--p1ai/omsk";
const shops = [
  ["Омск г, Лермонтова ул, дом № 136, пом.1П/1", "Лермонтова"],
  ["Омская область, г Омск, ул Блусевич, д. 22, пом. 1П-2", "Блусевич"],
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  ...(process.env.HTTPS_PROXY
    ? { proxy: { server: process.env.HTTPS_PROXY } }
    : {}),
});
const out = [];
try {
  for (const [address, street] of shops.reverse()) {
    const page = await browser.newPage({
      locale: "ru-RU",
      timezoneId: "Asia/Omsk",
      viewport: { width: 1260, height: 950 },
    });
    page.setDefaultTimeout(13000);
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 25000,
    });
    if (!response?.ok() || page.url() !== url)
      throw Error("Витрина недоступна");
    await page.getByText("Да", { exact: true }).first().click();
    const query = page.getByPlaceholder("Начните вводить адрес магазина");
    await query.waitFor();
    await page.waitForTimeout(1300);
    await page
      .getByText(street, { exact: false })
      .last()
      .waitFor({ state: "visible" });
    const choices = await page.getByText(street, { exact: false }).all();
    let chosen = false;
    for (const c of choices) {
      if (
        (await c.isVisible()) &&
        (await c.innerText()).replace(/\s+/g, " ").trim() === address &&
        !(await c.evaluate((e) => e.closest(".select-shop-btn__text") !== null))
      ) {
        await c.click();
        chosen = true;
        break;
      }
    }
    if (!chosen) throw Error("В списке нет подтверждённого адреса " + address);
    if (await query.isVisible()) await page.keyboard.press("Escape");
    await page
      .getByText("ХОРОШО", { exact: true })
      .first()
      .click({ timeout: 2000 })
      .catch(() => {});
    await page.getByText("Молочные продукты", { exact: true }).first().click();
    await page.waitForURL(url + "/milk/day/");
    await page
      .getByText("сегодня экономите", { exact: true })
      .first()
      .waitFor();
    await page.waitForTimeout(2400);
    const body = await page.locator("body").innerText();
    if (body.split("\n")[5] !== address || body.split("\n")[1] !== "Омск")
      throw Error("Проверка выбранного адреса не пройдена");
    out.push({ body, url: page.url(), stamp: new Date().toISOString() });
    console.log(address, out.at(-1).stamp);
    await page.close();
  }
} finally {
  await browser.close();
}
mkdirSync("inbox", { recursive: true });
const dest = "inbox/omsk-" + Date.now() + ".json";
writeFileSync(dest, JSON.stringify(out), { flag: "wx" });
execFileSync(
  process.env.PYTHON || "python3",
  ["scripts/parse_observations.py", dest],
  { stdio: "inherit" },
);
