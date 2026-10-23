"use client";

import { Button } from "@/components/ui/button";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import type {
  VasCatalogFilterOption,
  VasCatalogFilterPath,
} from "@/lib/vas-catalog-tree-utils";
import { cn } from "@/lib/utils";
import { ChevronDownIcon } from "lucide-react";

type VasCatalogFilterPillsProps = {
  label: string;
  options: VasCatalogFilterOption[];
  value: string;
  onChange: (option: VasCatalogFilterOption) => void;
  allLabel: string;
  /** Parents conservés quand on choisit « Toutes » sur ce niveau. */
  allPath?: VasCatalogFilterPath;
};

export function VasCatalogFilterPills({
  label,
  options,
  value,
  onChange,
  allLabel,
  allPath = {},
}: VasCatalogFilterPillsProps) {
  const allOption: VasCatalogFilterOption = {
    value: allLabel,
    label: allLabel,
    path: allPath,
  };
  const filterOptions = [allOption, ...options];
  const selectedOption =
    filterOptions.find((option) => option.value === value) ?? allOption;
  const selectedValue = selectedOption.label;

  return (
    <div className="flex min-w-44 flex-col items-start gap-1.5">
      <span className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
        {label}
      </span>
      <HoverCard>
        <HoverCardTrigger
          delay={80}
          closeDelay={160}
          render={
            <Button
              type="button"
              variant="outline"
              className="min-w-full justify-between rounded-full"
            />
          }
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="size-3 shrink-0 rounded-[3px] bg-primary" />
            <span className="truncate">{selectedValue}</span>
          </span>
          <ChevronDownIcon data-icon="inline-end" />
        </HoverCardTrigger>
        <HoverCardContent
          align="start"
          className="flex max-h-80 w-72 flex-col gap-1 overflow-y-auto p-1"
        >
          {filterOptions.map((option) => (
            <button
              key={`${option.value}-${option.path.category ?? ""}-${option.path.subFamily ?? ""}-${option.path.subSubFamily ?? ""}`}
              type="button"
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground",
                option.value === value && "font-medium",
              )}
              onClick={() => onChange(option)}
            >
              {option.value === value ? (
                <span className="size-3 shrink-0 rounded-[3px] bg-primary" />
              ) : (
                <span className="size-3 shrink-0 rounded-[3px] border border-border bg-background" />
              )}
              <span className="truncate">{option.label}</span>
            </button>
          ))}
        </HoverCardContent>
      </HoverCard>
      {/*
      Ancienne UX en pills, conservée pour comparaison rapide :
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={value === allLabel ? "default" : "outline"}
          className={cn("rounded-full")}
          onClick={() => onChange(allLabel)}
        >
          {allLabel}
        </Button>
        {unique.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={value === option ? "default" : "outline"}
            className={cn("rounded-full")}
            onClick={() => onChange(option)}
          >
            {option}
          </Button>
        ))}
      </div>
      */}
    </div>
  );
}
