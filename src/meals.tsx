import { useState } from "react";
import {
  Plus,
  ArrowLeftRight,
  ChevronDown,
  UsersRound,
  Sparkles,
  Search,
  Heart,
  CalendarPlus,
  ArrowRight,
  Trash2,
  ArrowLeft,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import { useApp } from "./store";
import {
  type Recipe,
  type Meal,
  allowed,
  comparisons,
  splitBasket,
  cash,
  day,
  format,
  listKey,
  kinds,
  lower,
  monday,
  persons,
  pick,
  portions,
  quantity,
  shift,
  short,
  slots,
  span,
  today,
  word,
} from "./model";
import { DateLabel, Empty, Like, Meta, Stepper, Week, mealIcons } from "./ui";
import { Profile } from "./settings";

function saveMeal(ms: Meal[], m: Meal, index?: number) {
  const next = ms.slice();
  if (index === undefined) next.push(m);
  else next[index] = m;
  const order = [0, 1, 3, 2];
  return next.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
export function Dish({
  r,
  index,
  fromPicker = false,
  kind,
}: {
  r: Recipe;
  index?: number;
  fromPicker?: boolean;
  kind?: number;
}) {
  const { date, p, db, change, open, notify, select } = useApp();
  const ms = p.days[date] || [];
  const meal = index !== undefined && !fromPicker ? ms[index] : null;
  const [n, setN] = useState(meal?.count || p.people);
  const [d, setD] = useState(date);
  const [k, setK] = useState(kind ?? meal?.kind ?? r.types[0]);
  const [err, setErr] = useState("");
  const isAllowed = allowed(r, p.exclude);
  const stores = comparisons(
    r.items.map((i) => ({ ...i, q: i.q * n })),
    db.offers,
    true,
  );
  const total = splitBasket(stores) ?? stores[0];
  function save() {
    if (!d) return setErr("Выберите дату");
    const target = p.days[d] || [];
    if (index === undefined && target.length >= 8)
      return setErr("На этот день уже добавлено 8 блюд");
    if (!p.days[d] && Object.keys(p.days).length >= 400)
      return setErr("В плане максимум 400 дней. Очистите ненужные дни.");
    const list = saveMeal(
      target,
      { id: r.id, count: n === p.people ? 0 : n, kind: k },
      index,
    );
    change({ days: { ...p.days, [d]: list } });
    select(d);
    open(null);
    notify("Меню на " + format(d) + " сохранено");
  }
  function remove() {
    change({ days: { ...p.days, [date]: ms.filter((_, i) => i !== index) } });
    open(null);
    notify("Блюдо убрано из меню");
  }
  return (
    <>
      <div className="cover">
        <img
          src={import.meta.env.BASE_URL + "food/" + r.id + ".webp"}
          alt={r.title}
        />
        <Like id={r.id} />
      </div>
      <div className="pad">
        {fromPicker && (
          <button
            className="link"
            onClick={() => open(<Catalog picker index={index} start={k} />)}
          >
            <ArrowLeft />К выбору
          </button>
        )}
        <h2>{r.title}</h2>
        <Meta r={r} />
        <div className="macros">
          На порцию · Б {r.macros[0]} г · Ж {r.macros[1]} г · У {r.macros[2]} г
        </div>
        {!isAllowed && (
          <p className="alert">Есть исключённые продукты. Проверьте состав.</p>
        )}
        <div className="between row">
          <h3>Ингредиенты</h3>
          <div className="row">
            <small>{portions(n)}</small>
            <Stepper n={n} change={setN} />
          </div>
        </div>
        {r.items.map((i) => (
          <div key={i.name} className="line">
            <span>{i.name}</span>
            <b>{quantity({ ...i, q: i.q * n })}</b>
          </div>
        ))}
        <details className="calc">
          <summary>
            Упаковки по архиву ·{" "}
            {total?.count
              ? total.count + " из " + r.items.length + " · " + cash(total.sum)
              : "нет цен"}
          </summary>
          <p className="hint">
            Архив Омска · {portions(n)}. Считаем целые упаковки. Учитываем цены
            по карте. Наличие неизвестно. Нет цены для{" "}
            {r.items.length - (total?.count ?? 0)} из {r.items.length}.
          </p>
          {total?.lines.map(
            (l, i) =>
              l && (
                <p className="hint" key={i}>
                  {l.offer.name} · {l.n} уп. · {cash(l.cost)} · {l.offer.chain},{" "}
                  {l.offer.address} ·{" "}
                  {short(l.offer.history[0].stamp.slice(0, 10))} в{" "}
                  {l.offer.history[0].stamp.slice(11, 16)}
                </p>
              ),
          )}
        </details>
        <h3 className="gapTop">Как приготовить</h3>
        {r.steps.map((s, i) => (
          <div className="step" key={s}>
            <b>{i + 1}</b>
            <span>{s}</span>
          </div>
        ))}
        <small>
          Пищевая ценность ориентировочная. Сверяйте аллергены с составом на
          упаковке.
        </small>
        <div className="row formRow">
          {index === undefined && (
            <label>
              Дата
              <input
                type="date"
                value={d}
                onChange={(e) => setD(e.target.value)}
              />
            </label>
          )}
          <label>
            Приём пищи
            <select value={k} onChange={(e) => setK(+e.target.value)}>
              {kinds.map((x, i) => (
                <option key={i} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        </div>
        {err && <p className="alert">{err}</p>}
        <div className="dishAction">
          <button disabled={!isAllowed} className="primary full" onClick={save}>
            {meal ? <Check /> : <CalendarPlus />}
            {meal
              ? "Сохранить"
              : index !== undefined
                ? "Заменить блюдо"
                : "Добавить в меню"}
          </button>
        </div>
        {meal && (
          <button className="link danger full" onClick={remove}>
            <Trash2 />
            Убрать из меню
          </button>
        )}
      </div>
    </>
  );
}

function MealCard({
  r,
  index,
  kind,
  picker = false,
  replaceIndex,
}: {
  r: Recipe;
  index?: number;
  kind: number;
  picker?: boolean;
  replaceIndex?: number;
}) {
  const { open, date, p } = useApp();
  const Icon = mealIcons[kind];
  const count = index !== undefined ? p.days[date][index].count : 0;
  return (
    <article className="card">
      <button
        className="cardView"
        onClick={() =>
          open(
            <Dish
              r={r}
              index={picker ? replaceIndex : index}
              fromPicker={picker}
              kind={kind}
            />,
          )
        }
        aria-label={"Открыть рецепт " + r.title}
      >
        <div className="photo">
          <img
            alt=""
            src={import.meta.env.BASE_URL + "food/" + r.id + ".webp"}
            loading={index === undefined ? "lazy" : "eager"}
          />
        </div>
        <span className={"mealLabel c" + kind}>
          <Icon size={16} />
          {kinds[kind]}
        </span>
        <div className="cardText">
          <h3>{r.title}</h3>
          <Meta r={r} />
          {!!count && count !== p.people && <small>{portions(count)}</small>}
        </div>
      </button>
      <Like id={r.id} />
      {index !== undefined && (
        <button
          title="Заменить блюдо"
          aria-label={"Заменить " + r.title}
          className="swap icon"
          onClick={() => open(<Catalog picker start={kind} index={index} />)}
        >
          <ArrowLeftRight size={18} />
        </button>
      )}
    </article>
  );
}
export function Catalog({
  picker = false,
  start = -1,
  index,
}: {
  picker?: boolean;
  start?: number;
  index?: number;
}) {
  const { db, p, date, open } = useApp();
  const [kind, setKind] = useState(start),
    [q, query] = useState(""),
    [fav, favorite] = useState(false);
  const filtered = db.recipes.filter(
    (r) =>
      allowed(r, p.exclude) &&
      (!fav || p.likes.includes(r.id)) &&
      (kind < 0 || r.types.includes(kind)) &&
      lower(r.title + " " + r.items.map((i) => i.name).join(" ")).includes(
        lower(q),
      ) &&
      (index === undefined || p.days[date][index].id !== r.id),
  );
  return (
    <div className={picker ? "pad catalogPicker" : ""}>
      <div className="row between">
        <h2 className={picker ? "" : "big"}>
          {picker
            ? index === undefined
              ? "Добавить блюдо"
              : "Заменить блюдо"
            : "Рецепты"}
        </h2>
        {!picker && (
          <button
            className={"btn " + (fav ? "accent" : "")}
            onClick={() => favorite(!fav)}
          >
            <Heart />
            {fav ? "Все рецепты" : "Избранное"}
          </button>
        )}
      </div>
      <div className="fieldSearch row">
        <Search size={20} />
        <input
          aria-label="Поиск рецептов"
          placeholder="Поиск по названию или ингредиенту"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
      </div>
      <div className="row wrap chips">
        {["Все", ...kinds].map((k, i) => (
          <button
            key={k}
            className={"chip " + (i - 1 === kind ? "on" : "")}
            onClick={() => setKind(i - 1)}
          >
            {k}
          </button>
        ))}
        {picker && (
          <button
            aria-label="Избранное"
            className={"chip " + (fav ? "on" : "")}
            onClick={() => favorite(!fav)}
          >
            <Heart size={16} />
          </button>
        )}
      </div>
      {p.exclude.length > 0 && (
        <button className="link" onClick={() => open(<Profile />)}>
          <SlidersHorizontal />
          Учитываются ограничения из профиля
        </button>
      )}
      {!filtered.length ? (
        <Empty title="Нет подходящих рецептов">
          <p>Попробуйте другой запрос или измените фильтры.</p>
        </Empty>
      ) : (
        <div className="cards">
          {filtered.map((r) => (
            <MealCard
              key={r.id}
              r={r}
              kind={
                kind < 0 ? (index !== undefined ? start : r.types[0]) : kind
              }
              picker={picker}
              replaceIndex={index}
            />
          ))}
        </div>
      )}
    </div>
  );
}
function Generate() {
  const { p, db, date, select, open, change, notify } = useApp();
  const [mode, set] = useState(1),
    [start, a] = useState(date),
    [end, b] = useState(shift(date, 6)),
    [n, num] = useState(3),
    [err, error] = useState("");
  const len =
    mode === 2
      ? Math.round((day(end).getTime() - day(start).getTime()) / 86400000) + 1
      : mode === 1
        ? 7
        : 1;
  const first = mode === 2 ? start : mode === 1 ? monday(date) : date;
  function run(clear = false) {
    if (!first || !Number.isInteger(len) || len < 1 || len > 31)
      return error("Укажите период от 1 до 31 дня");
    const days = { ...p.days };
    let previous: Meal[] = days[first] || [];
    for (const d of span(first, len)) {
      const meals = clear
        ? []
        : pick(db.recipes, p.exclude, slots(n), p.kcal, previous);
      if (!meals)
        return error(
          "Не хватает рецептов с учётом исключений. Измените число приёмов пищи или настройки профиля.",
        );
      if (clear) delete days[d];
      else days[d] = meals;
      previous = meals;
    }
    if (Object.keys(days).length > 400)
      return error("В плане максимум 400 дней. Очистите ненужные дни.");
    change({ days });
    if (mode === 2) select(first);
    open(null);
    notify(clear ? "Дни очищены" : "Меню составлено");
  }
  const [confirm, ask] = useState(false);
  return (
    <div className="pad">
      <h2>Составить меню</h2>
      <p>
        Семья · {persons(p.people)}. Ориентир {p.kcal} ккал на человека. Подбор
        из доступных рецептов с учётом исключений.
      </p>
      <div className="seg">
        {["На день", "На неделю", "Период"].map((l, i) => (
          <button
            key={l}
            className={i === mode ? "on" : ""}
            onClick={() => {
              set(i);
              ask(false);
            }}
          >
            {l}
          </button>
        ))}
      </div>
      {mode === 2 ? (
        <div className="row formRow">
          <label>
            С
            <input
              type="date"
              value={start}
              onChange={(e) => a(e.target.value)}
            />
          </label>
          <label>
            По
            <input
              type="date"
              value={end}
              onChange={(e) => b(e.target.value)}
            />
          </label>
        </div>
      ) : (
        <p>
          {format(first)}
          {len > 1 ? " – " + format(shift(first, len - 1)) : ""}
        </p>
      )}
      <div className="line">
        <b>Приёмов пищи в день</b>
        <Stepper min={2} max={4} n={n} change={num} />
      </div>
      <p className="hint">
        Текущие блюда за выбранный период будут заменены. Список продуктов
        обновится автоматически.
      </p>
      {err && <p className="alert">{err}</p>}
      <button className="primary full" onClick={() => run()}>
        <Sparkles />
        Составить меню
      </button>
      <button
        className="link full danger"
        onClick={() => (confirm ? run(true) : ask(true))}
      >
        <Trash2 />
        {confirm ? "Подтвердить очистку периода" : "Очистить выбранные дни"}
      </button>
    </div>
  );
}
function Family() {
  const { p, change, open } = useApp();
  const [n, set] = useState(p.people);
  return (
    <div className="pad">
      <h2>Размер семьи</h2>
      <p>
        Пересчитаем продукты для всех дней. Блюда с отдельно заданным числом
        порций останутся без изменений.
      </p>
      <div className="line">
        <b>{persons(n)}</b>
        <Stepper n={n} change={set} />
      </div>
      <button
        className="primary full gapTop"
        onClick={() => {
          change({ people: n });
          open(null);
        }}
      >
        Применить
      </button>
    </div>
  );
}
export function Nutrition() {
  const { date, p, db, open } = useApp();
  const m = p.days[date] || [];
  const numbers = m
    .reduce(
      (sum, item) => {
        const r = db.recipes.find((x) => x.id === item.id)!;
        return sum.map(
          (s, i) =>
            s +
            ([r.kcal, ...r.macros][i] * (item.count || p.people)) / p.people,
        );
      },
      [0, 0, 0, 0],
    )
    .map(Math.round);
  const frac = Math.min(1, numbers[0] / p.kcal);
  return (
    <button
      className="panel nutrition"
      onClick={() => open(<Profile />)}
      title="Настроить цель"
    >
      <div className="row between">
        <h3>Питание за день</h3>
        <span className="subtle">На человека</span>
      </div>
      <div className="nutriBody">
        <div className="ring">
          <svg viewBox="0 0 110 110" aria-hidden="true">
            <circle cx="55" cy="55" r="48" stroke="var(--line)" />
            <circle
              cx="55"
              cy="55"
              r="48"
              stroke="var(--orange)"
              strokeLinecap="round"
              strokeDasharray={frac * 301.59 + " 302"}
              transform="rotate(-90 55 55)"
            />
          </svg>
          <div>
            <b>{numbers[0].toLocaleString("ru-RU")}</b>
            <small>из {p.kcal} ккал</small>
          </div>
        </div>
        <div className="macroBars">
          {["Белки", "Жиры", "Углеводы"].map((s, i) => (
            <div className={"macro macro" + i} key={s}>
              <div className="row between">
                <span>{s}</span>
                <b>{numbers[i + 1]} г</b>
              </div>
              <div className="bar">
                <i
                  style={{
                    width:
                      Math.min(
                        100,
                        (numbers[i + 1] /
                          (p.kcal * [0.25 / 4, 0.3 / 9, 0.45 / 4][i])) *
                          100,
                      ) + "%",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </button>
  );
}
export function Menu() {
  const { p, date, select, db, open, go, range } = useApp();
  const ms = p.days[date] || [];
  const items = groceriesForDay(p, date, db.recipes);
  return (
    <>
      <div className="titleLine row between">
        <h1>Моё меню</h1>
        <div className="row actions">
          <button className="btn family" onClick={() => open(<Family />)}>
            <UsersRound />
            {persons(p.people)}
            <ChevronDown size={16} />
          </button>
          <button className="primary" onClick={() => open(<Generate />)}>
            <Sparkles />
            Составить меню
          </button>
        </div>
      </div>
      <Week />
      <div className="dayTitle row between">
        <div className="row">
          <h2>
            <DateLabel date={date} />
          </h2>
          {date !== today() && (
            <button className="todayBtn" onClick={() => select(today())}>
              Сегодня
            </button>
          )}
        </div>
        <button className="link" onClick={() => open(<Catalog picker />)}>
          <Plus />
          Добавить блюдо
        </button>
      </div>
      {ms.length ? (
        <div className="cards menuCards">
          {ms.map((m, i) => (
            <MealCard
              key={i + "-" + m.id}
              r={db.recipes.find((r) => r.id === m.id)!}
              index={i}
              kind={m.kind}
            />
          ))}
        </div>
      ) : (
        <Empty title="День пока свободен">
          <p>Добавьте блюдо или составьте меню на весь период.</p>
          <button className="btn" onClick={() => open(<Generate />)}>
            <Sparkles />
            Подобрать блюда
          </button>
        </Empty>
      )}
      {ms.some(
        (m) =>
          !allowed(
            db.recipes.find((r) => r.id === m.id)!,
            p.exclude,
          ),
      ) && (
        <p className="alert">
          В меню есть исключённые продукты. Замените неподходящие блюда или
          заново составьте меню.
        </p>
      )}
      <div className="dash">
        <Nutrition />
        <button
          className="basketPanel panel"
          onClick={() => {
            range("day");
            go(2);
          }}
        >
          <div>
            <h3>Список покупок</h3>
            <div className="quantity">
              <b>{items.length}</b>{" "}
              {word(items.length, "продукт", "продукта", "продуктов")}{" "}
              {date === today() ? "на сегодня" : "на " + short(date)}
            </div>
            <span className="basketLink">
              К покупкам <ArrowRight size={19} />
            </span>
          </div>
          <img src={import.meta.env.BASE_URL + "bag.svg"} alt="" />
        </button>
      </div>
    </>
  );
}
import { groceries } from "./model";
function groceriesForDay(
  p: Parameters<typeof groceries>[0],
  date: string,
  r: Recipe[],
) {
  return groceries(p, [date], r).filter(
    (i) => p.hidden[listKey([date], i)] !== i.q,
  );
}
