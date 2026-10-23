"use client";

import { useState } from "react";
import { SalespeopleCatalogList } from "@/components/salespeople/salespeople-catalog-list";
import { SalespeopleCatalogSearchBar } from "@/components/salespeople/salespeople-catalog-search-bar";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

const SEARCH_DEBOUNCE_MS = 320;

export function SalespeopleCatalogPage() {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex w-full justify-center px-1">
        <SalespeopleCatalogSearchBar value={search} onValueChange={setSearch} />
      </div>
      <SalespeopleCatalogList search={debouncedSearch} />
    </div>
  );
}
