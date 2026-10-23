import enAdmin from "@/locales/en/admin.json";
import enApp from "@/locales/en/app.json";
import enCommon from "@/locales/en/common.json";
import enExhibitors from "@/locales/en/exhibitors.json";
import enHome from "@/locales/en/home.json";
import enSalespeople from "@/locales/en/salespeople.json";
import enLogin from "@/locales/en/login.json";
import enManageSessions from "@/locales/en/manageSessions.json";
import enNavUser from "@/locales/en/nav-user.json";
import enSidebar from "@/locales/en/sidebar.json";
import enVas from "@/locales/en/vas.json";
import frAdmin from "@/locales/fr/admin.json";
import frApp from "@/locales/fr/app.json";
import frCommon from "@/locales/fr/common.json";
import frExhibitors from "@/locales/fr/exhibitors.json";
import frHome from "@/locales/fr/home.json";
import frSalespeople from "@/locales/fr/salespeople.json";
import frLogin from "@/locales/fr/login.json";
import frManageSessions from "@/locales/fr/manageSessions.json";
import frNavUser from "@/locales/fr/nav-user.json";
import frSidebar from "@/locales/fr/sidebar.json";
import frVas from "@/locales/fr/vas.json";

export const resources = {
  fr: {
    common: frCommon,
    navUser: frNavUser,
    sidebar: frSidebar,
    app: frApp,
    home: frHome,
    admin: frAdmin,
    login: frLogin,
    vas: frVas,
    exhibitors: frExhibitors,
    salespeople: frSalespeople,
    manageSessions: frManageSessions,
  },
  en: {
    common: enCommon,
    navUser: enNavUser,
    sidebar: enSidebar,
    app: enApp,
    home: enHome,
    admin: enAdmin,
    login: enLogin,
    vas: enVas,
    exhibitors: enExhibitors,
    salespeople: enSalespeople,
    manageSessions: enManageSessions,
  },
} as const;

export type AppResources = (typeof resources)["fr"];
