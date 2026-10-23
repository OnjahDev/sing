"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAppLocale } from "@/providers/locale-context";
import { formatMoneyCompact, parseMoneyAmount } from "@/lib/format-money";
import { formatSurfaceM2 } from "@/lib/kpi-delta";
import {
  sortSessionsForChart,
  type SessionRevenuePoint,
} from "@/lib/session-chart-order";
import { formatSessionYearLabel } from "@/lib/session-year";

export type SessionRevenueBarColors = {
  vas: string;
  nonVas: string;
  surface: string;
};

export type ExhibitorSessionRevenueChartProps = {
  points: SessionRevenuePoint[];
  loading?: boolean;
  onBarClick?: (session: string) => void;
  barColors?: SessionRevenueBarColors;
};

type ChartRow = {
  session: string;
  sessionLabel: string;
  vas: number;
  nonVas: number;
  surface: number | null;
};

/**
 * Hauteur mini (px) d'un segment VAS non nul dans la barre empilée. Sans ce plancher,
 * un CA VAS marginal (ex. 340 € sur 30 500 € de total) rend en < 1px et devient
 * indiscernable du cas "aucun VAS" alors que la donnée existe (visible seulement au
 * survol / dans l'onglet Tableau sinon).
 */
const MIN_VAS_SEGMENT_PX = 3;

type BarShapeProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  radius?: number | [number, number, number, number];
  payload?: ChartRow;
};

function VasBarShape(props: BarShapeProps) {
  const { x = 0, y = 0, width = 0, height = 0, fill, radius, payload } = props;
  if (!payload || payload.vas <= 0 || height >= MIN_VAS_SEGMENT_PX) {
    return (
      <Rectangle x={x} y={y} width={width} height={height} fill={fill} radius={radius} />
    );
  }
  // Le bas du segment reste collé au sommet de la barre non-VAS ; on n'étire que vers le haut.
  const adjustedY = y + height - MIN_VAS_SEGMENT_PX;
  return (
    <Rectangle
      x={x}
      y={adjustedY}
      width={width}
      height={MIN_VAS_SEGMENT_PX}
      fill={fill}
      radius={radius}
    />
  );
}

function parseSurfaceSqm(value: string | null | undefined): number | null {
  if (value == null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const n = Number.parseFloat(trimmed.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function formatSurfaceAxisTick(value: number, locale: "fr" | "en"): string {
  const intlLocale = locale === "en" ? "en-GB" : "fr-FR";
  return new Intl.NumberFormat(intlLocale, {
    maximumFractionDigits: 0,
  }).format(value);
}

export function ExhibitorSessionRevenueChart({
  points,
  loading = false,
  onBarClick,
  barColors,
}: ExhibitorSessionRevenueChartProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();

  const chartData = useMemo((): ChartRow[] => {
    const sorted = sortSessionsForChart(points);
    return sorted.map((p) => ({
      session: p.session,
      sessionLabel: formatSessionYearLabel(p.session),
      vas: parseMoneyAmount(p.vasRevenueHt),
      nonVas: parseMoneyAmount(p.nonVasRevenueHt),
      surface: parseSurfaceSqm(p.standSurfaceSqm),
    }));
  }, [points]);

  const vasLabel = t("detail.lake.chartVasSeries");
  const nonVasLabel = t("detail.lake.chartNonVasSeries");
  const surfaceLabel = t("detail.lake.chartSurfaceSeries");

  if (loading && chartData.length === 0) {
    return (
      <p className="px-4 py-6 text-muted-foreground text-sm">
        {t("detail.lake.chartLoading")}
      </p>
    );
  }

  if (chartData.length === 0) {
    return (
      <p className="px-4 py-6 text-muted-foreground text-sm">
        {t("detail.lake.chartEmpty")}
      </p>
    );
  }

  const angle = chartData.length > 4 ? -35 : 0;
  const vasFill = barColors?.vas ?? "var(--chart-1)";
  const nonVasFill = barColors?.nonVas ?? "var(--chart-2)";
  const surfaceStroke = barColors?.surface ?? "var(--chart-3)";
  const hasSurfaceSeries = chartData.some((row) => row.surface != null);

  return (
    <div
      className="px-2 pb-4 pt-2"
      aria-label={t("detail.lake.chartAriaLabel")}
      role="img"
    >
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart
          data={chartData}
          margin={{ top: 8, right: hasSurfaceSeries ? 48 : 12, left: 4, bottom: angle ? 48 : 24 }}
        >
          <CartesianGrid strokeDasharray="3 3" className="stroke-border/60" />
          <XAxis
            dataKey="sessionLabel"
            tick={{ fontSize: 11 }}
            angle={angle}
            textAnchor={angle ? "end" : "middle"}
            height={angle ? 56 : 32}
            interval={0}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 11 }}
            tickFormatter={(v: number) =>
              formatMoneyCompact(v, locale)
            }
            width={72}
          />
          {hasSurfaceSeries ? (
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fontSize: 11 }}
              tickFormatter={(v: number) => formatSurfaceAxisTick(v, locale)}
              width={48}
            />
          ) : null}
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) {
                return null;
              }
              const row = payload[0]?.payload as ChartRow | undefined;
              if (!row) {
                return null;
              }
              const total = row.vas + row.nonVas;
              return (
                <div className="rounded-md border border-border bg-popover px-3 py-2 text-popover-foreground text-xs shadow-md">
                  <p className="mb-1 font-medium">{row.sessionLabel}</p>
                  <p>
                    {vasLabel}: {formatMoneyCompact(row.vas, locale)}
                  </p>
                  <p>
                    {nonVasLabel}: {formatMoneyCompact(row.nonVas, locale)}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {t("detail.lake.chartTotal")}:{" "}
                    {formatMoneyCompact(total, locale)}
                  </p>
                  {row.surface != null ? (
                    <p className="mt-1">
                      {surfaceLabel}:{" "}
                      {formatSurfaceM2(String(row.surface), locale)}
                    </p>
                  ) : null}
                </div>
              );
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
            formatter={(value) => {
              if (value === "vas") {
                return vasLabel;
              }
              if (value === "nonVas") {
                return nonVasLabel;
              }
              if (value === "surface") {
                return surfaceLabel;
              }
              return value;
            }}
          />
          <Bar
            yAxisId="left"
            dataKey="nonVas"
            name="nonVas"
            stackId="revenue"
            fill={nonVasFill}
            radius={[0, 0, 0, 0]}
            cursor={onBarClick ? "pointer" : undefined}
            onClick={(barData) => {
              const row = (barData as { payload?: ChartRow } | undefined)
                ?.payload;
              if (row?.session && onBarClick) {
                onBarClick(row.session);
              }
            }}
          />
          <Bar
            yAxisId="left"
            dataKey="vas"
            name="vas"
            stackId="revenue"
            fill={vasFill}
            radius={[2, 2, 0, 0]}
            shape={VasBarShape}
            cursor={onBarClick ? "pointer" : undefined}
            onClick={(barData) => {
              const row = (barData as { payload?: ChartRow } | undefined)
                ?.payload;
              if (row?.session && onBarClick) {
                onBarClick(row.session);
              }
            }}
          />
          {hasSurfaceSeries ? (
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="surface"
              name="surface"
              stroke={surfaceStroke}
              strokeWidth={2}
              connectNulls={false}
              dot={{ r: 3, fill: surfaceStroke, strokeWidth: 0 }}
              activeDot={{ r: 4 }}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
