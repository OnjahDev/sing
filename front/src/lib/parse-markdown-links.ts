export type MarkdownLinkToken =
  | { kind: "text"; value: string }
  | { kind: "link"; label: string; href: string }
  | { kind: "bold"; value: string };

const MARKDOWN_LINK_PATTERN = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/;
const MARKDOWN_BOLD_PATTERN = /\*\*([^*]+)\*\*/;

type InlineMatch =
  | { kind: "link"; index: number; length: number; label: string; href: string }
  | { kind: "bold"; index: number; length: number; value: string };

function findNextInlineMatch(content: string, fromIndex: number): InlineMatch | null {
  const linkRe = new RegExp(MARKDOWN_LINK_PATTERN.source, "g");
  linkRe.lastIndex = fromIndex;
  const linkMatch = linkRe.exec(content);

  const boldRe = new RegExp(MARKDOWN_BOLD_PATTERN.source, "g");
  boldRe.lastIndex = fromIndex;
  const boldMatch = boldRe.exec(content);

  if (!linkMatch && !boldMatch) {
    return null;
  }

  if (
    linkMatch &&
    (!boldMatch || linkMatch.index <= boldMatch.index)
  ) {
    return {
      kind: "link",
      index: linkMatch.index,
      length: linkMatch[0].length,
      label: linkMatch[1],
      href: linkMatch[2],
    };
  }

  return {
    kind: "bold",
    index: boldMatch!.index,
    length: boldMatch![0].length,
    value: boldMatch![1],
  };
}

function parseMarkdownInline(content: string): MarkdownLinkToken[] {
  const tokens: MarkdownLinkToken[] = [];
  if (!content) {
    return tokens;
  }

  let cursor = 0;

  while (cursor < content.length) {
    const match = findNextInlineMatch(content, cursor);
    if (!match) {
      tokens.push({ kind: "text", value: content.slice(cursor) });
      break;
    }

    if (match.index > cursor) {
      tokens.push({
        kind: "text",
        value: content.slice(cursor, match.index),
      });
    }

    if (match.kind === "link") {
      tokens.push({ kind: "link", label: match.label, href: match.href });
    } else {
      tokens.push({
        kind: "bold",
        value: match.value,
      });
    }

    cursor = match.index + match.length;
  }

  return tokens;
}

/** Parse les liens markdown `[label](url)` et le gras `**texte**`. */
export function parseMarkdownLinks(content: string): MarkdownLinkToken[] {
  return parseMarkdownInline(content);
}
