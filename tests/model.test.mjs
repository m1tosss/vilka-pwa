import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  starter,
  day,
  monday,
  shift,
  groceries,
  merge,
  listKey,
  perUnit,
  quote,
  comparisons,
  splitBasket,
  pick,
  slots,
  allowed,
} from "../src/model.ts";

const ingredient = (name, q, u) => ({ name, q, u });
const milk = ingredient("Молоко 2,5%", 200, "мл");
const sugar = ingredient("Сахар", 1000, "г");
const butter = ingredient("Масло сливочное 72,5%", 20, "г");
const offers = readFileSync("data/Omsk-01-01-2027.csv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((s) => {
    const [, chain, address, stamp, name, amt, , , , rule, , , , , sku] =
      s.split(";");
    return {
      name,
      sku,
      address,
      chain,
      id: sku || name,
      history: [
        { amount: amt ? Number(amt.replace(",", "")) : null, rule, stamp },
      ],
    };
  });
test("Gregorian dates, leap years and first week", () => {
  assert.equal(monday("2027-01-01"), "2026-12-28");
  assert.equal(shift("2028-02-28", 1), "2028-02-29");
  for (let i = 0; i < 7; i++) {
    const d = shift("2027-01-01", i);
    assert.equal(starter(d).days[d][0].id, "oats");
    assert(Number.isFinite(day(d).valueOf()));
  }
});
test("Per-meal portions, family defaults, user extras and one pantry deduction", () => {
  const s = starter("2027-01-01");
  s.days = {
    "2027-01-01": [{ id: "oats", count: 0 }],
    "2027-01-02": [{ id: "oats", count: 3 }],
  };
  s.extras = [{ ...milk, q: 60 }];
  s.pantry = [{ ...milk, q: 460 }];
  assert.deepEqual(
    groceries(s, Object.keys(s.days), [{ id: "oats", items: [milk] }]),
    [{ ...milk, q: 600 }],
  );
  assert.equal(merge([milk, { ...milk, u: "г" }]).length, 2);
  assert.equal(merge([milk, { ...milk, product: "fixed" }]).length, 2);
  assert.notEqual(listKey(["2027-01-01"], milk), listKey(["2027-01-02"], milk));
});
test("Card and minimum apply only when both are met", () => {
  assert.equal(quote(sugar, offers, true), undefined);
  assert.equal(quote({ ...sugar, q: 2000 }, offers, true), undefined);
  assert.equal(quote({ ...sugar, q: 2001 }, offers, true).cost, 19497);
  assert.equal(quote({ ...sugar, q: 3000 }, offers, false), undefined);
  assert.equal(quote({ ...sugar, u: "мл" }, offers, true), undefined);
  assert.equal(quote({ ...milk, q: 931 }, offers, true).cost, 18998);
  assert.equal(
    quote(
      milk,
      offers.filter((x) => x.address.includes("Архитекторов")),
      true,
    ),
    undefined,
  );
});
test("No fallback to old price or another pack when current observation is missing", () => {
  const o = offers.find((o) => o.sku === "1899800733");
  const item = { product: o.id, q: 1 };
  assert.equal(quote(item, offers, true).cost, 9999);
  assert.equal(
    quote(
      item,
      [{ ...o, history: [{ amount: null, rule: "По карте" }, ...o.history] }],
      true,
    ),
    undefined,
  );
});
test("Two addresses improve coverage. Missing prices never count as zero-priced items", () => {
  const list = [milk, butter, ingredient("Огурец", 60, "г")];
  const shops = comparisons(list, offers, true);
  const pair = splitBasket(shops);
  assert.equal(shops[0].count, 1);
  assert.equal(pair.count, 2);
  assert.equal(pair.sum, 9499 + 13999);
  assert.equal(pair.lines[2], undefined);
  assert.equal(splitBasket(comparisons(list, offers, false)), undefined);
});
test("Unit normalization respects mass, volume and ambiguous bonus packs", () => {
  assert.match(perUnit("Молоко 2.5% 930мл", 9499), /102,14 ₽ за л/);
  assert.match(perUnit("Сок 0,85л", 22999), /270,58 ₽ за л/);
  assert.equal(perUnit("Рыба 150+20 г", 14999), undefined);
  assert.equal(perUnit("Сыр 45%", 17999), undefined);
});
test("Dietary filters never silently expand the available set", () => {
  const r = [0, 1, 2, 3].map((k) => ({
    id: String(k),
    types: [k],
    items: [milk],
    tags: ["молоко"],
    kcal: 400,
  }));
  assert.equal(pick(r, ["молоко"], slots(3), 2000), null);
  assert.equal(allowed(r[0], ["МОЛОКО 2,5%"]), false);
  assert.deepEqual(
    pick(r, [], slots(4), 1600).map((m) => m.kind),
    [0, 1, 3, 2],
  );
});
