import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { readStoredLocale } from "@/lib/app-locale-storage";
import { resources } from "@/i18n/resources";

void i18n.use(initReactI18next).init({
  resources,
  lng: readStoredLocale(),
  fallbackLng: "fr",
  defaultNS: "common",
  ns: [
    "common",
    "navUser",
    "sidebar",
    "app",
    "home",
    "admin",
    "login",
    "vas",
    "exhibitors",
    "salespeople",
  ],
  interpolation: {
    escapeValue: true,
  },
  react: {
    useSuspense: false,
  },
});

export default i18n;
