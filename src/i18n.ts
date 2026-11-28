import { useSyncExternalStore } from "react";
import { RU } from "./i18n/ru";

export type Lang = "kk" | "ru";

const STORAGE_KEY = "silo-lang";

function readInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "kk" || saved === "ru") return saved;
  } catch {
    // localStorage may be unavailable (private mode / iframe)
  }
  return "kk";
}

let currentLang: Lang = typeof window === "undefined" ? "kk" : readInitialLang();
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang): void {
  if (lang === currentLang) return;
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore
  }
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

/** React hook: re-renders the component when the language changes. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => currentLang,
    () => "kk" as Lang
  );
}

/**
 * Translate a Kazakh source string. The Kazakh text itself is the key, so a
 * missing translation simply falls back to the original text.
 * Supports {placeholders}: t("Қазір {n} бос", { n: 3 }).
 */
export function t(
  key: string,
  vars?: Record<string, string | number>
): string {
  let text = currentLang === "ru" ? (RU[key] ?? key) : key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }
  return text;
}
