"use client";

import { useTranslation } from "react-i18next";
import { TargetIcon } from "lucide-react";
import { DetailSectionCard } from "@/components/ui/detail-section-card";
import { cn } from "@/lib/utils";
import {
  mockWeeklyObjective,
  weeklyCallsProgressPercent,
} from "@/lib/mock-weekly-objective";

type SalespersonWeeklyObjectiveCardProps = {
  salespersonId: string;
};

function StatPair({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: number;
  valueClassName?: string;
}) {
  return (
    <p className="whitespace-nowrap text-sm">
      <span className="text-muted-foreground">{label}</span>{" "}
      <span
        className={cn(
          "font-semibold tabular-nums text-foreground",
          valueClassName,
        )}
      >
        {value}
      </span>
    </p>
  );
}

export function SalespersonWeeklyObjectiveCard({
  salespersonId,
}: SalespersonWeeklyObjectiveCardProps) {
  const { t } = useTranslation("salespeople");
  const obj = mockWeeklyObjective(salespersonId);
  const progressPct = weeklyCallsProgressPercent(obj);

  return (
    <DetailSectionCard
      icon={TargetIcon}
      title={t("detail.weeklyObjective.title")}
      headerEnd={
        <div className="flex flex-wrap items-baseline justify-end gap-x-4 gap-y-2 sm:gap-x-5">
          <StatPair
            label={t("detail.weeklyObjective.callsTarget")}
            value={obj.callsTarget}
          />
          <StatPair
            label={t("detail.weeklyObjective.callsDone")}
            value={obj.callsDone}
          />
          <StatPair
            label={t("detail.weeklyObjective.conversions")}
            value={obj.conversions}
            valueClassName="text-green-600 dark:text-green-500"
          />
        </div>
      }
      contentClassName="px-4 py-4"
    >
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct}
        aria-label={t("detail.weeklyObjective.progressAria")}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </DetailSectionCard>
  );
}
