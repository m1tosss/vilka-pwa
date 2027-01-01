import { localOnly } from "./api";
import { useState, useSyncExternalStore } from "react";
import { Smartphone, ChevronRight, ExternalLink, Check } from "lucide-react";

interface InstallEvent extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

const embedded = window.top !== window.self;
const standalone = window.matchMedia("(display-mode: standalone)");
let installed =
  standalone.matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone;
let pending: InstallEvent | null = null;
const events = new EventTarget();
function refresh() {
  events.dispatchEvent(new Event("change"));
}
function subscribe(fn: () => void) {
  events.addEventListener("change", fn);
  return () => events.removeEventListener("change", fn);
}
if (!embedded) {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pending = event as InstallEvent;
    refresh();
  });
  window.addEventListener("appinstalled", () => {
    pending = null;
    installed = true;
    refresh();
  });
}
export function Install() {
  const state = useSyncExternalStore(subscribe, () =>
    installed ? "installed" : pending ? "ready" : "guide",
  );
  const [error, setError] = useState(false);
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  async function install() {
    if (!pending) return;
    const prompt = pending;
    pending = null;
    refresh();
    try {
      await prompt.prompt();
    } catch {
      setError(true);
    }
  }
  if (state === "installed")
    return (
      <div className="setting">
        <Check />
        Вилка установлена
      </div>
    );
  return (
    <details className="installHelp">
      <summary className="setting">
        <Smartphone />
        Установить «Вилку»
        <ChevronRight />
      </summary>
      {embedded && (
        <>
          <p>
            Для установки откройте «Вилку» отдельно в браузере телефона.
            Встроенное окно не поддерживает установку.
          </p>
          <a
            className="btn full"
            href={import.meta.env.BASE_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Открыть отдельно <ExternalLink size={16} />
          </a>
          <p className="hint">
            {localOnly
              ? "Откройте приложение в том браузере, где планируете хранить данные."
              : "Гостевой план из этого окна может остаться в нём. Для переноса сохраните план в профиле и войдите в него в приложении."}
          </p>
        </>
      )}
      {state === "ready" && (
        <button className="primary full gapTop" type="button" onClick={install}>
          Установить приложение
        </button>
      )}
      {error && (
        <p className="alert">
          Откройте меню браузера и выберите установку вручную.
        </p>
      )}
      {!android && (
        <p>
          <b>iPhone и iPad</b> · В Safari нажмите «Поделиться» → «На экран
          Домой». Если есть переключатель «Открывать как веб-приложение»,
          включите его. Нажмите «Добавить».
        </p>
      )}
      {!ios && (
        <p>
          <b>Android</b> · В Chrome нажмите ⋮ → «Добавить на главный экран» →
          «Установить». В некоторых версиях пункт называется «Установить
          приложение».
        </p>
      )}
      {!ios && !android && (
        <p>
          <b>На компьютере</b> · В Chrome или Edge выберите значок установки в
          адресной строке, если он доступен.
        </p>
      )}
      <p className="hint">
        При первом запуске нужен интернет. После загрузки гостевой план, рецепты
        и сохранённый каталог доступны без сети.
      </p>
    </details>
  );
}
