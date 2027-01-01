export type Item = { name: string; q: number; u: string; product?: string };
export type Meal = { id: string; kind: number; count: number };
export type Recipe = {
  id: string;
  title: string;
  minutes: number;
  macros: number[];
  kcal: number;
  tags: string[];
  types: number[];
  items: Item[];
  steps: string[];
};
export type Reading = {
  stamp: string;
  amount: number | null;
  crossed: number | null;
  percent: number | null;
  rule: string;
  url: string;
};
export type Offer = {
  id: string;
  name: string;
  sku: string;
  chain: string;
  address: string;
  history: Reading[];
};
export type Database = { recipes: Recipe[]; offers: Offer[] };
export type Expense = { day: string; name: string; cost: number };
export type Plan = {
  people: number;
  kcal: number;
  budget: number;
  likes: string[];
  exclude: string[];
  days: Record<string, Meal[]>;
  pantry: Item[];
  extras: Item[];
  done: Record<string, number>;
  hidden: Record<string, number>;
  costs: Record<string, number>;
  expenses: Expense[];
};
export const kinds = ["Завтрак", "Обед", "Ужин", "Перекус"];
export const days = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
export const slots = (n: number) =>
  n === 2 ? [0, 2] : n === 4 ? [0, 1, 3, 2] : [0, 1, 2];
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Omsk" }).format(
    new Date(),
  );
export const day = (d: string) => new Date(d + "T12:00:00Z");
export const shift = (d: string, n: number) =>
  new Date(day(d).valueOf() + 86400000 * n).toISOString().slice(0, 10);
export const monday = (d: string) => shift(d, -((day(d).getUTCDay() + 6) % 7));
export const span = (d: string, n = 7) =>
  Array.from({ length: n }, (_, i) => shift(d, i));
export const format = (
  d: string,
  opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" },
) => day(d).toLocaleDateString("ru-RU", { ...opts, timeZone: "UTC" });
export const short = (d: string) =>
  format(d, { day: "numeric", month: "short" }).replace(".", "");
export const word = (n: number, a: string, b: string, c: string) =>
  n % 100 >= 11 && n % 100 <= 14
    ? c
    : n % 10 === 1
      ? a
      : n % 10 >= 2 && n % 10 <= 4
        ? b
        : c;
export const persons = (n: number) =>
  n + " " + word(n, "человек", "человека", "человек");
export const portions = (n: number) =>
  n + " " + word(n, "порция", "порции", "порций");
export const cash = (v: number) =>
  (v / 100).toLocaleString("ru-RU", {
    minimumFractionDigits: v % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }) + " ₽";
export const lower = (v: string) => v.trim().toLowerCase().replaceAll("ё", "е");
export function key(i: Item) {
  return i.product ? "@" + i.product : lower(i.name) + "|" + i.u;
}
export function listKey(dates: string[], i: Item) {
  return dates[0] + "~" + dates.length + "~" + key(i);
}
export const quantity = (i: Item) =>
  i.q.toLocaleString("ru-RU", { maximumFractionDigits: 3 }) + " " + i.u;
export function starter(d: string): Plan {
  const days: Plan["days"] = {};
  const recipes = [
    ["oats", "chicken", "pesto"],
    ["toast", "chic", "paste"],
    ["berry", "salad2", "filet"],
    ["avo", "bowl", "tomato"],
    ["eggs", "rice", "chic"],
    ["yog", "soup", "pasta"],
    ["toast", "chicken", "bowl"],
  ];
  span(monday(d)).forEach((date, i) => {
    days[date] = recipes[(i + 7 - ((day(d).getUTCDay() + 6) % 7)) % 7].map(
      (id, kind) => ({ id, kind, count: 0 }),
    );
  });
  return {
    days,
    people: 2,
    likes: [],
    exclude: [],
    budget: 0,
    kcal: 2000,
    extras: [],
    pantry: [],
    done: {},
    hidden: {},
    costs: {},
    expenses: [],
  };
}
export const qty = (n: number) => Math.round(n * 1000) / 1000;
export function merge(items: Item[]) {
  const m = new Map<string, Item>();
  for (const item of items) {
    const k = key(item);
    m.set(k, { ...item, q: qty((m.get(k)?.q || 0) + item.q) });
  }
  return Array.from(m.values());
}
export const allowed = (r: Recipe, exclude: string[]) =>
  !exclude.some(
    (e) =>
      r.tags.includes(e) ||
      r.items.some((i) => lower(i.name).includes(lower(e))),
  );
