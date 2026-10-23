"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NetworkStatus } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { FlaskConicalIcon, Loader2Icon, SearchIcon, XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { VasExhibitorsDocument } from "@comexposium_vas/graphql";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import { activeSessionId } from "@/lib/edition-defaults";

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 320;

export type SimulatedExhibitor = {
  id: string;
  companyName: string;
};

type PromptSimulateButtonProps = {
  selected: SimulatedExhibitor | null;
  loading?: boolean;
  onSelect: (exhibitor: SimulatedExhibitor) => void;
  onClear: () => void;
};

function ExhibitorPicker({
  onSelect,
  onClose,
}: {
  onSelect: (exhibitor: SimulatedExhibitor) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("admin");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, SEARCH_DEBOUNCE_MS);
  const searchArg = debouncedSearch.trim() || null;
  const sessionId = activeSessionId();
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fetchBlocked = useRef(false);

  const { data, loading, error, fetchMore, networkStatus } = useQuery(
    VasExhibitorsDocument,
    {
      variables: {
        sessionId,
        first: PAGE_SIZE,
        after: null as string | null,
        search: searchArg,
        sort: null,
        filter: null,
      },
      notifyOnNetworkStatusChange: true,
    },
  );

  const loadingMore = networkStatus === NetworkStatus.fetchMore;
  const conn = data?.exhibitors;
  const edges = conn?.edges ?? [];
  const hasNextPage = conn?.pageInfo?.hasNextPage ?? false;
  const endCursor = conn?.pageInfo?.endCursor ?? null;

  useEffect(() => {
    const el = sentinelRef.current;
    const root = listRef.current;
    if (!el || !hasNextPage || !endCursor) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          !entries[0]?.isIntersecting ||
          loadingMore ||
          fetchBlocked.current
        ) {
          return;
        }
        fetchBlocked.current = true;
        void fetchMore({
          variables: {
            sessionId,
            first: PAGE_SIZE,
            after: endCursor,
            search: searchArg,
            sort: null,
            filter: null,
          },
        }).finally(() => {
          fetchBlocked.current = false;
        });
      },
      { root: root ?? undefined, rootMargin: "80px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, endCursor, fetchMore, loadingMore, searchArg, sessionId]);

  const handlePick = useCallback(
    (exhibitor: SimulatedExhibitor) => {
      onSelect(exhibitor);
      onClose();
    },
    [onSelect, onClose],
  );

  return (
    <div className="flex w-72 flex-col">
      <div className="border-b p-2">
        <div className="relative">
          <SearchIcon
            className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("prompts.simulate.searchPlaceholder")}
            className="pl-8"
            autoFocus
          />
        </div>
      </div>
      <div ref={listRef} className="max-h-64 overflow-y-auto p-1">
        {error ? (
          <p className="px-2 py-3 text-destructive text-sm">{error.message}</p>
        ) : loading && edges.length === 0 ? (
          <p className="px-2 py-3 text-muted-foreground text-sm">
            {t("prompts.simulate.loading")}
          </p>
        ) : edges.length === 0 ? (
          <p className="px-2 py-3 text-muted-foreground text-sm">
            {t("prompts.simulate.empty")}
          </p>
        ) : (
          <>
            {edges.map((edge) => (
              <button
                key={edge.node.id}
                type="button"
                className={cn(
                  "flex w-full cursor-pointer rounded-md px-2 py-2 text-left text-sm transition-colors",
                  "hover:bg-muted",
                )}
                onClick={() =>
                  handlePick({
                    id: edge.node.id,
                    companyName: edge.node.companyName,
                  })
                }
              >
                <span className="truncate">{edge.node.companyName}</span>
              </button>
            ))}
            <div ref={sentinelRef} className="h-1" aria-hidden />
            {loadingMore ? (
              <p className="px-2 py-2 text-center text-muted-foreground text-xs">
                {t("prompts.simulate.loadMore")}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export function PromptSimulateButton({
  selected,
  loading = false,
  onSelect,
  onClear,
}: PromptSimulateButtonProps) {
  const { t } = useTranslation("admin");
  const [open, setOpen] = useState(false);

  if (selected) {
    return (
      <div className="flex shrink-0 items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-sm shadow-xs">
        <span
          className="max-w-[10rem] truncate font-medium"
          title={selected.companyName}
        >
          {selected.companyName}
        </span>
        {loading ? (
          <Loader2Icon
            className="size-3.5 shrink-0 animate-spin text-muted-foreground"
            aria-label={t("prompts.simulate.loading")}
          />
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0"
          aria-label={t("prompts.simulate.clear")}
          onClick={onClear}
        >
          <XIcon className="size-3.5" aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
          />
        }
      >
        <FlaskConicalIcon className="size-4" aria-hidden />
        {t("prompts.simulate.button")}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <ExhibitorPicker
          onSelect={onSelect}
          onClose={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
}
