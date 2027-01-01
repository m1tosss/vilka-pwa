import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { api, get, set, type Account } from "./api";
import {
  today,
  starter,
  monday,
  span,
  groceries,
  listKey,
  type Database,
  type Plan,
} from "./model";
export const pages = [
  "Меню",
  "Рецепты",
  "Покупки",
  "Цены и акции",
  "Статистика",
];
const pageFromHash = () =>
  Math.max(
    0,
    ["menu", "recipes", "shopping", "prices", "stats"].indexOf(
      location.hash.slice(1),
    ),
  );
export function useStore(initial: {
  catalog: Database;
  account: Account | null;
  cached: boolean;
}) {
  const [db, setDB] = useState(initial.catalog),
    [cached, cache] = useState(initial.cached);
  const [date, select] = useState(today),
    [page, show] = useState(pageFromHash);
  const [acc, account] = useState(initial.account);
  const [p, plan] = useState<Plan>(
    () => initial.account?.plan || get<Plan>("guest") || starter(today()),
  );
  const [modal, open] = useState<ReactNode>(null),
    [notice, note] = useState(""),
    timer = useRef(0);
  const [dark, theme] = useState(get<boolean>("dark") ?? false),
    [error, fail] = useState("");
  const [scope, range] = useState<"day" | "week">("day"),
    [saving, busy] = useState(false);
  const [online, connect] = useState(navigator.onLine);
  const accName = useRef(acc?.login);
  const rev = useRef(acc?.rev ?? 0),
    pending = useRef<Plan | null>(null),
    working = useRef(false),
    ref = useRef(p);
  const dates = scope === "day" ? [date] : span(monday(date));
  const list = groceries(p, dates, db.recipes);
  const mark = (i: Parameters<typeof listKey>[1]) => listKey(dates, i);
  const visible = list.filter((i) => p.hidden[mark(i)] !== i.q);
  const notify = (s: string) => {
    note(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => note(""), 3500);
  };
  const sync = async () => {
    if (working.current) return;
    working.current = true;
    busy(true);
    try {
      while (pending.current) {
        const value = pending.current;
        const saved = await api<{ rev: number }>(
          "plan",
          { login: accName.current, rev: rev.current, plan: value },
          "PUT",
        );
        rev.current = saved.rev;
        if (pending.current === value) pending.current = null;
      }
      fail("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Нет связи с сервером");
    } finally {
      busy(false);
      working.current = false;
    }
  };
  function change(part: Partial<Plan>) {
    const next = { ...ref.current, ...part };
    ref.current = next;
    plan(next);
    if (!acc) {
      if (!set("guest", next))
        fail("Не удаётся записать данные в память браузера.");
      return;
    }
    pending.current = next;
    void sync();
  }
  function switchUser(newAcc: Account | null) {
    account(newAcc);
    accName.current = newAcc?.login;
    rev.current = newAcc?.rev ?? 0;
    const next = newAcc?.plan || get<Plan>("guest") || starter(today());
    ref.current = next;
    plan(next);
    open(null);
    fail("");
    if (newAcc && !newAcc.plan) {
      set("guest", starter(today()));
      pending.current = next;
      void sync();
    }
  }
  async function refresh() {
    try {
      const c = await api<Database>("catalog");
      setDB(c);
      set("catalog", c);
      cache(false);
    } catch {
      cache(true);
    }
  }
  useEffect(() => {
    if (!initial.account && !get("guest")) set("guest", ref.current);
    const hash = () => {
      note("");
      show(pageFromHash());
      open(null);
      window.scrollTo(0, 0);
    };
    const on = () => {
      connect(true);
      void refresh();
      if (pending.current) void sync();
    };
    const off = () => connect(false);
    const exit = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const loop = setInterval(refresh, 300000);
    window.addEventListener("hashchange", hash);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener("beforeunload", exit);
    return () => {
      clearInterval(loop);
      window.removeEventListener("hashchange", hash);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("beforeunload", exit);
    };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    set("dark", dark);
  }, [dark]);
  function go(n: number) {
    open(null);
    location.hash = ["menu", "recipes", "shopping", "prices", "stats"][n];
    show(n);
    window.scrollTo(0, 0);
  }
  return {
    p,
    db,
    date,
    select,
    acc,
    page,
    go,
    change,
    modal,
    open,
    notice,
    notify,
    dark,
    theme,
    scope,
    range,
    dates,
    list,
    mark,
    visible,
    error,
    sync,
    saving,
    switchUser,
    cached,
    online,
    refresh,
  };
}
export const AppContext = createContext<ReturnType<typeof useStore>>(null!);
export const useApp = () => useContext(AppContext);
