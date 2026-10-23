"use client";

import { useMemo } from "react";
import {
  formatMoney,
  type FormatMoneyOptions,
  type MoneyVariant,
} from "@/lib/format-money";
import { useAppLocale } from "@/providers/locale-context";

type FormatMoneyInput = Omit<FormatMoneyOptions, "locale">;

export function useFormatMoney() {
  const { locale } = useAppLocale();

  return useMemo(
    () => ({
      locale,
      format: (opts: FormatMoneyInput) =>
        formatMoney({ ...opts, locale }),
      formatVariant: (
        value: FormatMoneyInput["value"],
        variant: MoneyVariant,
        options?: Omit<FormatMoneyInput, "value" | "variant">,
      ) => formatMoney({ value, variant, locale, ...options }),
    }),
    [locale],
  );
}
