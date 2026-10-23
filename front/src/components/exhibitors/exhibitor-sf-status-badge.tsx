"use client";

import { useTranslation } from "react-i18next";
import type { ExhibitorSfStatus } from "@comexposium_vas/graphql";
import { cn } from "@/lib/utils";
import { sfStatusLabel } from "./exhibitor-labels";

type ExhibitorSfStatusBadgeProps = {
  sfStatus?: ExhibitorSfStatus | null;
  className?: string;
};

const sfStatusStyles: Record<ExhibitorSfStatus, string> = {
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
  VAS_PURCHASED:
    "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  REFUSED:
    "border-red-500/35 bg-red-500/10 text-red-900 dark:text-red-200",
  WITHDRAWN:
    "border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-200",
  NA: "border-muted-foreground/30 bg-muted/60 text-muted-foreground",
};

export function ExhibitorSfStatusBadge({
  sfStatus,
  className,
}: ExhibitorSfStatusBadgeProps) {
  const { t } = useTranslation("exhibitors");

  if (sfStatus == null) {
    return (
      <span className={cn("text-muted-foreground text-xs", className)}>—</span>
    );
  }

  const label = sfStatusLabel(t, sfStatus);

  return (
    <span
      title={label}
      className={cn(
        "inline-flex max-w-[11rem] shrink-0 items-center truncate rounded-md border px-2 py-0.5 font-medium text-xs leading-none",
        sfStatusStyles[sfStatus],
        className,
      )}
    >
      {label}
    </span>
  );
}
