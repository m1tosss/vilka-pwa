import { useEffect, useRef, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  X,
  Sun,
  Sunrise,
  Moon,
  Apple,
  Flame,
  Clock3,
  Heart,
  CalendarDays,
} from "lucide-react";
import { useApp } from "./store";
import {
  days,
  shift,
  monday,
  span,
  day,
  today,
  format,
  short,
  type Recipe,
} from "./model";
export function Dialog({ children }: { children: ReactNode }) {
  const { open } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  useEffect(() => {
    ref.current!.scrollTop = 0;
  }, [children]);
  return (
    <dialog
      aria-label="Подробности"
      ref={ref}
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === ref.current) open(null);
      }}
    >
      <div className="dialogBody">
        <button
          className="circle close"
          aria-label="Закрыть"
          onClick={() => open(null)}
        >
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
export function Stepper({
  n,
  change,
  min = 1,
  max = 20,
}: {
  n: number;
  change: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="stepper">
      <button
        aria-label="Уменьшить"
        type="button"
        disabled={n <= min}
        onClick={() => change(n - 1)}
      >
        <Minus size={16} />
      </button>
      <strong>{n}</strong>
      <button
        type="button"
        aria-label="Увеличить"
        disabled={n >= max}
        onClick={() => change(n + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
export function Week() {
  const { date, select, p } = useApp();
  const start = monday(date);
  return (
    <div className="week">
      <button
        className="icon"
        aria-label="Предыдущая неделя"
        onClick={() => select(shift(date, -7))}
      >
        <ChevronLeft />
      </button>
      {span(start).map((d, i) => (
        <button
          key={d}
          aria-current={date === d ? "date" : undefined}
          aria-label={format(d)}
          className={
            "day " +
            (d === date ? "active " : "") +
            (d === today() ? "now " : "") +
            (p.days[d]?.length ? "planned" : "")
          }
          onClick={() => select(d)}
        >
          <span>{days[i]}</span>
          <b>{day(d).getUTCDate()}</b>
          <i />
        </button>
      ))}
      <button
        className="icon"
        aria-label="Следующая неделя"
        onClick={() => select(shift(date, 7))}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
export function Period() {
  const { date, select, scope, range, dates } = useApp();
  return (
    <div className="period row wrap">
      <div className="seg">
        <button
          className={scope === "day" ? "on" : ""}
          onClick={() => range("day")}
        >
          День
        </button>
        <button
          className={scope === "week" ? "on" : ""}
          onClick={() => range("week")}
        >
          Неделя
        </button>
      </div>
      <div className="row">
        <button
          className="icon"
          aria-label="Назад"
          onClick={() => select(shift(date, -dates.length))}
        >
          <ChevronLeft size={18} />
        </button>
        <label className="datePick row">
          <CalendarDays size={18} />
          {dates.length === 1
            ? format(date)
            : short(dates[0]) + " – " + short(dates[6])}
          <input
            type="date"
            aria-label="Дата"
            value={date}
            onChange={(e) => e.target.value && select(e.target.value)}
          />
        </label>
        <button
          className="icon"
          aria-label="Вперёд"
          onClick={() => select(shift(date, dates.length))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
export const mealIcons = [Sunrise, Sun, Moon, Apple];
export function Meta({ r }: { r: Recipe }) {
  return (
    <div className="row meta">
      <Clock3 />
      {r.minutes} мин
      <span />
      <Flame />
      {r.kcal} ккал
    </div>
  );
}
export function Like({ id }: { id: string }) {
  const { p, change, notify } = useApp();
  const on = p.likes.includes(id);
  return (
    <button
      aria-pressed={on}
      aria-label={on ? "Удалить из избранного" : "В избранное"}
      className={"circle like " + (on ? "liked" : "")}
      onClick={() => {
        change({
          likes: on ? p.likes.filter((a) => a !== id) : [...p.likes, id],
        });
        notify(on ? "Убрано из избранного" : "Рецепт добавлен в избранное");
      }}
    >
      <Heart size={20} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty panel">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export const DateLabel = ({ date }: { date: string }) => (
  <>
    {date === today()
      ? "Сегодня, "
      : date === shift(today(), 1)
        ? "Завтра, "
        : date === shift(today(), -1)
          ? "Вчера, "
          : format(date, { weekday: "long" }).replace(/^./, (c) =>
              c.toUpperCase(),
            ) + ", "}
    {format(date)}
  </>
);
