import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Utensils,
  BookOpen,
  ShoppingBasket,
  BadgePercent,
  ChartNoAxesColumn,
  MapPin,
  UserRound,
  ChevronDown,
  CloudOff,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/inter";
import "./style.css";
import { AppContext, pages, useStore } from "./store";
import { boot } from "./api";
import { Profile, Location } from "./settings";
import { Dialog } from "./ui";
import { Menu, Catalog } from "./meals";
import { Shopping, Stats } from "./shopping";
import { Prices } from "./prices";

const icons = [
  Utensils,
  BookOpen,
  ShoppingBasket,
  BadgePercent,
  ChartNoAxesColumn,
];
function App({ initial }: { initial: Awaited<ReturnType<typeof boot>> }) {
  const s = useStore(initial);
  const { page, go, open, acc } = s;
  return (
    <AppContext.Provider value={s}>
      <header>
        <div className="container top">
          <button className="brand" onClick={() => go(0)}>
            <img alt="" src={import.meta.env.BASE_URL + "fork.svg"} />
            Вилка
          </button>
          <nav>
            {pages.map((l, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={i}
                  className={page === i ? "current" : ""}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                  <span>{l}</span>
                  <small>{i === 3 ? "Цены" : l}</small>
                </button>
              );
            })}
          </nav>
          <div className="row identity">
            <button className="city" onClick={() => open(<Location />)}>
              <MapPin />
              Омск
              <ChevronDown size={15} />
            </button>
            <button
              aria-label="Профиль"
              className="avatar"
              onClick={() => open(<Profile />)}
            >
              {acc ? acc.login.slice(0, 1).toUpperCase() : <UserRound />}
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        {(!s.online || s.cached) && (
          <div className="alert row">
            <CloudOff size={19} />
            <span>
              Без связи · сохранённый каталог{!acc ? " · гостевой план" : ""}
            </span>{" "}
            <button className="link" onClick={s.refresh}>
              Повторить
            </button>
          </div>
        )}
        {s.error && (
          <div className="alert">
            Изменения не сохранены. {s.error}{" "}
            {s.acc && (
              <button className="link" onClick={s.sync}>
                Повторить
              </button>
            )}
          </div>
        )}
        {[<Menu />, <Catalog />, <Shopping />, <Prices />, <Stats />][page]}
      </main>
      {s.modal && <Dialog>{s.modal}</Dialog>}
      {s.notice && (
        <div role="status" className="toast">
          {s.notice}
        </div>
      )}
    </AppContext.Provider>
  );
}
function Start() {
  const [initial, set] = useState<Awaited<ReturnType<typeof boot>>>(),
    [err, error] = useState("");
  useEffect(() => {
    boot()
      .then(set)
      .catch((e) => error(e.message));
  }, []);
  if (!initial)
    return (
      <div className="load">
        <img
          src={import.meta.env.BASE_URL + "fork.svg"}
          width="56"
          alt="Вилка"
        />
        {err ? (
          <>
            <p>{err}</p>
            <button className="btn" onClick={() => location.reload()}>
              Повторить
            </button>
          </>
        ) : (
          <p>Открываем меню…</p>
        )}
      </div>
    );
  return <App initial={initial} />;
}
createRoot(document.getElementById("root")!).render(<Start />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .catch(() => console.warn("Офлайн-кэш недоступен"));
