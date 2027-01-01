import { useState, type FormEvent } from "react";
import {
  Plus,
  Check,
  Trash2,
  ArrowRight,
  ChevronRight,
  PackageOpen,
  Receipt,
  ArrowLeftRight,
  Archive,
  RotateCcw,
  ChevronLeft,
} from "lucide-react";
import { useApp } from "./store";
import { Period } from "./ui";
import {
  type Item,
  key,
  cash,
  merge,
  quantity,
  format,
  lower,
  today,
  short,
  shift,
  day,
  monday,
  span,
  comparisons,
  splitBasket,
} from "./model";
import { Profile } from "./settings";

function Add({ pantry = false }: { pantry?: boolean }) {
  const { db, p, change, open, notify, mark } = useApp();
  const ingredients = merge(db.recipes.flatMap((r) => r.items));
  const [name, set] = useState(""),
    [u, unit] = useState("шт"),
    [err, error] = useState("");
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!name.trim()) return error("Введите название");
    const item = { name: name.trim(), u, q: Number(f.get("q")) };
    const bucket = pantry ? "pantry" : "extras";
    const next = merge([...p[bucket], item]);
    if (next.some((i) => i.q > 1e6) || next.length > 300)
      return error("Превышен размер списка");
    const hidden = { ...p.hidden };
    delete hidden[mark(item)];
    change({ [bucket]: next, hidden });
    open(null);
    notify(pantry ? "Запас учтён" : "Продукт добавлен");
  }
  return (
    <form className="pad form" onSubmit={add}>
      <h2>{pantry ? "Добавить запас" : "Добавить продукт"}</h2>
      <label>
        Продукт
        <input
          placeholder="Начните вводить название"
          list="items"
          value={name}
          onChange={(e) => {
            set(e.target.value);
            unit(
              ingredients.find((i) => lower(i.name) === lower(e.target.value))
                ?.u || u,
            );
          }}
          required
          maxLength={100}
        />
      </label>
      <datalist id="items">
        {ingredients.map((i) => (
          <option key={key(i)} value={i.name} />
        ))}
      </datalist>
      <div className="row formRow">
        <label>
          Количество
          <input
            name="q"
            type="number"
            step={u === "шт" || u === "уп" ? 1 : 0.1}
            defaultValue={1}
            min={u === "шт" || u === "уп" ? 1 : 0.1}
            max={1000000}
            required
          />
        </label>
        <label>
          Единица
          <select value={u} onChange={(e) => unit(e.target.value)}>
            {["шт", "г", "мл", "уп"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <small>
        {pantry
          ? "Совпадающие название и единица измерения уменьшат количество к покупке."
          : "Ручные позиции остаются в списке при смене дат, пока вы их не удалите."}
      </small>
      {err && <p className="alert">{err}</p>}
      <button className="primary full gapTop">Добавить</button>
    </form>
  );
}
function EditItem({ i }: { i: Item }) {
  const { p, change, open, notify, mark } = useApp();
  const k = key(i),
    costId = mark(i) + "#" + i.q;
  const extra = p.extras.find((x) => key(x) === k);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = String(new FormData(e.currentTarget).get("cost"));
    const costs = { ...p.costs };
    if (v) costs[costId] = Math.round(Number(v) * 100);
    else delete costs[costId];
    change({ costs });
    open(null);
    notify("Стоимость обновлена");
  }
  return (
    <div className="pad">
      <h2>{i.name}</h2>
      <p>Купить {quantity(i)}</p>
      <form onSubmit={save}>
        <label>
          Моя цена за всё количество, ₽
          <input
            name="cost"
            type="number"
            step=".01"
            min=".01"
            max="1000000"
            defaultValue={p.costs[costId] ? p.costs[costId] / 100 : ""}
            placeholder="Не задана"
          />
        </label>
        <p className="hint">
          Это ваша оценка для списка. В цены магазинов она не попадёт. Для
          сброса оставьте поле пустым.
        </p>
        <button className="primary full">Сохранить</button>
      </form>
      <button
        className="setting"
        onClick={() => {
          change({ pantry: merge([...p.pantry, i]) });
          open(null);
          notify("Перенесено в запасы");
        }}
      >
        <PackageOpen />
        Уже есть дома
        <ChevronRight />
      </button>
      {extra && (
        <button
          className="setting danger"
          onClick={() => {
            change({ extras: p.extras.filter((x) => key(x) !== k) });
            open(null);
          }}
        >
          <Trash2 />
          Удалить ручную позицию ({quantity(extra)})
        </button>
      )}
      <button
        className="setting danger"
        onClick={() => {
          change({ hidden: { ...p.hidden, [mark(i)]: i.q } });
          open(null);
          notify("Скрыто до изменения количества");
        }}
      >
        <Trash2 />
        Убрать из списка
      </button>
    </div>
  );
}
export function Compare() {
  const { visible, p, db, go, mark } = useApp();
  const [card, allow] = useState(true);
  const items = visible.filter((i) => p.done[mark(i)] !== i.q);
  const single = comparisons(items, db.offers, card);
  const split = splitBasket(single);
  const results = split ? [split, ...single] : single;
  const lowest = results.find((r) => r.count === items.length)?.sum;
  return (
    <div className="pad">
      <h2>Сравнение корзины</h2>
      <p>
        Омск · только оставшиеся покупки. Считаем целые упаковки без доставки.
        Приоритет у варианта с большим числом найденных цен.
      </p>
      <div className="notice">
        Последняя проверка архива ·{" "}
        {format(db.offers[0].history[0].stamp.slice(0, 10), {
          day: "numeric",
          month: "long",
          year: "numeric",
        })}
        . Сравнение справочное. Наличие и действие акций сейчас неизвестны.
      </div>
      <label className="checkLine">
        <input
          type="checkbox"
          checked={card}
          onChange={(e) => allow(e.target.checked)}
        />
        Учитывать цены по карте «Магнита»
      </label>
      {!items.length ? (
        <p>Нет оставшихся покупок.</p>
      ) : (
        results.map((r) => (
          <details key={r.address} className="storeLine">
            <summary>
              <div>
                <b>
                  {r.chain} · {r.address}
                </b>
                <small>
                  {r.count} из {items.length} позиций{" "}
                  {r.count !== items.length
                    ? "· неполная сумма"
                    : lowest && r.sum > lowest
                      ? "· дороже на " + cash(r.sum - lowest)
                      : "· весь список"}
                </small>
              </div>
              <b>{r.count ? cash(r.sum) : "—"}</b>
              <ChevronRight size={17} />
            </summary>
            {r.lines
              .map((l, i) => ({ l, i }))
              .sort((a, b) => Number(!!b.l) - Number(!!a.l))
              .map(({ l, i }) => (
                <div className="line" key={i}>
                  <div>
                    {items[i].name}
                    <small>
                      {l
                        ? (r === split
                            ? l.offer.chain + " · " + l.offer.address + " · "
                            : "") +
                          l.n +
                          " уп. × " +
                          cash(l.offer.history[0].amount!) +
                          " · " +
                          l.offer.name +
                          " · " +
                          l.offer.history[0].rule +
                          " · " +
                          short(l.offer.history[0].stamp.slice(0, 10)) +
                          " в " +
                          l.offer.history[0].stamp.slice(11, 16)
                        : "Нет подходящей цены"}
                    </small>
                  </div>
                  <strong>{l ? cash(l.cost) : "—"}</strong>
                </div>
              ))}
          </details>
        ))
      )}
      <p className="hint">
        Зачёркнутую сумму не используем как обычную цену. Позиции без
        проверенной фасовки и условий не входят в итог. Для других сетей Омска
        выгрузок пока нет.
      </p>
      <button className="btn full" onClick={() => go(3)}>
        Архив цен
        <ArrowRight />
      </button>
    </div>
  );
}
export function Shopping() {
  const { p, list, visible, change, open, go, mark } = useApp();
  const [stock, tab] = useState(false);
  const checked = visible.filter((i) => p.done[mark(i)] === i.q).length;
  const cost = (i: Item) => p.costs[mark(i) + "#" + i.q] || 0;
  const priced = visible.filter(cost);
  const total = priced.reduce((s, i) => s + cost(i), 0);
  const reset = (values: Record<string, number>) => {
    const keep = { ...values };
    for (const item of list) delete keep[mark(item)];
    return keep;
  };
  const hideCount = list.length - visible.length;
  return (
    <>
      <div className="titleLine row between">
        <h1>Покупки</h1>
        <button
          className="primary"
          onClick={() => open(<Add pantry={stock} />)}
        >
          <Plus />
          Добавить
        </button>
      </div>
      <div className="row between wrap toolRow">
        <div className="seg">
          <button className={!stock ? "on" : ""} onClick={() => tab(false)}>
            Список
          </button>
          <button className={stock ? "on" : ""} onClick={() => tab(true)}>
            Дома · {p.pantry.length}
          </button>
        </div>
        {!stock && <Period />}
      </div>
      {stock ? (
        <section className="panel block">
          <h2>Запасы дома</h2>
          <p>
            Указанное количество вычитается один раз из выбранного периода.
            Удалите запас, когда он закончится.
          </p>
          {p.pantry.map((i, j) => (
            <div key={j} className="line">
              <b>{i.name}</b>
              <div className="row">
                {quantity(i)}
                <button
                  className="icon"
                  aria-label="Убрать запас"
                  onClick={() =>
                    change({ pantry: p.pantry.filter((_, idx) => idx !== j) })
                  }
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
          <button className="link" onClick={() => open(<Add pantry />)}>
            <Plus />
            Добавить запас
          </button>
        </section>
      ) : (
        <div className="columns">
          <section className="panel block">
            <div className="row between">
              <h2>Купить</h2>
              <small>
                Отмечено {checked} из {visible.length}
              </small>
            </div>
            <div className="bar progress">
              <i
                style={{ width: (checked / (visible.length || 1)) * 100 + "%" }}
              />
            </div>
            {!visible.length && (
              <p>
                Список пуст. Выберите блюда в меню или добавьте продукты
                вручную.
              </p>
            )}
            {visible
              .slice()
              .sort(
                (i, j) =>
                  Number(p.done[mark(i)] === i.q) -
                  Number(p.done[key(j)] === j.q),
              )
              .map((i) => {
                const k = mark(i),
                  done = p.done[k] === i.q;
                return (
                  <div className={"shopItem " + (done ? "done" : "")} key={k}>
                    <button
                      className="tick"
                      aria-label={"Куплено " + i.name}
                      aria-pressed={done}
                      onClick={() =>
                        change({ done: { ...p.done, [k]: done ? 0 : i.q } })
                      }
                    >
                      {done && <Check size={17} />}
                    </button>
                    <button
                      className="row editItem"
                      onClick={() => open(<EditItem i={i} />)}
                    >
                      <span>
                        {i.name}
                        {cost(i) > 0 && <small>{cash(cost(i))}</small>}
                      </span>
                      <b>{quantity(i)}</b>
                      <ChevronRight size={17} />
                    </button>
                  </div>
                );
              })}
            <div className="row between wrap">
              {!!checked && (
                <button
                  className="link"
                  onClick={() => change({ done: reset(p.done) })}
                >
                  <RotateCcw />
                  Снять все отметки
                </button>
              )}
              {!!hideCount && (
                <button
                  className="link"
                  onClick={() => change({ hidden: reset(p.hidden) })}
                >
                  Вернуть скрытые ({hideCount})
                </button>
              )}
            </div>
          </section>
          <aside>
            <div className="panel block">
              <h3>Моя оценка</h3>
              <div className="money">{priced.length ? cash(total) : "— ₽"}</div>
              <small>
                Цены указаны для {priced.length} из {visible.length} позиций.
                Нажмите на продукт, чтобы добавить стоимость.
              </small>
              <button
                className="primary full gapTop"
                onClick={() => open(<Compare />)}
              >
                <ArrowLeftRight />
                Сравнить по архиву
              </button>
              <button
                className="link full"
                onClick={() =>
                  open(
                    <Record
                      initial={
                        checked &&
                        visible
                          .filter((i) => p.done[mark(i)] === i.q)
                          .every(cost)
                          ? visible.reduce(
                              (a, i) =>
                                a + (p.done[mark(i)] === i.q ? cost(i) : 0),
                              0,
                            )
                          : 0
                      }
                    />,
                  )
                }
              >
                <Receipt />
                Записать расход
              </button>
            </div>
            <button className="panel setting archiveLink" onClick={() => go(3)}>
              <Archive />
              Цены и акции
              <ArrowRight />
            </button>
          </aside>
        </div>
      )}
    </>
  );
}
function Record({ initial = 0 }: { initial?: number }) {
  const { p, open, change, notify } = useApp();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const expense = {
      cost: Math.round(Number(f.get("cost")) * 100),
      name: String(f.get("name")).trim() || "Продукты",
      day: String(f.get("date")),
    };
    change({ expenses: [...p.expenses, expense] });
    open(null);
    notify("Расход добавлен в статистику");
  }
  return (
    <form className="pad form" onSubmit={submit}>
      <h2>Записать расход</h2>
      <label>
        Магазин или покупка
        <input name="name" placeholder="Например, Магнит" maxLength={80} />
      </label>
      <div className="row formRow">
        <label>
          Сумма, ₽
          <input
            type="number"
            min=".01"
            max="1000000"
            step=".01"
            name="cost"
            defaultValue={initial ? initial / 100 : ""}
            required
          />
        </label>
        <label>
          Дата
          <input
            type="date"
            name="date"
            defaultValue={today()}
            max={today()}
            required
          />
        </label>
      </div>
      <button className="primary full">Сохранить расход</button>
    </form>
  );
}
export function Stats() {
  const { p, change, open, date, select } = useApp();
  const [month, mode] = useState(false);
  const first = month ? date.slice(0, 7) + "-01" : monday(date);
  const next = month ? shift(first, 32).slice(0, 7) + "-01" : shift(first, 7);
  const dates = span(
    first,
    Math.round((day(next).getTime() - day(first).getTime()) / 86400000),
  );
  const entries = p.expenses
    .map((e, i) => ({ ...e, i }))
    .filter((e) => dates.includes(e.day))
    .sort((a, b) => b.day.localeCompare(a.day));
  const spent = entries.reduce((a, b) => a + b.cost, 0);
  const sums = dates.map((d) =>
    entries.reduce((a, e) => a + (e.day === d ? e.cost : 0), 0),
  );
  const [focus, choose] = useState("");
  return (
    <>
      <div className="titleLine row between">
        <h1>Статистика</h1>
        <button className="primary" onClick={() => open(<Record />)}>
          <Plus />
          Расход
        </button>
      </div>
      <div className="toolRow row between wrap">
        <div className="seg">
          <button className={!month ? "on" : ""} onClick={() => mode(false)}>
            Неделя
          </button>
          <button className={month ? "on" : ""} onClick={() => mode(true)}>
            Месяц
          </button>
        </div>
        <div className="row">
          <button
            className="icon"
            aria-label="Назад"
            onClick={() => select(shift(first, -1))}
          >
            <ChevronLeft />
          </button>
          {short(first)} – {short(shift(next, -1))}
          <button
            className="icon"
            aria-label="Вперёд"
            onClick={() => select(next)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="columns">
        <section className="panel block">
          <h3>Потрачено на продукты</h3>
          <div className="money">{cash(spent)}</div>
          <div className="chart">
            {sums.map((v, i) => (
              <button
                key={i}
                title={dates[i] + " · " + cash(v)}
                aria-label={dates[i] + " " + cash(v)}
                className={dates[i] === focus ? "focused" : ""}
                onClick={() => choose(dates[i])}
              >
                <i
                  style={{
                    height: Math.max(
                      3,
                      Math.round((135 * v) / Math.max(1, ...sums)),
                    ),
                  }}
                />
                <small>
                  {!month || i % 5 === 0 ? Number(dates[i].slice(-2)) : ""}
                </small>
              </button>
            ))}
          </div>
          <p>
            {dates.includes(focus)
              ? format(focus) + " · " + cash(sums[dates.indexOf(focus)])
              : "Выберите день, чтобы посмотреть сумму."}
          </p>
          <h3 className="gapTop">История расходов</h3>
          {entries.length === 0 && <p>За этот период записей нет.</p>}
          {entries.map((e) => (
            <div className="line" key={e.i}>
              <div>
                {e.name}
                <small>{format(e.day)}</small>
              </div>
              <div className="row">
                <b>{cash(e.cost)}</b>
                <button
                  aria-label="Удалить расход"
                  className="icon"
                  onClick={() =>
                    open(
                      <div className="pad">
                        <h2>Удалить расход?</h2>
                        <p>
                          {e.name} · {cash(e.cost)}
                        </p>
                        <button
                          className="primary full"
                          onClick={() => {
                            change({
                              expenses: p.expenses.filter((_, j) => j !== e.i),
                            });
                            open(null);
                          }}
                        >
                          Удалить
                        </button>
                      </div>,
                    )
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          ))}
        </section>
        <aside className="panel block">
          <h3>Бюджет на неделю</h3>
          <div className="money">
            {p.budget ? cash(p.budget * 100) : "Не задан"}
          </div>
          {!month && p.budget > 0 && (
            <p>
              {spent > p.budget * 100 ? "Перерасход" : "Осталось"} ·{" "}
              {cash(Math.abs(p.budget * 100 - spent))}
            </p>
          )}
          <button className="btn full" onClick={() => open(<Profile />)}>
            Настроить бюджет
          </button>
          <p className="hint">
            Учитываются только записанные расходы. Отметки в списке не списывают
            деньги.
          </p>
        </aside>
      </div>
    </>
  );
}
