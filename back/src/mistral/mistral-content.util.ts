export type UserContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'document_url'; document_url: string }
    >;

export function buildUserContent(
  userPrompt: string,
  documentUrls: string[] | undefined,
): UserContent {
  if (!documentUrls || documentUrls.length === 0) {
    return userPrompt;
  }
  return [
    { type: 'text', text: userPrompt },
    ...documentUrls.map((url) => ({
      type: 'document_url' as const,
      document_url: url,
    })),
  ];
}

type TextChunk = { type: 'text'; text: string };

function isTextChunk(chunk: unknown): chunk is TextChunk {
  return (
    typeof chunk === 'object' &&
    chunk !== null &&
    'type' in chunk &&
    (chunk as Record<string, unknown>).type === 'text' &&
    'text' in chunk &&
    typeof (chunk as Record<string, unknown>).text === 'string'
  );
}

/** Extrait le texte assistant (string ou chunks `type: text`). */
export function extractMessageContent(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return (content as unknown[])
      .filter(isTextChunk)
      .map((chunk) => chunk.text)
      .filter((text) => text.length > 0)
      .join('');
  }
  return '';
}
