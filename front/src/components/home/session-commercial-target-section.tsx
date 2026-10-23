"use client";

import { useState } from "react";
import { useQuery } from "@apollo/client/react";
import { ChevronRightIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  SalespersonCommercialObjectivesDocument,
  SessionCommercialObjectiveDocument,
  SessionRevenueDocument,
} from "@comexposium_vas/graphql";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { SalespersonObjectivesTable } from "@/components/home/salesperson-objectives-table";
import { useFormatMoney } from "@/hooks/use-format-money";
import { useActiveSession } from "@/providers/session-context";
import { activeSessionId } from "@/lib/edition-defaults";
import {
  computeSessionCommercialTargetMetrics,
  progressPercentBarColorClass,
  progressPercentColorClass,
} from "@/lib/session-commercial-target";
import {
  OTHERS_SEGMENT_COLOR,
  parseAmount,
  segmentWidthPercent,
  type SalespersonObjectiveHoverId,
} from "@/lib/salesperson-objective-colors";
import { getSalespersonAvatarColor } from "@/lib/salesperson-avatar-color";
import { cn } from "@/lib/utils";

const EYEBROW_CLASS =
  "text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase";

const COMPACT_MONEY = "compact" as const;

type ProgressSegment = {
  id: string;
  label: string;
  widthPct: number;
  barColor: string;
};

