"use client";

import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import type { BudgetTier } from "@comexposium_vas/graphql";
import { cn } from "@/lib/utils";

type BudgetTierBadgeProps = {
  tier: BudgetTier;
  className?: string;
};

export function BudgetTierBadge({ tier, className }: BudgetTierBadgeProps) {
  const { t } = useTranslation("exhibitors");
  const label = t(`detail.lake.budgetTier.${tier}`);
  const variant =
    tier === "HIGH"
      ? "default"
      : tier === "MEDIUM"
        ? "secondary"
        : "outline";
  return (
    <Badge variant={variant} className={cn("shrink-0 tabular-nums", className)}>
      {label}
    </Badge>
  );
}
