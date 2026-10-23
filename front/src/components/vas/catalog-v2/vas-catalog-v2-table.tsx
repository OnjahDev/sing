"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MoneyAmount } from "@/components/ui/money-amount";
import { cn } from "@/lib/utils";
import {
  dlcUrgency,
  subFamilyAccent,
  type VasV2Family,
  type VasV2SubFamily,
} from "@/lib/vas-catalog-v2";

type VasCatalogV2TableProps = {
  families: VasV2Family[];
  subFamilies: VasV2SubFamily[];
  onOpen: (family: VasV2Family) => void;
};

const DLC_TEXT_CLASS: Record<string, string> = {
  closed: "text-muted-foreground",
  urgent: "text-destructive",
  soon: "text-amber-600 dark:text-amber-400",
  open: "text-muted-foreground",
};

export function VasCatalogV2Table({
  families,
  subFamilies,
  onOpen,
}: VasCatalogV2TableProps) {
  const { t } = useTranslation("vas");
  const accentByName = useMemo(() => {
    const map = new Map<string, string>();
    subFamilies.forEach((subFamily, index) => {
      map.set(subFamily.name, subFamily.accent ?? subFamilyAccent(index));
    });
    return map;
  }, [subFamilies]);

  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("catalog.v2.col.product")}</TableHead>
            <TableHead>{t("catalog.v2.col.subFamily")}</TableHead>
            <TableHead>{t("catalog.v2.col.formats")}</TableHead>
            <TableHead className="text-right">
              {t("catalog.v2.col.priceFrom")}
            </TableHead>
            <TableHead>{t("catalog.v2.col.dlc")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {families.map((family) => {
            const accent = accentByName.get(family.subFamily) ?? subFamilyAccent(0);
            const formatCount = family.variants.length;
            const urgency = dlcUrgency(family.earliestDlcDays);
            return (
              <TableRow
                key={family.id}
                tabIndex={0}
                onClick={() => onOpen(family)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onOpen(family);
                  }
                }}
                className="cursor-pointer"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="size-9 shrink-0 overflow-hidden rounded-md border bg-muted">
                      {family.imageUrl != null ? (
                        <img
                          src={family.imageUrl}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : null}
                    </div>
                    <span className="min-w-0">
                      <span className="block font-medium">{family.name}</span>
                      <span className="block font-mono text-muted-foreground text-xs">
                        {formatCount > 1
                          ? t("catalog.v2.formatsBadge", { count: formatCount })
                          : family.variants[0]?.code}
                      </span>
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5 text-sm">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: accent }}
                      aria-hidden
                    />
                    {family.subFamily}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {formatCount > 1
                    ? t("catalog.v2.formatsBadge", { count: formatCount })
                    : t("catalog.v2.singleFormat")}
                </TableCell>
                <TableCell className="text-right">
                  <MoneyAmount
                    value={family.minPrice}
                    variant="product"
                    className="font-medium"
                  />
                  {formatCount > 1 ? (
                    <span className="text-muted-foreground"> +</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {family.earliestDlcDays != null && urgency != null ? (
                    <span className={cn("tabular-nums text-sm", DLC_TEXT_CLASS[urgency])}>
                      {t("catalog.v2.dlc.daysLeft", {
                        count: family.earliestDlcDays,
                      })}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
