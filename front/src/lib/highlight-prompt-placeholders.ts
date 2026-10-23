/** Aligné sur back/src/commercial-action-plan/prompt-template.service.ts */
export const PROMPT_PLACEHOLDER_PATTERN = /\{([a-zA-Z0-9_.]+)\}/g;

export type PromptContentToken =
  | { kind: "text"; value: string }
  | { kind: "placeholder"; value: string; key: string };

export function splitPromptIntoTokens(content: string): PromptContentToken[] {
  const tokens: PromptContentToken[] = [];
  let lastIndex = 0;
  const re = new RegExp(PROMPT_PLACEHOLDER_PATTERN.source, "g");
  let match: RegExpExecArray | null;

  while ((match = re.exec(content)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        kind: "text",
        value: content.slice(lastIndex, match.index),
      });
    }
    tokens.push({
      kind: "placeholder",
      value: match[0],
      key: match[1],
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    tokens.push({ kind: "text", value: content.slice(lastIndex) });
  }

  return tokens;
}
