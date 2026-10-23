import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  AppLocale,
  LocaleContext,
} from "@/providers/locale-context";
import {
  APP_LOCALE_STORAGE_KEY,
  readStoredLocale,
} from "@/lib/app-locale-storage";
import i18n from "@/i18n/i18n";

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(() => readStoredLocale());

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(APP_LOCALE_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    void i18n.changeLanguage(next);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = locale === "en" ? "en" : "fr";
  }, [locale]);

  const value = useMemo(
    () => ({ locale, setLocale }),
    [locale, setLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}
