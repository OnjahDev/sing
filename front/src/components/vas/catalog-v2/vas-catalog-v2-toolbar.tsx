"use client";

import { LayoutGrid, List, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFormatMoney } from "@/hooks/use-format-money";
import { cn } from "@/lib/utils";
import type { VasV2SubFamily, VasV2Sort } from "@/lib/vas-catalog-v2";

export type VasV2View = "grid" | "table";

type VasCatalogV2ToolbarProps = {
  search: string;
  onSearchChange: (value: string) => void;
  subFamilies: VasV2SubFamily[];
  selectedSubFamilies: string[];
  onToggleSubFamily: (name: string) => void;
  sort: VasV2Sort;
  onSortChange: (sort: VasV2Sort) => void;
  view: VasV2View;
  onViewChange: (view: VasV2View) => void;
  priceMin: number;
  priceMax: number;
  priceCeiling: number;
  onPriceChange: (min: number, max: number) => void;
};

const SORT_OPTIONS: VasV2Sort[] = ["dlc", "price-asc", "price-desc", "name"];
const PRICE_STEP = 50;

const RANGE_THUMB_CLASS =
  "pointer-events-none absolute inset-x-0 top-1/2 m-0 h-4 w-full -translate-y-1/2 appearance-none bg-transparent " +
  "[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:bg-background [&::-webkit-slider-thumb]:shadow-sm " +
  "[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:bg-background " +
  "focus-visible:outline-none";

export function VasCatalogV2Toolbar({
  search,
  onSearchChange,
  subFamilies,
  selectedSubFamilies,
  onToggleSubFamily,
  sort,
  onSortChange,
  view,
  onViewChange,
  priceMin,
  priceMax,
  priceCeiling,
  onPriceChange,
}: VasCatalogV2ToolbarProps) {
  const { t } = useTranslation("vas");
  const { format } = useFormatMoney();
  const selected = new Set(selectedSubFamilies);

  const handleLow = (value: number) => {
    onPriceChange(Math.min(value, priceMax), priceMax);
  };
  const handleHigh = (value: number) => {
    onPriceChange(priceMin, Math.max(value, priceMin));
  };

  const fillLeft = (priceMin / priceCeiling) * 100;
  const fillRight = 100 - (priceMax / priceCeiling) * 100;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search
            className="-translate-y-1/2 absolute top-1/2 left-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <input
            type="text"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t("catalog.v2.searchPlaceholder")}
            aria-label={t("catalog.searchAria")}
            className="h-10 w-full rounded-full border bg-card pr-4 pl-9 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </div>

        <label className="flex items-center gap-2 rounded-full border bg-card px-3 py-2 text-sm">
          <span className="text-muted-foreground text-xs">
            {t("catalog.v2.sortLabel")}
          </span>
          <select
            value={sort}
            onChange={(event) => onSortChange(event.target.value as VasV2Sort)}
            className="cursor-pointer bg-transparent font-medium text-sm outline-none"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {t(`catalog.v2.sort.${option}`)}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1 rounded-full border bg-card p-1">
          <button
            type="button"
            onClick={() => onViewChange("grid")}
            aria-pressed={view === "grid"}
            aria-label={t("catalog.v2.viewGrid")}
            className={cn(
              "grid size-8 cursor-pointer place-items-center rounded-full transition-colors",
              view === "grid"
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <LayoutGrid className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => onViewChange("table")}
            aria-pressed={view === "table"}
            aria-label={t("catalog.v2.viewTable")}
            className={cn(
              "grid size-8 cursor-pointer place-items-center rounded-full transition-colors",
              view === "table"
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <List className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {subFamilies.length > 0 ? (
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label={t("catalog.v2.subFamilyFilterLabel")}
          >
            {subFamilies.map((subFamily) => {
              const isOn = selected.has(subFamily.name);
              return (
                <button
                  key={subFamily.name}
                  type="button"
                  onClick={() => onToggleSubFamily(subFamily.name)}
                  aria-pressed={isOn}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 font-medium text-sm transition-colors",
                    isOn
                      ? "border-transparent text-white"
                      : "bg-card text-muted-foreground hover:text-foreground",
                  )}
                  style={isOn ? { backgroundColor: subFamily.accent } : undefined}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: isOn ? "rgba(255,255,255,0.95)" : subFamily.accent,
                    }}
                    aria-hidden
                  />
                  {subFamily.name}
                  <span className="text-xs opacity-70">{subFamily.count}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span />
        )}

        <div className="flex items-center gap-3">
          <span className="font-medium text-xs tabular-nums">
            {format({ value: priceMin, variant: "product" })}
          </span>
          <div className="relative flex h-4 w-44 items-center sm:w-56">
            <div className="absolute inset-x-0 h-1.5 rounded-full bg-muted" />
            <div
              className="absolute h-1.5 rounded-full bg-primary"
              style={{ left: `${fillLeft}%`, right: `${fillRight}%` }}
            />
            <input
              type="range"
              min={0}
              max={priceCeiling}
              step={PRICE_STEP}
              value={priceMin}
              onChange={(event) => handleLow(Number(event.target.value))}
              aria-label={t("catalog.v2.priceMin")}
              className={RANGE_THUMB_CLASS}
            />
            <input
              type="range"
              min={0}
              max={priceCeiling}
              step={PRICE_STEP}
              value={priceMax}
              onChange={(event) => handleHigh(Number(event.target.value))}
              aria-label={t("catalog.v2.priceMax")}
              className={RANGE_THUMB_CLASS}
            />
          </div>
          <span className="font-medium text-xs tabular-nums">
            {format({ value: priceMax, variant: "product" })}
          </span>
        </div>
      </div>
    </div>
  );
}
