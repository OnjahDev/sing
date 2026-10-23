"use client";

import { useState } from "react";
import { ExhibitorsPrioritizedAccountsSection } from "@/components/exhibitors/exhibitors-prioritized-accounts-section";
import { ExhibitorsCatalogSearchBar } from "@/components/exhibitors/exhibitors-catalog-search-bar";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

const SEARCH_DEBOUNCE_MS = 320;

export function ExhibitorsCatalogPage() {
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 overflow-hidden">
      <div className="flex w-full shrink-0 justify-center px-1">
        <ExhibitorsCatalogSearchBar value={search} onValueChange={setSearch} />
      </div>
      <ExhibitorsPrioritizedAccountsSection search={debouncedSearch} />
    </div>
  );
}
