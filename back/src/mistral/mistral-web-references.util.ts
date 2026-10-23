/**
 * Extraction des références web citées par le connecteur de recherche Mistral.
 *
 * Forme documentée de l'API Conversations : les URLs réellement sourcées par
 * `web_search` / `web_search_premium` figurent dans `message.output.content[]` sous
 * des chunks `{ type: "tool_reference", tool, url, title, source }`. Les entrées
 * `tool.execution` ne portent QUE les métadonnées de l'opération de recherche (nom,
 * timestamps), **pas les URLs** — d'où la lecture des chunks de `message.output`.
 *
 * Ces références étaient jusqu'ici ignorées ; elles alimentent désormais la couche
 * de vérification du Brief 2 (date réelle + fraîcheur).
 */

/** Référence web citée par le connecteur de recherche (chunk `tool_reference`). */
export type WebSearchReference = {
  url: string | null;
  title: string | null;
  tool: string | null;
  source: string | null;
};

/** Forme minimale d'une entrée d'`outputs` exploitée ici (découplée du client). */
type ConversationOutputLike = {
  type?: string;
  content?: unknown;
};

function toStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isToolReferenceChunk(
  chunk: unknown,
): chunk is Record<string, unknown> {
  return (
    typeof chunk === 'object' &&
    chunk !== null &&
    (chunk as { type?: unknown }).type === 'tool_reference'
  );
}

/**
 * Extrait les références web (`tool_reference`) des entrées `message.output` d'une
 * réponse Conversations. Tolérant : ignore les entrées non pertinentes et les
 * `content` qui ne sont pas des tableaux de chunks.
 */
export function extractToolReferences(
  outputs: ReadonlyArray<ConversationOutputLike>,
): WebSearchReference[] {
  const references: WebSearchReference[] = [];
  for (const entry of outputs) {
    if (entry.type !== 'message.output' || !Array.isArray(entry.content)) {
      continue;
    }
    for (const chunk of entry.content) {
      if (!isToolReferenceChunk(chunk)) {
        continue;
      }
      references.push({
        url: toStringOrNull(chunk.url),
        title: toStringOrNull(chunk.title),
        tool: toStringOrNull(chunk.tool),
        source: toStringOrNull(chunk.source),
      });
    }
  }
  return references;
}

/** URLs non-nulles des références (entrée de la couche de vérification). */
export function referenceUrls(
  references: ReadonlyArray<WebSearchReference>,
): string[] {
  return references
    .map((reference) => reference.url)
    .filter((url): url is string => url !== null);
}
