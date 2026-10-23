import type { AppLocale } from "@/providers/locale-context";

export const APP_LOCALE_STORAGE_KEY = "vas-ui-locale";

export function readStoredLocale(): AppLocale {
  try {
    const raw = localStorage.getItem(APP_LOCALE_STORAGE_KEY);
    if (raw === "en" || raw === "fr") return raw;
  } catch {
    /* ignore */
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
  }
  return "fr";
}
