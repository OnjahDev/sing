"use client";

import { PanelRightCloseIcon, PanelRightOpenIcon, ShoppingCartIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type RecommendationCartToggleProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemCount: number;
  disabled?: boolean;
};

export function RecommendationCartToggle({
  open,
  onOpenChange,
  itemCount,
  disabled = false,
}: RecommendationCartToggleProps) {
  const { t } = useTranslation("exhibitors");
  const label = open
    ? t("detail.cart.toggleClose")
    : t("detail.cart.toggleOpen");

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      className="gap-2"
      onClick={() => onOpenChange(!open)}
      aria-expanded={open}
      aria-label={label}
    >
      <ShoppingCartIcon className="size-4" aria-hidden />
      <span className="font-medium tabular-nums">{itemCount}</span>
      {open ? (
        <PanelRightCloseIcon className="size-4" aria-hidden />
      ) : (
        <PanelRightOpenIcon className="size-4" aria-hidden />
      )}
      <span className={cn("hidden sm:inline")}>{label}</span>
    </Button>
  );
}
