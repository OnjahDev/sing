"use client";

import { useTranslation } from "react-i18next";
import { InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import type { AppliedViewItem } from "@/lib/prioritized-accounts-view-state";

type PrioritizedAccountsViewControlsProps = {
  items: AppliedViewItem[];
  onReset: () => void;
};

function ViewStateSection({
  title,
  entries,
}: {
  title: string;
  entries: AppliedViewItem[];
}) {
  if (entries.length === 0) {
    return null;
  }
  return (
    <div className="space-y-1.5">
      <p className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
        {title}
      </p>
      <ul className="space-y-1 text-sm">
        {entries.map((item, index) => (
          <li key={`${item.kind}-${item.columnLabel}-${index}`}>
            <span className="font-medium">{item.columnLabel}</span>
            <span className="text-muted-foreground"> : </span>
            <span>{item.valueLabel}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PrioritizedAccountsViewControls({
  items,
  onReset,
}: PrioritizedAccountsViewControlsProps) {
  const { t } = useTranslation("exhibitors");

  const sortItems = items.filter((i) => i.kind === "sort");
  const filterItems = items.filter((i) => i.kind === "filter");

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
      <HoverCard>
        <HoverCardTrigger
          type="button"
          delay={200}
          className="inline-flex cursor-help items-center gap-1 whitespace-nowrap border-0 bg-transparent p-0 font-inherit text-muted-foreground text-sm hover:text-foreground hover:underline"
        >
          <span>{t("catalog.viewState.sortAndFiltersLabel")}</span>
          <InfoIcon className="size-3.5 shrink-0 opacity-70" aria-hidden />
        </HoverCardTrigger>
        <HoverCardContent
          className="w-80 space-y-3 text-sm"
          side="bottom"
          align="end"
        >
          <ViewStateSection
            title={t("catalog.viewState.sectionSort")}
            entries={sortItems}
          />
          <ViewStateSection
            title={t("catalog.viewState.sectionFilters")}
            entries={filterItems}
          />
        </HoverCardContent>
      </HoverCard>
      <Button
        type="button"
        variant="outline"
        size="xs"
        onClick={onReset}
        aria-label={t("catalog.viewState.resetViewAria")}
      >
        {t("catalog.viewState.resetView")}
      </Button>
    </div>
  );
}
