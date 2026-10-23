"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  restrictRangeNumericInput,
  type RangeNumericInputKind,
} from "@/lib/exhibitor-table-filter";
import { cn } from "@/lib/utils";

const rangeInputClassName =
  "h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type RangeFilterMenuProps = {
  min: string | null;
  max: string | null;
  onApply: (min: string | null, max: string | null) => void;
  parseInput: (raw: string) => string | number | null;
  /** `integer` pour les colonnes entières (ex. année), `decimal` pour montants / surfaces. */
  numericKind?: RangeNumericInputKind;
  open?: boolean;
  onClose?: () => void;
};

function stopPopoverKeyboardBubble(e: KeyboardEvent) {
  e.stopPropagation();
}

export function RangeFilterMenu({
  min,
  max,
  onApply,
  parseInput,
  numericKind = "decimal",
  open = false,
  onClose,
}: RangeFilterMenuProps) {
  const { t } = useTranslation("exhibitors");
  const [draftMin, setDraftMin] = useState(min ?? "");
  const [draftMax, setDraftMax] = useState(max ?? "");

  // Resynchroniser depuis les props uniquement à l'ouverture du popover.
  const wasOpenRef = useRef(open);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setDraftMin(min ?? "");
      setDraftMax(max ?? "");
    }
    wasOpenRef.current = open;
  }, [open, min, max]);

  const onNumericChange = useCallback(
    (setter: (value: string) => void) => (e: ChangeEvent<HTMLInputElement>) => {
      setter(restrictRangeNumericInput(e.target.value, numericKind));
    },
    [numericKind],
  );

  const commit = useCallback(
    (minOut: string | null, maxOut: string | null) => {
      onApply(minOut, maxOut);
      onClose?.();
    },
    [onApply, onClose],
  );

  const handleClear = () => {
    setDraftMin("");
    setDraftMax("");
    commit(null, null);
  };

  const handleApply = () => {
    const parsedMin = parseInput(draftMin);
    const parsedMax = parseInput(draftMax);
    const minOut = parsedMin == null ? null : String(parsedMin);
    const maxOut = parsedMax == null ? null : String(parsedMax);
    commit(minOut, maxOut);
  };

  const inputMode = numericKind === "integer" ? "numeric" : "decimal";

  return (
    <div
      className="flex flex-col gap-3 p-2"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={stopPopoverKeyboardBubble}
      onKeyUp={stopPopoverKeyboardBubble}
    >
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">
          {t("catalog.filters.min")}
        </Label>
        <input
          type="text"
          inputMode={inputMode}
          value={draftMin}
          onChange={onNumericChange(setDraftMin)}
          onKeyDown={stopPopoverKeyboardBubble}
          placeholder={t("catalog.filters.rangePlaceholderMin")}
          className={cn(rangeInputClassName, "font-mono tabular-nums")}
          autoComplete="off"
          aria-label={t("catalog.filters.min")}
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">
          {t("catalog.filters.max")}
        </Label>
        <input
          type="text"
          inputMode={inputMode}
          value={draftMax}
          onChange={onNumericChange(setDraftMax)}
          onKeyDown={stopPopoverKeyboardBubble}
          placeholder={t("catalog.filters.rangePlaceholderMax")}
          className={cn(rangeInputClassName, "font-mono tabular-nums")}
          autoComplete="off"
          aria-label={t("catalog.filters.max")}
          onClick={(e) => e.stopPropagation()}
        />
      </div>
      <div className="flex justify-end gap-1 border-t border-border/60 pt-2">
        <Button type="button" variant="ghost" size="sm" onClick={handleClear}>
          {t("catalog.filters.clearFilter")}
        </Button>
        <Button type="button" size="sm" onClick={handleApply}>
          {t("catalog.filters.applyFilter")}
        </Button>
      </div>
    </div>
  );
}
