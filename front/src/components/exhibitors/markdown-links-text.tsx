"use client";

import type { ReactNode } from "react";
import {
  parseMarkdownLinks,
  type MarkdownLinkToken,
} from "@/lib/parse-markdown-links";
import { cn } from "@/lib/utils";

type MarkdownLinksTextProps = {
  content: string;
  className?: string;
};

function renderMarkdownTokens(
  tokens: MarkdownLinkToken[],
  keyPrefix: string,
): ReactNode[] {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    if (token.kind === "link") {
      return (
        <a
          key={`${token.href}-${key}`}
          href={token.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline-offset-4 hover:underline"
        >
          {token.label}
        </a>
      );
    }
    if (token.kind === "bold") {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {renderMarkdownTokens(parseMarkdownLinks(token.value), `${key}-inner`)}
        </strong>
      );
    }
    return <span key={key}>{token.value}</span>;
  });
}

export function MarkdownLinksText({
  content,
  className,
}: MarkdownLinksTextProps) {
  const tokens = parseMarkdownLinks(content);
  return (
    <p
      className={cn(
        "text-sm leading-relaxed whitespace-pre-line text-foreground",
        className,
      )}
    >
      {renderMarkdownTokens(tokens, "root")}
    </p>
  );
}