export function SessionCommercialTargetSection() {
  const { t } = useTranslation("home");
  const { format } = useFormatMoney();
  const { activeSession } = useActiveSession();
  const salon = activeSession?.displayName ?? "";
  const [showPerSalesperson, setShowPerSalesperson] = useState(false);
  const [hoveredId, setHoveredId] = useState<SalespersonObjectiveHoverId>(null);
  const formatCompact = (value: string | number | null | undefined) =>
    format({ value, variant: COMPACT_MONEY });
  const sessionId = activeSessionId();

  const revenueQuery = useQuery(SessionRevenueDocument, {
    variables: { sessionId, vasOnly: true },
  });
  const objectiveQuery = useQuery(SessionCommercialObjectiveDocument, {
    variables: { sessionId },
  });
  const salespersonObjectivesQuery = useQuery(
    SalespersonCommercialObjectivesDocument,
    {
      variables: { sessionId },
      skip: !showPerSalesperson,
    },
  );

  const loading = revenueQuery.loading || objectiveQuery.loading;
  const currentHt = revenueQuery.data?.sessionRevenue?.revenueHt;
  const targetHt = objectiveQuery.data?.sessionCommercialObjective?.revenueTargetHt;
  const objectives = (
    salespersonObjectivesQuery.data?.salespersonCommercialObjectives ?? []
  ).filter((objective) => parseAmount(objective.revenueTargetHt) > 0);

  const metrics = computeSessionCommercialTargetMetrics({
    currentHt: loading ? undefined : currentHt,
    targetHt: loading ? undefined : targetHt,
  });

  const progressPct = metrics.progressPercent ?? 0;
  const globalTarget = metrics.targetHt ?? 0;
  const currentAmount = parseAmount(currentHt);

  // Computed inline (no manual memo): not a hook dependency, and the React
  // Compiler memoizes the component automatically.
  const segments: ProgressSegment[] = ((): ProgressSegment[] => {
    if (globalTarget <= 0 || objectives.length === 0) {
      return [];
    }

    const featuredTotal = objectives.reduce(
      (sum, objective) => sum + parseAmount(objective.revenueAchievedHt),
      0,
    );
    const othersAmount = Math.max(0, currentAmount - featuredTotal);

    const salespersonSegments: ProgressSegment[] = objectives.flatMap(
      (objective) => {
        const sp = objective.salesperson;
        if (!sp?.id || !sp.name) {
          return [];
        }
        return [
          {
            id: sp.id,
            label: sp.name,
            widthPct: segmentWidthPercent(
              parseAmount(objective.revenueAchievedHt),
              globalTarget,
            ),
            barColor: getSalespersonAvatarColor(sp.id, sp.email),
          },
        ];
      },
    );

    const allSegments: ProgressSegment[] =
      othersAmount > 0
        ? [
            ...salespersonSegments,
            {
              id: "others",
              label: t("commercialTarget.segmentOthers"),
              widthPct: segmentWidthPercent(othersAmount, globalTarget),
              barColor: OTHERS_SEGMENT_COLOR,
            },
          ]
        : salespersonSegments;

    return allSegments.filter((segment) => segment.widthPct > 0);
  })();

  const showSegmentedBar =
    showPerSalesperson && segments.length > 0 && !loading;

  const barCaption =
    !loading &&
    currentHt !== undefined &&
    metrics.targetHt !== null
      ? t("commercialTarget.progressCaption", {
          current: formatCompact(currentHt),
          target: formatCompact(metrics.targetHt),
        })
      : null;

  const showCurrent = !loading && !revenueQuery.error && currentHt !== undefined;
  const showTarget =
    !loading && !objectiveQuery.error && metrics.targetHt !== null;
  const showProgress =
    !loading && metrics.progressPercent !== null;
  const showRemaining = !loading && metrics.remainingHt !== null;
  const progressColorClass = progressPercentColorClass(metrics.progressPercent);
  const progressBarColorClass = progressPercentBarColorClass(
    metrics.progressPercent,
  );

  return (
    <section aria-label={t("commercialTarget.sectionTitle", { salon })}>
      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-lg font-semibold tracking-tight">
            {t("commercialTarget.sectionTitle", { salon })}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(220px,0.6fr)] md:items-start">
            <div className="flex flex-col gap-2">
              <CardDescription className={EYEBROW_CLASS}>
                {t("commercialTarget.revenueLabel", { salon })}
              </CardDescription>
              <p className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
                {loading ? (
                  "…"
                ) : showCurrent ? (
                  <span className="tabular-nums font-heading text-3xl font-semibold tracking-tight md:text-4xl">
                    {formatCompact(currentHt)}
                  </span>
                ) : (
                  "—"
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {t("commercialTarget.targetLine")}{" "}
                {loading ? (
                  <span className="font-semibold text-foreground">…</span>
                ) : showTarget ? (
                  <span className="tabular-nums font-semibold text-foreground">
                    {formatCompact(metrics.targetHt)}
                  </span>
                ) : (
                  <span className="font-semibold text-foreground">—</span>
                )}
              </p>
            </div>
            <div className="flex flex-col gap-2 border-border md:border-l md:pl-6">
              <CardDescription className={EYEBROW_CLASS}>
                {t("commercialTarget.progressLabel")}
              </CardDescription>
              <p className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
                {loading ? (
                  "…"
                ) : showProgress ? (
                  <span
                    className={cn(
                      "tabular-nums font-heading text-3xl font-semibold tracking-tight md:text-4xl",
                      progressColorClass,
                    )}
                  >
                    {metrics.progressPercent} %
                  </span>
                ) : (
                  "—"
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                {loading ? (
                  t("commercialTarget.remainingLine", { amount: "…" })
                ) : showRemaining ? (
                  t("commercialTarget.remainingLine", {
                    amount: formatCompact(metrics.remainingHt),
                  })
                ) : (
                  t("commercialTarget.remainingLine", { amount: "—" })
                )}
              </p>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="text-muted-foreground">
                {t("commercialTarget.progressToward")}
              </span>
              {barCaption ? (
                <span className="tabular-nums text-muted-foreground">
                  {barCaption}
                </span>
              ) : null}
            </div>
            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              aria-label={t("commercialTarget.progressAria")}
            >
              {showSegmentedBar ? (
                segments.map((segment) => {
                  const isActive =
                    hoveredId === null || hoveredId === segment.id;
                  return (
                    <div
                      key={segment.id}
                      className={cn(
                        "h-full transition-[width,opacity] duration-300 ease-out first:rounded-l-full last:rounded-r-full",
                        !isActive && "opacity-40",
                      )}
                      style={{
                        width: `${segment.widthPct}%`,
                        backgroundColor: segment.barColor,
                      }}
                      aria-label={t("commercialTarget.segmentAria", {
                        label: segment.label,
                      })}
                      onMouseEnter={() =>
                        setHoveredId(
                          segment.id === "others" ? "others" : segment.id,
                        )
                      }
                      onMouseLeave={() => setHoveredId(null)}
                    />
                  );
                })
              ) : (
                <div
                  className={cn(
                    "h-full rounded-full transition-[width] duration-300 ease-out",
                    progressBarColorClass,
                    loading && "animate-pulse",
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              )}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span className="tabular-nums">{formatCompact(0)}</span>
              <span className="inline-flex items-baseline gap-1 tabular-nums">
                {t("commercialTarget.targetAxisPrefix")}
                {loading ? (
                  " …"
                ) : showTarget ? (
                  formatCompact(metrics.targetHt)
                ) : (
                  " —"
                )}
              </span>
            </div>
            <button
              type="button"
              className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              aria-expanded={showPerSalesperson}
              onClick={() => {
                setShowPerSalesperson((open) => {
                  if (open) {
                    setHoveredId(null);
                  }
                  return !open;
                });
              }}
            >
              <ChevronRightIcon
                className={cn(
                  "size-4 shrink-0 transition-transform",
                  showPerSalesperson && "rotate-90",
                )}
                aria-hidden
              />
              {t("commercialTarget.perSalespersonToggle")}
            </button>
            {showPerSalesperson ? (
              <div className="mt-3">
                {salespersonObjectivesQuery.loading ? (
                  <p className="text-sm text-muted-foreground">
                    {t("commercialTarget.perSalespersonLoading")}
                  </p>
                ) : salespersonObjectivesQuery.error ? (
                  <p className="text-destructive text-sm">
                    {t("commercialTarget.perSalespersonError", {
                      message: salespersonObjectivesQuery.error.message,
                    })}
                  </p>
                ) : objectives.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("commercialTarget.perSalespersonEmpty")}
                  </p>
                ) : (
                  <SalespersonObjectivesTable
                    objectives={objectives}
                    hoveredId={hoveredId}
                    onHoverChange={setHoveredId}
                  />
                )}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
