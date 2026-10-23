"use client";

import type { SortDirection } from "@comexposium_vas/graphql";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ColumnSortToggleProps = {
  sortDirection: SortDirection | null;
  onSortToggle: () => void;
  sortAriaLabel: string;
  className?: string;
};

export function ColumnSortToggle({
  sortDirection,
  onSortToggle,
  sortAriaLabel,
  className,
}: ColumnSortToggleProps) {
  const ActiveIcon = sortDirection === "DESC" ? ArrowDownIcon : ArrowUpIcon;

  return (
    <button
      type="button"
      className={cn(
        "inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 hover:bg-muted",
        className,
      )}
      aria-label={sortAriaLabel}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onSortToggle();
      }}
    >
      {sortDirection != null ? (
        <ActiveIcon className="size-3.5 shrink-0 text-primary" aria-hidden />
      ) : (
        <ArrowUpDownIcon
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden
        />
      )}
    </button>
  );
}
