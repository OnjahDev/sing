"use client";

import { useTranslation } from "react-i18next";
import { SalespersonDetailView } from "@/components/salespeople/salesperson-detail-view";
import { useCurrentScope } from "@/lib/use-current-scope";

export function SalesHomePage() {
  const { t } = useTranslation("salespeople");
  const { t: tApp } = useTranslation("app");
  const result = useCurrentScope();

  if (result.state !== "ready") {
    return (
      <p className="text-muted-foreground text-sm">{t("detail.loading")}</p>
    );
  }

  const salesperson = result.scope.user.salesperson;
  if (!salesperson) {
    return (
      <p className="text-muted-foreground text-sm">
        {tApp("salesHome.noSalespersonLinked")}
      </p>
    );
  }

  return <SalespersonDetailView salesperson={salesperson} />;
}
