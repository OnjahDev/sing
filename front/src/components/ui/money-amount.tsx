"use client";

import { useFormatMoney } from "@/hooks/use-format-money";
import type { MoneyVariant } from "@/lib/format-money";
import { cn } from "@/lib/utils";

export type MoneyAmountProps = {
  value: string | number | null | undefined;
  variant?: MoneyVariant;
  currency?: string;
  className?: string;
  title?: string;
  empty?: string;
};

export function MoneyAmount({
  value,
  variant = "integer",
  currency,
  className,
  title,
  empty,
}: MoneyAmountProps) {
  const { format } = useFormatMoney();
  const label = format({ value, variant, currency, empty });

  return (
    <span className={cn("tabular-nums", className)} title={title}>
      {label}
    </span>
  );
}
