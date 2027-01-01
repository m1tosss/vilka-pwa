import { useState, type FormEvent } from "react";
import {
  LogOut,
  LogIn,
  Moon,
  Sun,
  Smartphone,
  Check,
  MapPin,
  ArrowLeft,
  ChevronRight,
} from "lucide-react";
import { useApp } from "./store";
import { Stepper } from "./ui";
import { api, type Account } from "./api";
import { lower } from "./model";
export function Location() {
  const { open, db } = useApp();
  return (
    <div className="pad">
      <h2>Магазины Омска</h2>
      <p>
        В архиве только записи с проверенным адресом. Наличие на полках не
        подтверждено.
      </p>
      {[...new Set(db.offers.map((o) => o.address))].map((a) => (
        <div className="line" key={a}>
          <b>{db.offers.find((o) => o.address === a)?.chain}</b>
          {a}
        </div>
      ))}
      <h3 className="gapTop">Пока без данных</h3>
      <p>
        Пятёрочка, Лента, Ашан и Монетка. Цены для других городов не
        используются.
      </p>
      <button className="btn full" onClick={() => open(null)}>
        Понятно
      </button>
    </div>
  );
}
function Login() {
  const { switchUser, open, notify } = useApp();
  const [reg, set] = useState(false),
    [busy, toggle] = useState(false),
    [err, error] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    toggle(true);
    error("");
    const form = new FormData(e.currentTarget);
    try {
      const a = await api<Account>(reg ? "register" : "login", {
        login: form.get("login"),
        password: form.get("pass"),
      });
      switchUser(a);
      notify(reg ? "Профиль создан" : "Вы вошли в профиль");
    } catch (e) {
      error(e instanceof Error ? e.message : "Нет связи с сервером");
    } finally {
      toggle(false);
    }
  }
  return (
    <form className="pad form" onSubmit={submit}>
      <button type="button" className="link" onClick={() => open(<Profile />)}>
        <ArrowLeft />
        Профиль
      </button>
      <h2>{reg ? "Регистрация" : "Вход"}</h2>
      <p>
        {reg
          ? "Текущий гостевой план будет перенесён в аккаунт. В гостевом режиме откроется начальное меню. Используйте отдельный пароль для тестового приложения."
          : "После входа откроется сохранённый план. Гостевой список останется на этом устройстве."}
      </p>
      <label>
        Логин
        <input
          name="login"
          autoComplete="username"
          required
          minLength={3}
          maxLength={48}
          pattern="[A-Za-zА-Яа-яЁё0-9._@\-]+"
          placeholder="От 3 символов без пробелов"
        />
      </label>
      <label>
        Пароль
        <input
          name="pass"
          type="password"
          autoComplete={reg ? "new-password" : "current-password"}
          required
          minLength={10}
          maxLength={128}
          placeholder="Не меньше 10 символов"
        />
      </label>
      {err && <div className="alert">{err}</div>}
      <button disabled={busy} className="primary full">
        {reg ? "Создать аккаунт" : "Войти"}
      </button>
      <button
        type="button"
        className="link full"
        onClick={() => {
          set(!reg);
          error("");
        }}
      >
        {reg ? "Уже есть аккаунт" : "Зарегистрироваться"}
      </button>
    </form>
  );
}
const tags = ["мясо", "рыба", "молоко", "орехи", "глютен", "яйца", "соя"];
export function Profile() {
  const {
    p,
    change,
    open,
    acc,
    dark,
    theme,
    notify,
    switchUser,
    saving,
    error,
  } = useApp();
  const [n, setN] = useState(p.people),
    [exc, ex] = useState(p.exclude.filter((x) => tags.includes(x))),
    [err, fail] = useState("");
  async function signout() {
    try {
      await api("logout", {});
      switchUser(null);
      notify("Вы вышли из профиля");
    } catch {
      fail("Нет связи. Выход не выполнен.");
    }
  }
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const exclude = [
      ...new Set([
        ...exc,
        ...lower(String(f.get("filter")))
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ]),
    ];
    change({
      people: n,
      kcal: Number(f.get("kcal")),
      budget: Number(f.get("budget")),
      exclude,
    });
    open(null);
    notify("Настройки сохранены");
  }
  return (
    <div className="pad">
      <h2>Профиль</h2>
      <div className="userBox row between">
        <div>
          <b>{acc?.login || "Гостевой режим"}</b>
          <small>
            {acc
              ? saving
                ? "Сохранение…"
                : error
                  ? "Ошибка синхронизации"
                  : "Данные сохранены на сервере"
              : "Данные хранятся в этом браузере"}
          </small>
        </div>
        {acc ? (
          <button
            className="btn"
            disabled={saving || !!error}
            onClick={signout}
          >
            <LogOut />
            Выйти
          </button>
        ) : (
          <button className="btn" onClick={() => open(<Login />)}>
            <LogIn />
            Войти
          </button>
        )}
      </div>
      {err && <p className="alert">{err}</p>}
      <button className="setting" onClick={() => theme(!dark)}>
        {dark ? <Sun /> : <Moon />}
        {dark ? "Светлая" : "Тёмная"} тема
        <ChevronRight />
      </button>
      <button className="setting" onClick={() => open(<Location />)}>
        <MapPin />
        Омск
        <ChevronRight />
      </button>
      <details>
        <summary className="setting">
          <Smartphone />
          Как установить
          <ChevronRight />
        </summary>
        <p>
          Откройте приложение в Safari на iPhone и нажмите «Поделиться» → «На
          экран Домой». В Chrome на Android откройте меню ⋮ и выберите
          «Установить приложение» или «Добавить на главный экран».
        </p>
      </details>
      <form onSubmit={apply}>
        <div className="line">
          <b>Человек в семье</b>
          <Stepper n={n} change={setN} />
        </div>
        <div className="row formRow">
          <label>
            Ккал на человека
            <input
              name="kcal"
              type="number"
              min={800}
              max={6000}
              required
              defaultValue={p.kcal}
            />
          </label>
          <label>
            Бюджет на неделю, ₽
            <input
              name="budget"
              type="number"
              min={0}
              max={1000000}
              defaultValue={p.budget}
            />
          </label>
        </div>
        <h3>Исключить из подбора</h3>
        <div className="row wrap chips">
          {tags.map((t) => (
            <button
              type="button"
              aria-pressed={exc.includes(t)}
              key={t}
              className={"chip " + (exc.includes(t) ? "on" : "")}
              onClick={() =>
                ex(exc.includes(t) ? exc.filter((x) => x !== t) : [...exc, t])
              }
            >
              {exc.includes(t) && <Check size={14} />}
              {t}
            </button>
          ))}
        </div>
        <label>
          Другие ингредиенты через запятую
          <input
            name="filter"
            maxLength={140}
            defaultValue={p.exclude.filter((t) => !tags.includes(t)).join(", ")}
            placeholder="Например, банан, руккола"
          />
        </label>
        <p className="hint">
          Фильтр работает по названию ингредиентов и меткам рецепта. При
          аллергии обязательно проверьте состав продуктов. В этом закрытом тесте
          не вводите медицинские данные.
        </p>
        <button className="primary full">Сохранить настройки</button>
      </form>
    </div>
  );
}
