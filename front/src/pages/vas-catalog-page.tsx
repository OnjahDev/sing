"use client";

import { VasCatalogV2 } from "@/components/vas/catalog-v2/vas-catalog-v2";

export function VasCatalogPage() {
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col">
      <VasCatalogV2 />
    </div>
  );
}
