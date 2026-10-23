"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SearchBar } from "@/components/siddz-ui/search-bar";

type SalespersonAssignedExhibitorsSearchBarProps = {
  value: string;
  onValueChange: (value: string) => void;
};

export function SalespersonAssignedExhibitorsSearchBar({
  value,
  onValueChange,
}: SalespersonAssignedExhibitorsSearchBarProps) {
  const { t } = useTranslation("salespeople");

  const placeholders = useMemo(() => {
    const raw = t("detail.assignedExhibitors.searchPlaceholders", {
      returnObjects: true,
    });
    if (Array.isArray(raw) && raw.every((x) => typeof x === "string")) {
      return raw as string[];
    }
    return [t("detail.assignedExhibitors.searchPlaceholder")];
  }, [t]);

  return (
    <SearchBar
      value={value}
      onValueChange={onValueChange}
      placeholders={placeholders}
      aria-label={t("detail.assignedExhibitors.searchAria")}
      clearAriaLabel={t("detail.assignedExhibitors.clearSearch")}
      className="max-w-xl"
    />
  );
}
