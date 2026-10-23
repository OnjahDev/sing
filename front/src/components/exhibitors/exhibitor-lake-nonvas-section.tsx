"use client";

import { useState } from "react";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import type { VasExhibitorQuery } from "@comexposium_vas/graphql";
import { ExhibitorCurrentEditionNonVasDocument } from "@comexposium_vas/graphql";
import { MoneyAmount } from "@/components/ui/money-amount";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ExhibitorSessionLineItemsTable } from "@/components/exhibitors/exhibitor-session-line-items-table";
import { KpiWithDelta } from "@/components/exhibitors/kpi-with-delta";
import { activeSessionId } from "@/lib/edition-defaults";
import { computeYoYRatio, formatSurfaceM2 } from "@/lib/kpi-delta";
import { formatMoney } from "@/lib/format-money";
import { useAppLocale } from "@/providers/locale-context";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ExhibitorLakeNonvasSectionProps = {
  exhibitorId: string;
  exhibitor: NonNullable<VasExhibitorQuery["exhibitor"]>;
  cardClassName?: string;
  embedded?: boolean;
  subsectionTitle?: string;
};

function LakeSubsectionHeader({ title }: { title: string }) {
  return (
    <p className="border-border border-b px-4 py-3 font-medium text-foreground text-sm">
      {title}
    </p>
  );
}

