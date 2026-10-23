"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { KlipsoLogo } from "@/components/klipso-logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAppLocale } from "@/providers/locale-context";
import { cn } from "@/lib/utils";

type KlipsoDevisStatusBannerProps = {
  noPanier?: string | null;
  exportedAt: string;
  klipsoUrl?: string | null;
  simulated?: boolean;
  className?: string;
};

export function KlipsoDevisStatusBanner({
  noPanier,
  exportedAt,
  klipsoUrl,
  simulated = false,
  className,
}: KlipsoDevisStatusBannerProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const formattedDate = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(exportedAt));
  const href = klipsoUrl?.trim() ?? "";

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-border bg-muted/30 px-3 py-2",
        className,
      )}
    >
      <KlipsoLogo className="h-5 w-auto shrink-0" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-foreground">
          {noPanier
            ? t("detail.plan.klipsoBasketNumber", { no: noPanier })
            : t("detail.plan.klipsoBasketUntitled")}
        </p>
        <p className="text-muted-foreground text-xs">
          {t("detail.plan.klipsoCreatedAt", { date: formattedDate })}
          {simulated ? ` · ${t("detail.klipsoBaskets.simulated")}` : ""}
        </p>
      </div>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("detail.plan.klipsoViewBasketAria")}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "shrink-0",
          )}
        >
          {t("detail.plan.klipsoViewBasket")}
          <ExternalLinkIcon data-icon="inline-end" aria-hidden />
        </a>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled
          title={t("detail.klipsoBaskets.openInKlipsoUnavailable")}
          aria-label={t("detail.klipsoBaskets.openInKlipsoUnavailable")}
        >
          {t("detail.plan.klipsoViewBasket")}
          <ExternalLinkIcon data-icon="inline-end" aria-hidden />
        </Button>
      )}
    </div>
  );
}
