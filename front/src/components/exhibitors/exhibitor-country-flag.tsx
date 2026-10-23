"use client";

import type { ComponentType, SVGProps } from "react";
import * as Flags from "country-flag-icons/react/3x2";
import { useTranslation } from "react-i18next";
import { useAppLocale } from "@/providers/locale-context";
import {
  countryDisplayName,
  exhibitorCountryCode,
} from "@/lib/country-display";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type ExhibitorCountryFlagProps = {
  country?: string | null;
  affiliatedCountry?: string | null;
  className?: string;
  flagClassName?: string;
  emptyClassName?: string;
};

export function ExhibitorCountryFlag({
  country,
  affiliatedCountry,
  className,
  flagClassName,
  emptyClassName,
}: ExhibitorCountryFlagProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const code = exhibitorCountryCode(affiliatedCountry, country);

  if (!code) {
    return (
      <span
        className={cn(
          "text-muted-foreground text-sm",
          emptyClassName,
          className,
        )}
        aria-hidden
      >
        —
      </span>
    );
  }

  const Flag = Flags[code as keyof typeof Flags] as
    | ComponentType<SVGProps<SVGSVGElement>>
    | undefined;
  const label =
    countryDisplayName(code, locale) ??
    t("detail.countryUnknown", { code });

  if (!Flag) {
    return (
      <span className={cn("text-muted-foreground text-xs", className)}>
        {code}
      </span>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "inline-flex cursor-default rounded-sm",
              className,
            )}
            aria-label={label}
          />
        }
      >
        <Flag
          className={cn(
            "h-4 w-6 shrink-0 overflow-hidden rounded-sm border border-border/60 object-cover shadow-sm",
            flagClassName,
          )}
          aria-hidden
        />
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}
