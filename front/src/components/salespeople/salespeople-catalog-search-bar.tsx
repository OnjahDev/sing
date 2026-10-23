"use client";

import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SearchBar } from "@/components/siddz-ui/search-bar";

type SalespeopleCatalogSearchBarProps = {
  value: string;
  onValueChange: (value: string) => void;
};

export function SalespeopleCatalogSearchBar({
  value,
  onValueChange,
}: SalespeopleCatalogSearchBarProps) {
  const { t } = useTranslation("salespeople");

  const placeholders = useMemo(() => {
    const raw = t("catalog.searchPlaceholders", { returnObjects: true });
    if (Array.isArray(raw) && raw.every((x) => typeof x === "string")) {
      return raw as string[];
    }
    return [t("catalog.searchPlaceholder")];
  }, [t]);

  return (
    <SearchBar
      value={value}
      onValueChange={onValueChange}
      placeholders={placeholders}
      aria-label={t("catalog.searchAria")}
      clearAriaLabel={t("catalog.clearSearch")}
      className="max-w-xl"
    />
  );
}