export function pick(
  recipes: Recipe[],
  exclude: string[],
  kinds: number[],
  target: number,
  prev: Meal[] = [],
): Meal[] | null {
  const options = kinds.map((k) =>
    recipes.filter((r) => r.types.includes(k) && allowed(r, exclude)),
  );
  if (options.some((o) => !o.length)) return null;
  let best = Infinity,
    final: Meal[] | null = null;
  for (let i = 0; i < 80; i++) {
    const group: Recipe[] = [];
    for (const opts of options) {
      const available = opts.filter((x) => !group.includes(x));
      if (available.length)
        group.push(available[Math.floor(Math.random() * available.length)]);
    }
    if (group.length !== kinds.length) continue;
    const score =
      Math.abs(target - group.reduce((a, b) => a + b.kcal, 0)) +
      Math.random() * 180 +
      group.filter((r) => prev.some((m) => r.id === m.id)).length * 230;
    if (score < best) {
      best = score;
      final = group.map((r, j) => ({ id: r.id, kind: kinds[j], count: 0 }));
    }
  }
  return final;
}
export function groceries(p: Plan, dates: string[], recipes: Recipe[]) {
  const needs = dates.flatMap((d) =>
    (p.days[d] || []).flatMap(
      (m) =>
        recipes
          .find((r) => r.id === m.id)
          ?.items.map((i) => ({ ...i, q: i.q * (m.count || p.people) })) || [],
    ),
  );
  const pantry = merge(p.pantry);
  return merge([...needs, ...p.extras])
    .map((i) => ({
      ...i,
      q: qty(i.q - (pantry.find((x) => key(x) === key(i))?.q || 0)),
    }))
    .filter((i) => i.q > 0);
}
// Only explicitly reviewed recipe-to-package substitutions. Never join brands across chains.
const bindings: Record<string, [string, number]> = {
  "молоко 2,5%|мл": ["1899800733", 930],
  "сахар|г": ["3133780401", 1000],
  "гречка|г": ["PASSIM Гречневая Алтайская крупа 500г", 500],
  "йогурт греческий 2%|г": ["Йогурт Греческий Томское молоко 2% 260г ПЭТ", 260],
  "масло сливочное 72,5%|г": ["Масло Алтайская Буренка 72,5%, 180 г", 180],
  "сыр маасдам 45%|г": ['Сыр 45% "Сыробогатов" Маасдам, 180 г', 180],
};
export function quote(item: Item, offers: Offer[], card: boolean) {
  const b = bindings[key(item)];
  if (!item.product && !b?.[1]) return;
  let best: { offer: Offer; n: number; cost: number } | undefined;
  for (const offer of offers) {
    const code = offer.sku || offer.name;
    const pack = item.product
      ? offer.id === item.product
        ? 1
        : 0
      : code === b[0]
        ? b[1]
        : key(item) === "молоко 2,5%|мл" && code === "1000035016"
          ? 930
          : key(item) === "йогурт греческий 2%|г" &&
              code === "Йогурт Греческий Томское молоко 2% 250г"
            ? 250
            : 0;
    if (!pack) continue;
    const h = offer.history[0],
      n = Math.ceil(item.q / pack);
    if (
      !h.amount ||
      ![
        "По карте",
        "По карте от 3 шт. Цена за пачку",
        "Акция на витрине. Ограничения не указаны в выборке",
      ].includes(h.rule) ||
      (!card && /карт/i.test(h.rule)) ||
      (/от 3 шт/i.test(h.rule) && n < 3)
    )
      continue;
    const cost = n * h.amount;
    if (!best || best.cost > cost) best = { offer, n, cost };
  }
  return best;
}
export function comparisons(items: Item[], offers: Offer[], card: boolean) {
  const stores = [...new Set(offers.map((o) => o.address))];
  const results = stores.map((address) => {
    const catalog = offers.filter((o) => o.address === address);
    const lines = items.map((i) => quote(i, catalog, card));
    return {
      chain: catalog[0].chain,
      address,
      lines,
      count: lines.filter(Boolean).length,
      sum: lines.reduce((s, l) => s + (l?.cost || 0), 0),
    };
  });
  return results.sort((a, b) => b.count - a.count || a.sum - b.sum);
}
type ByShop = ReturnType<typeof comparisons>[number];
// Only suggest a split if it adds coverage or reduces the price for the exact same set.
export function splitBasket(shops: ByShop[]) {
  const first = shops[0];
  if (!first) return;
  const pairs: ByShop[] = [];
  for (let a = 0; a < shops.length; a++)
    for (let b = a + 1; b < shops.length; b++) {
      const left = shops[a],
        right = shops[b];
      const lines = left.lines.map((l, i) => {
        const r = right.lines[i];
        return l && (!r || l.cost <= r.cost) ? l : r;
      });
      const count = lines.filter(Boolean).length;
      const sum = lines.reduce((s, l) => s + (l?.cost || 0), 0);
      if (
        count > first.count ||
        (count === first.count &&
          sum < first.sum &&
          first.lines.every((l, i) => !!lines[i] === !!l))
      )
        pairs.push({
          chain: "Два магазина",
          address: left.address + " и " + right.address,
          count,
          sum,
          lines,
        });
    }
  return pairs.sort((a, b) => b.count - a.count || a.sum - b.sum)[0] as
    ByShop | undefined;
}
export function perUnit(name: string, amount: number | null) {
  if (!amount || /[+×]/.test(name)) return;
  const values = [
    ...name.matchAll(/(\d+(?:[,.]\d+)?)\s*(мл|кг|г|л)(?=$|\s|[,.)])/gi),
  ];
  if (values.length !== 1) return;
  const [, n, u] = values[0];
  const unit = u.toLowerCase(),
    pack =
      Number(n.replace(",", ".")) * (unit === "кг" || unit === "л" ? 1000 : 1);
  if (!pack) return;
  return (
    cash(Math.round((amount * 1000) / pack)) +
    " за " +
    (unit.endsWith("л") ? "л" : "кг")
  );
}
export function productGroup(name: string) {
  const v = lower(name);
  if (
    /сыр|молоко |йогурт|актибио|сливки|масло |коктейль мол/.test(v) &&
    !v.startsWith("пельмени")
  )
    return "Молочные продукты";
  if (/гречневая|сахар-|приправа|соус /.test(v)) return "Бакалея";
  if (/цикорий|сок |вода питьевая/.test(v)) return "Напитки";
  if (/колбаса|карбонад|крабовые|икра |морепродукт|пельмени/.test(v))
    return "Мясо и морепродукты";
  if (/сухари|мармелад|желе |эскимо|пирожное|соломка|блинчики/.test(v))
    return "Сладости и снеки";
  return "Другое";
}
