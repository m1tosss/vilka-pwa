import type { Database, Plan } from "./model";
export const localOnly = import.meta.env.MODE === "pages";
export type Account = { login: string; rev: number; plan: Plan | null };
export async function api<T>(
  url: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  if (localOnly) {
    if (url !== "catalog" || method !== "GET")
      throw new Error("На GitHub Pages доступен только локальный профиль.");
    const catalog = await fetch(import.meta.env.BASE_URL + "catalog.json", {
      signal: AbortSignal.timeout(10000),
    });
    if (!catalog.ok) throw new Error("Не удалось загрузить каталог");
    return catalog.json();
  }
  const res = await fetch("/api/" + url, {
    method,
    headers: { "Content-Type": "application/json", "X-Vilka": "1" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const r = await res.json().catch(() => ({}));
    throw new Error(
      typeof r.detail === "string"
        ? r.detail
        : "Проверьте введённые данные и повторите попытку",
    );
  }
  return res.json();
}
export function get<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem("vilka:" + key) || "null");
  } catch {
    return null;
  }
}
export function set(key: string, value: unknown) {
  try {
    localStorage.setItem("vilka:" + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export async function boot() {
  const [c, u] = await Promise.allSettled([
    api<Database>("catalog"),
    localOnly ? null : api<Account | null>("me"),
  ]);
  if (c.status === "fulfilled") set("catalog", c.value);
  const catalog = c.status === "fulfilled" ? c.value : get<Database>("catalog");
  if (!catalog)
    throw Error("Для первого запуска нужно подключение к интернету.");
  return {
    catalog,
    account: u.status === "fulfilled" ? u.value : null,
    cached: c.status === "rejected",
  };
}
