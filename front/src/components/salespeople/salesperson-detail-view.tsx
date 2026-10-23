"use client";

import { useState } from "react";
import { InfoIcon, MailIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { VasSalespersonQuery } from "@comexposium_vas/graphql";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
// import { SalespersonWeeklyObjectiveCard } from "@/components/salespeople/salesperson-weekly-objective-card";
import { SalespersonAssignedExhibitorsSearchBar } from "@/components/salespeople/salesperson-assigned-exhibitors-search-bar";
import { SalespersonPrioritizedAccountsSection } from "@/components/salespeople/salesperson-prioritized-accounts-section";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

const SEARCH_DEBOUNCE_MS = 320;

type SalespersonDetailViewProps = {
  salesperson: NonNullable<VasSalespersonQuery["salesperson"]>;
};

export function SalespersonDetailView({
  salesperson,
}: SalespersonDetailViewProps) {
  const { t } = useTranslation("salespeople");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);
  const countLabel = t("catalog.assignedCount", {
    count: salesperson.assignedExhibitorCount,
  });

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="font-semibold text-2xl text-foreground tracking-tight md:text-3xl">
          {salesperson.name}
        </h1>
        <HoverCard>
          <HoverCardTrigger
            type="button"
            delay={200}
            className="inline-flex shrink-0 cursor-help items-center rounded-full border-0 bg-transparent p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label={t("detail.profile.infoAria")}
          >
            <InfoIcon className="size-5" aria-hidden />
          </HoverCardTrigger>
          <HoverCardContent className="w-80" side="bottom" align="start">
            <p className="mb-3 font-semibold text-foreground">
              {t("detail.profile.title")}
            </p>
            <div className="flex flex-col gap-4">
              <div className="flex min-w-0 gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <MailIcon
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                    {t("detail.profile.email")}
                  </p>
                  <a
                    href={`mailto:${salesperson.email.trim()}`}
                    className="mt-1 block font-medium text-foreground text-sm underline-offset-4 hover:text-primary hover:underline"
                  >
                    {salesperson.email}
                  </a>
                </div>
              </div>
              <div className="min-w-0">
                <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                  {t("detail.profile.assignedCount")}
                </p>
                <p className="mt-1 font-medium text-foreground text-lg">
                  {countLabel}
                </p>
              </div>
            </div>
          </HoverCardContent>
        </HoverCard>
      </div>

      {/* Section « Objectif de la semaine » — temporairement désactivée
      <SalespersonWeeklyObjectiveCard salespersonId={salesperson.id} />
      */}

      <div className="flex w-full shrink-0 justify-center px-1">
        <SalespersonAssignedExhibitorsSearchBar
          value={search}
          onValueChange={setSearch}
        />
      </div>
      <SalespersonPrioritizedAccountsSection
        salespersonId={salesperson.id}
        search={debouncedSearch}
      />
    </div>
  );
}
