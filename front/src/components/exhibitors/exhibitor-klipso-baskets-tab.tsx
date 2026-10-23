"use client";

import { useQuery } from "@apollo/client/react";
import { ClipboardListIcon, ExternalLinkIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  KlipsoBasketExportsDocument,
  type KlipsoBasketExportsQuery,
} from "@comexposium_vas/graphql";
import { MoneyAmount } from "@/components/ui/money-amount";
import { KlipsoLogo } from "@/components/klipso-logo";
import { KlipsoProductCode } from "@/components/exhibitors/klipso-product-code";
import { buttonVariants } from "@/components/ui/button";
import { activeSessionId } from "@/lib/edition-defaults";
import { calypsoPanierUrlFromSessionBase } from "@/lib/calypso-panier-url";
import { exhibitorPlanPath } from "@/lib/commercial-action-plan-content.adapter";
import { useAppLocale } from "@/providers/locale-context";
import { useActiveSession } from "@/providers/session-context";
import { cn } from "@/lib/utils";

type KlipsoExport = KlipsoBasketExportsQuery["klipsoBasketExports"][number];

type ExhibitorKlipsoBasketsTabProps = {
  exhibitorId: string;
  calypsoDossierId?: string | null;
};

function formatExportDate(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function ExhibitorKlipsoBasketsTab({
  exhibitorId,
  calypsoDossierId,
}: ExhibitorKlipsoBasketsTabProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const { activeSession } = useActiveSession();
  const sessionId = activeSessionId();
  const { data, loading, error } = useQuery(KlipsoBasketExportsDocument, {
    variables: { sessionId, exhibitorId },
    skip: !exhibitorId,
  });
  const devisUrl = calypsoPanierUrlFromSessionBase(
    activeSession?.calypsoDossierBaseUrl,
    calypsoDossierId,
  );

  if (loading) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("detail.klipsoBaskets.loading")}
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("detail.klipsoBaskets.loadError", { message: error.message })}
      </p>
    );
  }

  const exports = data?.klipsoBasketExports ?? [];
  if (exports.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("detail.klipsoBaskets.empty")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {devisUrl ? (
        <div className="flex justify-start">
          <a
            href={devisUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("detail.klipsoBaskets.viewDevisInKlipsoAria")}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "shrink-0 gap-2",
            )}
          >
            <KlipsoLogo className="h-5 w-auto" />
            {t("detail.klipsoBaskets.viewDevisInKlipso")}
            <ExternalLinkIcon data-icon="inline-end" aria-hidden />
          </a>
        </div>
      ) : null}
      {exports.map((entry) => (
        <KlipsoBasketCard
          key={entry.id}
          entry={entry}
          exhibitorId={exhibitorId}
          locale={locale}
        />
      ))}
    </div>
  );
}

function KlipsoBasketCard({
  entry,
  exhibitorId,
  locale,
}: {
  entry: KlipsoExport;
  exhibitorId: string;
  locale: string;
}) {
  const { t } = useTranslation("exhibitors");
  const currency = entry.currency ?? "EUR";
  const linkedBrief = entry.linkedBrief;

  return (
    <article className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-foreground text-sm">
            {entry.noPanier
              ? t("detail.klipsoBaskets.basketNumber", { no: entry.noPanier })
              : t("detail.klipsoBaskets.basketUntitled")}
          </p>
          <p className="text-muted-foreground text-xs">
            {formatExportDate(entry.exportedAt, locale)}
            {entry.salespersonName ? ` · ${entry.salespersonName}` : ""}
            {entry.simulated
              ? ` · ${t("detail.klipsoBaskets.simulated")}`
              : ""}
          </p>
        </div>
        {entry.totalAmount ? (
          <MoneyAmount
            value={entry.totalAmount}
            currency={currency}
            variant="product"
            className="shrink-0 font-semibold text-foreground text-sm"
          />
        ) : null}
      </div>
      <ul className="divide-y divide-border rounded-md border">
        {entry.lines.map((line) => (
          <li
            key={`${entry.id}-${line.productId}`}
            className="flex items-start justify-between gap-3 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="font-medium text-foreground text-sm">{line.name}</p>
              <KlipsoProductCode code={line.code} />
            </div>
            <MoneyAmount
              value={line.basePrice}
              currency={line.currency}
              variant="product"
              className="shrink-0 text-sm"
            />
          </li>
        ))}
      </ul>
      {linkedBrief ? (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <Link
            to={exhibitorPlanPath(exhibitorId, linkedBrief.id)}
            aria-label={t("detail.klipsoBaskets.viewBriefAria")}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            <ClipboardListIcon data-icon="inline-start" aria-hidden />
            {t("detail.klipsoBaskets.viewBrief")}
          </Link>
        </div>
      ) : null}
    </article>
  );
}
