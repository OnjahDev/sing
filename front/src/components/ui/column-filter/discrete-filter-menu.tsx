"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export type DiscreteFilterOption = {
  value: string;
  label: string;
};

function draftFromApplied(value: string[] | null): string[] {
  return value != null && value.length > 0 ? [...value] : [];
}

type DiscreteFilterMenuProps = {
  value: string[] | null;
  onApply: (value: string[] | null) => void;
  loadOptions: () => Promise<DiscreteFilterOption[]>;
  searchable?: boolean;
  open?: boolean;
  onClose?: () => void;
};

export function DiscreteFilterMenu({
  value,
  onApply,
  loadOptions,
  searchable = true,
  open = false,
  onClose,
}: DiscreteFilterMenuProps) {
  const { t } = useTranslation("exhibitors");
  const [draft, setDraft] = useState<string[]>(() => draftFromApplied(value));
  const [options, setOptions] = useState<DiscreteFilterOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets draft and query when menu opens
      setDraft(draftFromApplied(value));
      setQuery("");
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sets loading before async options fetch
    setLoading(true);
    void loadOptions()
      .then((loaded) => {
        if (!cancelled) {
          setOptions(loaded);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadOptions, open]);

  const selectedSet = useMemo(() => new Set(draft), [draft]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return options;
    }
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q),
    );
  }, [options, query]);

  const allVisibleSelected =
    filteredOptions.length > 0 &&
    filteredOptions.every((o) => selectedSet.has(o.value));

  const toggleAllVisible = useCallback(() => {
    const visibleValues = filteredOptions.map((o) => o.value);
    setDraft((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const v of visibleValues) {
          next.delete(v);
        }
      } else {
        for (const v of visibleValues) {
          next.add(v);
        }
      }
      return [...next];
    });
  }, [allVisibleSelected, filteredOptions]);

  const toggleOne = useCallback((optionValue: string) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(optionValue)) {
        next.delete(optionValue);
      } else {
        next.add(optionValue);
      }
      return [...next];
    });
  }, []);

  const commit = useCallback(
    (next: string[] | null) => {
      onApply(next);
      onClose?.();
    },
    [onApply, onClose],
  );

  const handleClear = () => {
    setQuery("");
    setDraft([]);
    commit(null);
  };

  const handleApply = () => {
    if (draft.length === 0) {
      commit(null);
      return;
    }
    commit([...draft]);
  };

  return (
    <div
      className="flex flex-col gap-2 p-2"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {searchable ? (
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("catalog.filters.searchOptions")}
          className="h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          autoComplete="off"
          onClick={(e) => e.stopPropagation()}
        />
      ) : null}
      <label className="flex cursor-pointer items-center gap-2 px-1 py-0.5 text-sm">
        <Checkbox
          checked={allVisibleSelected}
          onCheckedChange={toggleAllVisible}
          onClick={(e) => e.stopPropagation()}
        />
        <span>
          {query.trim()
            ? t("catalog.filters.selectAllVisible")
            : t("catalog.filters.selectAll")}
        </span>
      </label>
      <div
        className={cn(
          "max-h-48 overflow-y-auto rounded-md border border-border/60",
          loading && "min-h-16",
        )}
      >
        {loading ? (
          <p className="px-2 py-3 text-muted-foreground text-xs">
            {t("catalog.filters.loadingOptions")}
          </p>
        ) : filteredOptions.length === 0 ? (
          <p className="px-2 py-3 text-muted-foreground text-xs">
            {t("catalog.filters.noOptions")}
          </p>
        ) : (
          filteredOptions.map((option) => {
            const checked = selectedSet.has(option.value);
            return (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm hover:bg-muted/60"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleOne(option.value)}
                  onClick={(e) => e.stopPropagation()}
                />
                <span className="min-w-0 truncate">{option.label}</span>
              </label>
            );
          })
        )}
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
