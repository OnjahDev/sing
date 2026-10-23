"use client";

import { useTranslation } from "react-i18next";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProspectFilter } from "@/lib/prospection-state";

type ProspectScopeTabsProps = {
  value: ProspectFilter;
  onValueChange: (value: ProspectFilter) => void;
};

/**
 * Tout / Prospects / Inscrits filter — shared between the exhibitors catalog
 * and a salesperson's portfolio view, applied server-side via `prospectScope`.
 */
export function ProspectScopeTabs({
  value,
  onValueChange,
}: ProspectScopeTabsProps) {
  const { t } = useTranslation("exhibitors");

  return (
    <div className="flex shrink-0 items-center border-b px-4 py-2">
      <Tabs
        value={value}
        onValueChange={(next) => onValueChange(next as ProspectFilter)}
      >
        <TabsList className="h-8" aria-label={t("catalog.prospectionFilter.ariaLabel")}>
          <TabsTrigger value="ALL" className="h-6 px-3 text-xs">
            {t("catalog.prospectionFilter.all")}
          </TabsTrigger>
          <TabsTrigger value="PROSPECTS" className="h-6 px-3 text-xs">
            {t("catalog.prospectionFilter.prospects")}
          </TabsTrigger>
          <TabsTrigger value="INSCRITS" className="h-6 px-3 text-xs">
            {t("catalog.prospectionFilter.inscrits")}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}
