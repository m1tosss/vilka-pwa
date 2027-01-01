import { useState } from "react";
import { useApp } from "./store";
import {
  type Offer,
  format,
  cash,
  perUnit,
  productGroup,
  lower,
  merge,
  short,
} from "./model";
import { Empty, Stepper } from "./ui";
import {
  Search,
  ChevronRight,
  ExternalLink,
  ArrowLeftRight,
  ShoppingBasket,
  MapPin,
  Archive,
} from "lucide-react";
import { Compare } from "./shopping";

export function PriceInfo({ o }: { o: Offer }) {
  const { change, notify, p, open, mark, db } = useApp();
  const [n, set] = useState(1),
    [period, range] = useState(30);
  const h = o.history[0];
  const others = db.offers.filter(
    (x) => x.id === o.id && x.address !== o.address,
  );
  const history = o.history.filter(
    (e) =>
      new Date(h.stamp).valueOf() - new Date(e.stamp).valueOf() <
      period * 86400000,
  );
  const previous = history.slice(1).find((x) => x.amount !== null);
  const delta =
    h.amount && previous?.amount ? h.amount - previous.amount : null;
  const max = Math.max(1, ...history.map((e) => e.amount || 0));
  function add() {
    const item = { name: o.name, q: n, u: "уп", product: o.id };
    const hidden = { ...p.hidden };
    delete hidden[mark(item)];
    change({ extras: merge([...p.extras, item]), hidden });
    open(null);
    notify("Упаковки добавлены в покупки");
  }
  return (
    <div className="pad">
      <small className="row">
        <MapPin size={16} />
        Омск · {o.chain} · {o.address}
      </small>
      <h2 className="gapTop">{o.name}</h2>
      <div className="money">
        {h.amount ? cash(h.amount) : "Нет данных"}{" "}
        {h.crossed && <del>{cash(h.crossed)}</del>}
      </div>
      <p>{perUnit(o.name, h.amount)}</p>
      {delta !== null && delta !== 0 && (
        <p>
          {delta > 0 ? "Подорожало" : "Подешевело"} на {cash(Math.abs(delta))} с
          прошлой проверки.
        </p>
      )}
      <div className="row wrap">
        {h.amount && h.crossed && (
          <span className="discount">
            −{h.percent}% на витрине · разница {cash(h.crossed - h.amount)}
          </span>
        )}
        <b>{h.rule}</b>
      </div>
      <p className="notice">
        Архив · {h.stamp.slice(0, 10).split("-").reverse().join(".")} в{" "}
        {h.stamp.slice(11, 19)} по Омску. Наличие и цена на кассе не проверены.
        Зачёркнутая цена не подтверждает прошлую стоимость.
      </p>
      <a className="link" href={h.url} target="_blank" rel="noreferrer">
        Открыть источник <ExternalLink />
      </a>
      <small>
        Заново выберите Омск и адрес магазина. Витрина может запомнить другой
        филиал.
      </small>
      <h3 className="gapTop">В других филиалах сети</h3>
      {!others.length && <p>Пока нет других наблюдений для этой упаковки.</p>}
      {others.map((x) => (
        <button
          key={x.address}
          onClick={() => open(<PriceInfo key={x.address} o={x} />)}
          className="setting"
        >
          <span>
            {x.address}
            <small>
              {short(x.history[0].stamp.slice(0, 10))} в{" "}
              {x.history[0].stamp.slice(11, 16)} · {x.history[0].rule}
            </small>
          </span>
          <b>{x.history[0].amount ? cash(x.history[0].amount!) : "—"}</b>
          <ChevronRight />
        </button>
      ))}
      <h3 className="gapTop">История цен</h3>
      <div className="seg">
        {[7, 30, 90, Infinity].map((t) => (
          <button
            key={t}
            className={period === t ? "on" : ""}
            onClick={() => range(t)}
          >
            {isFinite(t) ? t + " дней" : "Всё"}
          </button>
        ))}
      </div>
      <p className="hint">
        Период до последней проверки.{" "}
        {history.filter((x) => x.amount).length < 2
          ? "Недостаточно данных для динамики."
          : history.every((e) => e.amount === h.amount)
            ? "Во всех проверках цена одинаковая."
            : ""}
      </p>
      {history.map((x) => (
        <div className="line" key={x.stamp}>
          <span>
            <a
              className="historySource"
              href={x.url}
              target="_blank"
              rel="noreferrer"
            >
              {short(x.stamp.slice(0, 10))}, {x.stamp.slice(11, 19)}{" "}
              <ExternalLink size={12} />
            </a>
            <small>
              {x.crossed && <del>{cash(x.crossed)}</del>}{" "}
              {x.percent ? "−" + x.percent + "%" : ""}
            </small>
          </span>
          <div className="bar hist">
            <i style={{ width: ((x.amount || 0) / max) * 100 + "%" }} />
          </div>
          <b>{x.amount ? cash(x.amount) : "—"}</b>
        </div>
      ))}
      {!!h.amount && (
        <>
          <div className="line">
            <strong>Упаковок</strong>
            <Stepper n={n} change={set} max={100} />
          </div>
          <button className="primary full gapTop" onClick={add}>
            <ShoppingBasket />
            Добавить в покупки
          </button>
        </>
      )}
    </div>
  );
}
export function Prices() {
  const { db, open } = useApp();
  const [q, set] = useState(""),
    [store, pick] = useState(""),
    [sale, mode] = useState(false),
    [order, sort] = useState("name");
  const [group, selectGroup] = useState("");
  const groups = [
    ...new Set(db.offers.map((o) => productGroup(o.name))),
  ].sort();
  const offers = db.offers.filter(
    (o) =>
      (!group || productGroup(o.name) === group) &&
      (!store || store === o.address) &&
      (!sale || o.history[0].percent) &&
      lower(q)
        .split(/\s+/)
        .every((term) =>
          lower(o.chain + " " + o.address + " " + o.name).includes(term),
        ),
  );
  offers.sort((a, b) =>
    order === "name"
      ? a.name.localeCompare(b.name, "ru")
      : order === "price"
        ? (a.history[0].amount ?? Infinity) - (b.history[0].amount ?? Infinity)
        : (b.history[0].percent || 0) - (a.history[0].percent || 0),
  );
  const stamp = db.offers[0].history[0].stamp.slice(0, 10);
  return (
    <>
      <div className="titleLine row between">
        <h1>Цены и акции</h1>
        <button className="primary" onClick={() => open(<Compare />)}>
          <ArrowLeftRight />
          Сравнить корзину
        </button>
      </div>
      <div className="notice row">
        <Archive size={23} />
        <div>
          <b>
            Архив Омска · последняя проверка{" "}
            {format(stamp, { year: "numeric", month: "long", day: "numeric" })}
          </b>
          <small>
            Доступны наблюдения по четырём магазинам. Текущие цены, сроки акций
            и остатки неизвестны.
          </small>
        </div>
      </div>
      <div className="fieldSearch row">
        <Search size={20} />
        <input
          aria-label="Поиск товаров"
          placeholder="Товар, магазин или улица"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="row between wrap toolRow">
        <div className="seg">
          <button className={!sale ? "on" : ""} onClick={() => mode(false)}>
            Все товары
          </button>
          <button className={sale ? "on" : ""} onClick={() => mode(true)}>
            Скидки
          </button>
        </div>
        <div className="row wrap filters">
          <select
            aria-label="Филиал"
            value={store}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Все магазины</option>
            {[...new Set(db.offers.map((o) => o.address))].map((x) => (
              <option key={x} value={x}>
                {db.offers.find((o) => o.address === x)?.chain} · {x}
              </option>
            ))}
          </select>
          <select
            aria-label="Категория"
            value={group}
            onChange={(e) => selectGroup(e.target.value)}
          >
            <option value="">Все категории</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <select
            aria-label="Сортировка"
            value={order}
            onChange={(e) => sort(e.target.value)}
          >
            <option value="name">По названию</option>
            <option value="price">Сначала дешевле</option>
            <option value="discount">По скидке</option>
          </select>
        </div>
      </div>
      <div className="panel block priceList">
        {offers.map((o) => {
          const h = o.history[0];
          return (
            <button
              className="offer"
              key={o.id + o.address}
              onClick={() => open(<PriceInfo o={o} />)}
            >
              <span
                className={
                  "shopLogo " + (o.chain === "Магнит" ? "red" : "green")
                }
              >
                {o.chain === "Магнит" ? "М" : "Я!"}
              </span>
              <div className="offerName">
                <b>{o.name}</b>
                <small>
                  {o.chain} · {o.address} · {short(h.stamp.slice(0, 10))} в{" "}
                  {h.stamp.slice(11, 16)}
                </small>
              </div>
              <div className="offerPrice">
                <strong>{h.amount ? cash(h.amount) : "Нет данных"}</strong>
                {h.crossed && (
                  <small>
                    <del>{cash(h.crossed)}</del> <em>−{h.percent}%</em>
                  </small>
                )}
                {o.sku && h.amount && <small>{h.rule}</small>}
                <small>{perUnit(o.name, h.amount)}</small>
              </div>
              <ChevronRight className="muted" size={18} />
            </button>
          );
        })}
        {!offers.length && (
          <Empty title="Нет подходящих записей">
            <p>Попробуйте другой запрос или выберите все магазины.</p>
          </Empty>
        )}
      </div>
    </>
  );
}
