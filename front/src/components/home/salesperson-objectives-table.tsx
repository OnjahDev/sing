"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { SalespersonCommercialObjectivesQuery } from "@comexposium_vas/graphql";
import { SalespersonAvatar } from "@/components/salespeople/salesperson-avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useFormatMoney } from "@/hooks/use-format-money";
import {
  parseAmount,
  progressPercent,
  type SalespersonObjectiveHoverId,
} from "@/lib/salesperson-objective-colors";
import { getSalespersonAvatarColor } from "@/lib/salesperson-avatar-color";
import { cn } from "@/lib/utils";

type SalespersonObjective =
  SalespersonCommercialObjectivesQuery["salespersonCommercialObjectives"][number];

type SalespersonObjectivesTableProps = {
  objectives: SalespersonObjective[];
  hoveredId: SalespersonObjectiveHoverId;
  onHoverChange: (id: SalespersonObjectiveHoverId) => void;
};

const COMPACT_MONEY = "compact" as const;

export function SalespersonObjectivesTable({
  objectives,
  hoveredId,
  onHoverChange,
}: SalespersonObjectivesTableProps) {
  const { t } = useTranslation("home");
  const navigate = useNavigate();
  const { format } = useFormatMoney();
  const formatCompact = (value: string | number | null | undefined) =>
    format({ value, variant: COMPACT_MONEY });

  const colorBySalespersonId = useMemo(
    () =>
      new Map(
        objectives.map((objective) => [
          objective.salesperson.id,
          getSalespersonAvatarColor(
            objective.salesperson.id,
            objective.salesperson.email,
          ),
        ] as const),
      ),
    [objectives],
  );

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-12" />
          <TableHead>{t("commercialTarget.perSalespersonName")}</TableHead>
          <TableHead>{t("commercialTarget.perSalespersonAchieved")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {objectives.map((objective) => {
          const salesperson = objective.salesperson;
          const achieved = parseAmount(objective.revenueAchievedHt);
          const target = parseAmount(objective.revenueTargetHt);
          const pct = progressPercent(achieved, target);
          const barColor =
            colorBySalespersonId.get(salesperson.id) ?? "#64748b";
          const isHighlighted =
            hoveredId === salesperson.id || hoveredId === null;
          const isDimmed = hoveredId !== null && hoveredId !== salesperson.id;

          const openSalesperson = () => {
            navigate(`/sales-representatives/${salesperson.id}`);
          };

          return (
            <TableRow
              key={salesperson.id}
              tabIndex={0}
              role="link"
              className={cn(
                "cursor-pointer transition-colors",
                isDimmed && "opacity-40",
                isHighlighted && hoveredId === salesperson.id && "bg-muted/60",
              )}
              aria-label={t("commercialTarget.perSalespersonOpen", {
                name: salesperson.name,
              })}
              onClick={openSalesperson}
              onMouseEnter={() => onHoverChange(salesperson.id)}
              onMouseLeave={() => onHoverChange(null)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openSalesperson();
                }
              }}
            >
              <TableCell>
                <SalespersonAvatar
                  salespersonId={salesperson.id}
                  email={salesperson.email}
                />
              </TableCell>
              <TableCell className="font-medium">{salesperson.name}</TableCell>
              <TableCell>
                <div className="flex min-w-[180px] flex-col gap-1.5">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    aria-label={t("commercialTarget.perSalespersonAchievedCaption", {
                      achieved: formatCompact(achieved),
                      target: formatCompact(target),
                    })}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300 ease-out"
                      style={{ width: `${pct}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <span className="tabular-nums text-xs text-muted-foreground">
                    {t("commercialTarget.perSalespersonAchievedCaption", {
                      achieved: formatCompact(achieved),
                      target: formatCompact(target),
                    })}
                  </span>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
