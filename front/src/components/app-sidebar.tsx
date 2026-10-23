"use client";

import * as React from "react";
import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
// import { ComexposiumMark } from "@/components/comexposium-mark";
import { TeamSwitcher } from "@/components/team-switcher";
// import {
//   VAS_PRODUCT_NAME,
//   VAS_PRODUCT_NAME_ATTR,
// } from "@/lib/vas-product-brand";
import { NavMain, type NavMainItem } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  // SidebarMenu,
  // SidebarMenuButton,
  // SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Building2Icon,
  LayoutGridIcon,
  PackageSearchIcon,
  SettingsIcon,
  UsersRoundIcon,
} from "lucide-react";
import { useCurrentScope } from "@/lib/use-current-scope";

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { t } = useTranslation("sidebar");
  const location = useLocation();
  const result = useCurrentScope();
  const isSales = result.state === "ready" && result.scope.role === "SALES";

  const pathname = location.pathname;

  const cockpitActive = pathname === "/" || pathname === "/cockpit";
  const myAccountsActive =
    pathname === "/exhibitors" || pathname.startsWith("/exhibitors/");
  const vasActive = pathname === "/vas" || pathname.startsWith("/vas/");
  const salespeopleActive =
    pathname === "/sales-representatives" ||
    pathname.startsWith("/sales-representatives/");
  const adminActive = pathname === "/admin";

  // const homeUrl = isSales ? "/exhibitors" : "/";

  const navMain = useMemo<NavMainItem[]>(() => {
    const items: NavMainItem[] = [];

    if (!isSales) {
      items.push({
        id: "cockpit",
        title: t("nav.cockpit"),
        url: "/",
        icon: <LayoutGridIcon />,
        isActive: cockpitActive,
      });
    }

    items.push(
      {
        id: "myAccounts",
        title: t("nav.myAccounts"),
        url: "/exhibitors",
        icon: <Building2Icon />,
        isActive: myAccountsActive,
      },
      {
        id: "vas",
        title: t("nav.vas"),
        url: "/vas",
        icon: <PackageSearchIcon />,
        isActive: vasActive,
      },
    );

    if (!isSales) {
      items.push(
        {
          id: "salespeople",
          title: t("nav.salespeople"),
          url: "/sales-representatives",
          icon: <UsersRoundIcon />,
          isActive: salespeopleActive,
        },
        {
          id: "admin",
          title: t("nav.admin"),
          url: "/admin",
          icon: <SettingsIcon />,
          isActive: adminActive,
        },
      );
    }

    return items;
  }, [
    t,
    isSales,
    cockpitActive,
    myAccountsActive,
    vasActive,
    salespeopleActive,
    adminActive,
  ]);

  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader>
        <TeamSwitcher />
        {/*
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to={homeUrl} />}>
              <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-background p-0.5 ring-1 ring-sidebar-border">
                <ComexposiumMark
                  className="size-7 object-contain"
                  alt=""
                  aria-hidden
                />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{t("brand.title")}</span>
                <span {...VAS_PRODUCT_NAME_ATTR} className="truncate text-xs">
                  {VAS_PRODUCT_NAME}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        */}
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