function DetailCollapsible({
  title,
  meta,
  open,
  onOpenChange,
  inCard = false,
  children,
}: {
  title: string;
  meta: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Intégré au bas d’une carte KPI (bordure et fond teintés teal). */
  inCard?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger
        type="button"
        className={cn(
          "flex w-full items-center justify-between gap-2 px-4 py-3 text-left font-medium text-foreground text-sm transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
          inCard
            ? "border-teal-500/20 border-t bg-teal-500/[0.03] hover:bg-teal-500/10 dark:border-teal-400/25 dark:hover:bg-teal-500/15"
            : "border-border border-t hover:bg-muted/40",
        )}
      >
        <span className="font-semibold text-xs uppercase tracking-wide">
          {title}
        </span>
        <span className="inline-flex items-center gap-2 text-muted-foreground text-xs tabular-nums">
          {meta}
          <ChevronDownIcon
            className={cn(
              "size-4 shrink-0 transition-transform duration-200",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className="p-0">{children}</CollapsibleContent>
    </Collapsible>
  );
}

export function ExhibitorLakeNonvasSection({
  exhibitorId,
  exhibitor,
  embedded = false,
  subsectionTitle,
}: ExhibitorLakeNonvasSectionProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const sessionId = activeSessionId();
  const [vasProductsOpen, setVasProductsOpen] = useState(false);
  const [nonVasProductsOpen, setNonVasProductsOpen] = useState(false);

  const { data, loading, error } = useQuery(ExhibitorCurrentEditionNonVasDocument, {
    variables: { sessionId, exhibitorId },
  });

  const block = data?.exhibitorCurrentEditionNonVas;
  const session = block?.sessionCurrent ?? null;
  const comparisonYear = exhibitor.anneeParticipationPrec ?? null;

  const caVasDelta = computeYoYRatio(exhibitor.caVas, exhibitor.caVasPrec);
  const surfaceDelta = computeYoYRatio(
    exhibitor.surfaceStandNu,
    exhibitor.surfaceStandNuPrec,
  );

  const incrementLabel = formatMoney({
    value: exhibitor.incrementVas,
    variant: "integer",
    locale,
  });

  const vasLineMeta = t("detail.lake.detailMeta", {
    count: 0,
    total: formatMoney({ value: exhibitor.caVas, variant: "integer", locale }),
  });

  const nonVasLineMeta = block
    ? t("detail.lake.detailMeta", {
        count: block.nonVasLineCount,
        total: formatMoney({
          value: block.nonVasRevenueHt,
          variant: "integer",
          locale,
        }),
      })
    : "—";

  if (error) {
    const errorNode = (
      <p className="px-4 py-3 text-destructive text-sm">
        {t("detail.lake.nonVasError", { message: error.message })}
      </p>
    );
    if (embedded) {
      return (
        <>
          {subsectionTitle ? (
            <LakeSubsectionHeader title={subsectionTitle} />
          ) : null}
          {errorNode}
        </>
      );
    }
    return errorNode;
  }

  const body = (
    <>
      {loading && !block ? (
        <div className="px-4 py-3">
          <p className="text-muted-foreground text-sm">
            {t("detail.lake.nonVasLoading")}
          </p>
        </div>
      ) : (
        <>
          {/* Groupe 1 : CA VAS hero + détail collapsible */}
          <div className="mx-4 mt-4 overflow-hidden rounded-lg border border-teal-500/25 border-l-4 border-l-teal-600 bg-teal-500/5 dark:border-teal-400/30 dark:bg-teal-500/10">
            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4">
              <div className="min-w-0">
                <p className="font-semibold text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                  {t("detail.lake.caVasEngaged")}
                </p>
                <p className="mt-1 font-bold text-2xl tabular-nums">
                  <MoneyAmount
                    value={exhibitor.caVas}
                    className="font-bold text-2xl"
                  />
                </p>
                <KpiWithDelta
                  deltaRatio={caVasDelta}
                  currentValue={exhibitor.caVas}
                  previousValue={exhibitor.caVasPrec}
                  comparisonYear={comparisonYear}
                  zeroPreviousLabelKey="detail.identityBlock.yoyNoCaVasInYear"
                  deltaOnly
                  deltaFormat="currency"
                  className="mt-1"
                />
              </div>
              <div className="border-teal-500/20 border-l pl-4 text-right">
                <p className="font-semibold text-[0.625rem] text-muted-foreground uppercase tracking-wider">
                  {t("detail.identityBlock.potentielVas")}
                </p>
                <p className="mt-1 font-bold text-teal-700 text-xl tabular-nums dark:text-teal-400">
                  {incrementLabel}
                </p>
              </div>
            </div>

            <DetailCollapsible
              title={t("detail.lake.vasDetailTitle")}
              meta={vasLineMeta}
              open={vasProductsOpen}
              onOpenChange={setVasProductsOpen}
              inCard
            >
              <ExhibitorSessionLineItemsTable
                exhibitorId={exhibitorId}
                session={session}
                vasFilter="VAS_ONLY"
                enabled={vasProductsOpen}
                flush
              />
            </DetailCollapsible>
          </div>

          {/* Groupe 2 : CA hors VAS + Surface + détail collapsible */}
          <div className="mx-4 mt-4 overflow-hidden rounded-lg border border-teal-500/25 border-l-4 border-l-teal-600 bg-teal-500/5 dark:border-teal-400/30 dark:bg-teal-500/10">
            <div className="grid grid-cols-1 sm:grid-cols-2">
              <div className="border-teal-500/20 border-b px-4 py-4 sm:border-r sm:border-b-0">
                <div className="min-w-0">
                  <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
                    {t("detail.identityBlock.caHorsVas")}
                  </p>
                  <p className="mt-1 font-semibold text-lg text-foreground">
                    <MoneyAmount
                      value={exhibitor.caHorsVas}
                      className="font-semibold text-lg"
                    />
                  </p>
                </div>
              </div>
              <div className="px-4 py-4">
                <KpiWithDelta
                  label={t("detail.lake.surfaceStand")}
                  value={
                    <span className="font-semibold text-lg tabular-nums">
                      {formatSurfaceM2(exhibitor.surfaceStandNu, locale)}
                    </span>
                  }
                  deltaRatio={surfaceDelta}
                  comparisonYear={comparisonYear}
                />
              </div>
            </div>

            <DetailCollapsible
              title={t("detail.lake.nonVasDetailTitle")}
              meta={nonVasLineMeta}
              open={nonVasProductsOpen}
              onOpenChange={setNonVasProductsOpen}
              inCard
            >
              <ExhibitorSessionLineItemsTable
                exhibitorId={exhibitorId}
                session={session}
                vasFilter="NON_VAS_ONLY"
                enabled={nonVasProductsOpen}
                flush
              />
            </DetailCollapsible>
          </div>
        </>
      )}
    </>
  );

  if (embedded) {
    return (
      <>
        {subsectionTitle ? (
          <LakeSubsectionHeader title={subsectionTitle} />
        ) : null}
        {body}
      </>
    );
  }

  return body;
}
