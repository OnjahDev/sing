"use client";

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SparklesIcon } from "lucide-react";
import { SalespersonExhibitorsDocument } from "@comexposium_vas/graphql";
import { DetailSectionCard } from "@/components/ui/detail-section-card";
import { PrioritizedAccountsExportButton } from "@/components/exhibitors/prioritized-accounts-export-button";
import { PrioritizedAccountsViewControls } from "@/components/exhibitors/prioritized-accounts-view-controls";
import { ProspectScopeTabs } from "@/components/exhibitors/prospect-scope-tabs";
import { SalespersonPrioritizedAccountsList } from "@/components/salespeople/salesperson-prioritized-accounts-list";
import type { ExhibitorTableFilterState } from "@/lib/exhibitor-table-filter";
import { toGraphqlFilter } from "@/lib/exhibitor-table-filter";
import { activeSessionId } from "@/lib/edition-defaults";
import type { ExhibitorTableSortState } from "@/lib/exhibitor-table-sort";
import type { ProspectFilter } from "@/lib/prospection-state";
import {
  buildPrioritizedAccountsViewSummary,
  hasPrioritizedAccountsCustomView,
} from "@/lib/prioritized-accounts-view-state";
import { useAppLocale } from "@/providers/locale-context";

type SalespersonPrioritizedAccountsSectionProps = {
  salespersonId: string;
  search: string;
};

export function SalespersonPrioritizedAccountsSection({
  salespersonId,
  search,
}: SalespersonPrioritizedAccountsSectionProps) {
  const { t: tSp } = useTranslation("salespeople");
  const { t: tEx } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const [sort, setSort] = useState<ExhibitorTableSortState>(null);
  const [filter, setFilter] = useState<ExhibitorTableFilterState>(null);
  // Tout / Prospects / Inscrits filter — applied server-side via `prospectScope`.
  const [prospectFilter, setProspectFilter] = useState<ProspectFilter>("ALL");

  const viewItems = useMemo(
    () =>
      buildPrioritizedAccountsViewSummary({
        sort,
        filter,
        tSp,
        tEx,
        locale,
      }),
    [sort, filter, tSp, tEx, locale],
  );

  const showViewControls = hasPrioritizedAccountsCustomView(sort, filter);
  const exportFilename = `portefeuille-${salespersonId}-${new Date().toISOString().slice(0, 10)}.csv`;
  const exportVariables = useMemo(
    () => ({
      sessionId: activeSessionId(),
      salespersonId,
      search: search.trim() || null,
      sort,
      filter: {
        ...toGraphqlFilter(filter),
        // Server-side prospect/inscrit scope; `ALL` → no filter (kept null).
        prospectScope: prospectFilter === "ALL" ? null : prospectFilter,
      },
    }),
    [salespersonId, search, sort, filter, prospectFilter],
  );

  return (
    <DetailSectionCard
      icon={SparklesIcon}
      title={tSp("detail.prioritizedAccounts.sectionTitle")}
      headerEnd={
        <div className="flex shrink-0 items-center gap-2">
          {showViewControls ? (
            <PrioritizedAccountsViewControls
              items={viewItems}
              onReset={() => {
                setSort(null);
                setFilter(null);
              }}
            />
          ) : null}
          <PrioritizedAccountsExportButton
            queryDocument={SalespersonExhibitorsDocument}
            variables={exportVariables}
            connectionKey="salespersonExhibitors"
            filename={exportFilename}
          />
        </div>
      }
      cardClassName="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      contentClassName="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-0"
    >
      <ProspectScopeTabs value={prospectFilter} onValueChange={setProspectFilter} />
      <SalespersonPrioritizedAccountsList
        salespersonId={salespersonId}
        search={search}
        sort={sort}
        filter={filter}
        prospectFilter={prospectFilter}
        onSortChange={setSort}
        onFilterChange={setFilter}
      />
    </DetailSectionCard>
  );
}
