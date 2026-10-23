"use client";

import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { ProspectionState } from "@/lib/prospection-state";

type ProspectionStateBadgeProps = {
  state?: ProspectionState | null;
  className?: string;
};

// Palette mirrors ExhibitorSfStatusBadge (same SF picklist labels) — keep in sync
// with PROSPECTION_STATES (prospection-state).
const prospectionStateStyles: Record<ProspectionState, string> = {
  INSCRIT_ENREGISTRE:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  NOT_CONTACTED:
    "border-slate-500/30 bg-slate-500/10 text-slate-800 dark:text-slate-200",
  CONTACTED_NO_RESPONSE:
    "border-sky-500/35 bg-sky-500/10 text-sky-900 dark:text-sky-200",
  CONTACTED_NO_DECISION:
    "border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  INTEREST:
    "border-blue-500/35 bg-blue-500/10 text-blue-900 dark:text-blue-200",
  INTENTION:
    "border-indigo-500/35 bg-indigo-500/10 text-indigo-900 dark:text-indigo-200",
  OPTION:
    "border-violet-500/35 bg-violet-500/10 text-violet-900 dark:text-violet-200",
  WAITLIST:
    "border-orange-500/35 bg-orange-500/10 text-orange-900 dark:text-orange-200",
};

export function ProspectionStateBadge({
  state,
  className,
}: ProspectionStateBadgeProps) {
  const { t } = useTranslation("exhibitors");

  if (state == null) {
    return (
      <span className={cn("text-muted-foreground text-xs", className)}>—</span>
    );
  }

  const label = t(
    `prospectionState.${state}` as "prospectionState.INSCRIT_ENREGISTRE",
    { defaultValue: state },
  );

  return (
    <span
      title={label}
      className={cn(
        "inline-flex max-w-[11rem] shrink-0 items-center truncate rounded-md border px-2 py-0.5 font-medium text-xs leading-none",
        prospectionStateStyles[state],
        className,
      )}
    >
      {label}
    </span>
  );
}
