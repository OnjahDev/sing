"use client";

import { TriangleAlertIcon } from "lucide-react";
import { splitPromptIntoTokens } from "@/lib/highlight-prompt-placeholders";
import { cn } from "@/lib/utils";

export type PromptSimulationValue = {
  value: string;
  resolved: boolean;
};

type PromptCodeViewProps = {
  content: string;
  className?: string;
  simulation?: Map<string, PromptSimulationValue>;
  unresolvedTitle?: string;
};

export function PromptCodeView({
  content,
  className,
  simulation,
  unresolvedTitle,
}: PromptCodeViewProps) {
  const tokens = splitPromptIntoTokens(content);

  return (
    <div
      className={cn(
        "min-h-0 overflow-auto bg-muted/40",
        className,
      )}
    >
      <pre className="p-4 text-sm leading-relaxed">
        <code className="font-mono text-foreground whitespace-pre-wrap break-words">
          {tokens.map((token, index) => {
            if (token.kind !== "placeholder") {
              return (
                <span key={`${index}-text`}>{token.value}</span>
              );
            }

            if (!simulation) {
              return (
                <span
                  key={`${index}-${token.key}`}
                  className="rounded bg-primary/15 px-0.5 font-semibold text-primary"
                >
                  {token.value}
                </span>
              );
            }

            const entry = simulation.get(token.key);
            if (entry?.resolved) {
              return (
                <span
                  key={`${index}-${token.key}`}
                  className="rounded bg-emerald-500/15 px-0.5 font-semibold text-emerald-700 dark:text-emerald-400"
                  title={token.value}
                >
                  {entry.value}
                </span>
              );
            }

            return (
              <span
                key={`${index}-${token.key}`}
                className="inline-flex items-center gap-0.5 rounded bg-orange-500/10 px-0.5 font-semibold text-muted-foreground"
                title={unresolvedTitle ?? token.value}
              >
                <TriangleAlertIcon
                  className="size-3 shrink-0 text-orange-600 dark:text-orange-400"
                  aria-hidden
                />
                {token.value}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}
