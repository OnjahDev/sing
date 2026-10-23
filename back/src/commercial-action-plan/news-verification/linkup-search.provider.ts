import { Injectable, Logger } from '@nestjs/common';
import { LinkupSearchConfigService } from './linkup-search.config';
import type {
  NewsSearchOptions,
  NewsSearchProvider,
  NewsSearchResult,
} from './news-search-provider';

type LinkupResultRow = {
  type?: unknown;
  name?: unknown;
  title?: unknown;
  url?: unknown;
  content?: unknown;
  snippet?: unknown;
  date?: unknown;
  publishedDate?: unknown;
};

type LinkupResponse = {
  results?: LinkupResultRow[];
};

const DEFAULT_MAX_AGE_DAYS = 365;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

/** Date ISO `YYYY-MM-DD` à `days` jours avant `now` (fenêtre de fraîcheur Linkup). */
function isoDaysAgo(now: Date, days: number): string {
  return new Date(now.getTime() - days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Implémentation {@link NewsSearchProvider} via l'API Linkup (`POST /search`,
 * `outputType: "searchResults"`). Alternative à {@link TavilySearchProvider}, branchée
 * derrière la même interface.
 *
 * Deux écarts avec Tavily, gérés ici :
 *  - **Pas d'index `news` dédié** : Linkup unifie la recherche. `options.topic` est donc
 *    ignoré ; toutes les passes deviennent une recherche standard filtrée par date.
 *  - **Pas de `published_date` natif** : la date n'est généralement pas renvoyée (mappée
 *    best-effort si présente). La fraîcheur est imposée à la requête via `fromDate`/`toDate` ;
 *    la date qui fait foi reste celle lue dans la page au verify.
 */
@Injectable()
export class LinkupSearchProvider implements NewsSearchProvider {
  private readonly logger = new Logger(LinkupSearchProvider.name);

  constructor(private readonly config: LinkupSearchConfigService) {}

  async search(
    query: string,
    options?: NewsSearchOptions,
  ): Promise<NewsSearchResult[]> {
    if (!this.config.hasApiKey()) {
      throw new Error(
        'LINKUP_API_KEY manquante : configurez la recherche Linkup dans back/.env.',
      );
    }

    const days = options?.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;
    const maxResults = options?.maxResults ?? this.config.maxResults;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.config.baseUrl}/search`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          q: query,
          depth: this.config.depth,
          outputType: 'searchResults',
          // Fenêtre de fraîcheur native Linkup (équivalent du `days` Tavily, appliqué
          // ici quel que soit le « topic » puisque Linkup n'a pas d'index news séparé).
          fromDate: isoDaysAgo(new Date(), days),
          toDate: new Date().toISOString().slice(0, 10),
          maxResults,
          ...(options?.includeDomains?.length
            ? { includeDomains: options.includeDomains }
            : {}),
        }),
        signal: controller.signal,
      });
    } catch (err) {
      throw new Error(
        `Échec réseau Linkup : ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error(`Linkup a répondu HTTP ${response.status}`);
    }

    const payload = (await response.json()) as LinkupResponse;
    const rows = Array.isArray(payload.results) ? payload.results : [];
    const results = rows
      .map((row) => this.mapRow(row))
      .filter((result): result is NewsSearchResult => result !== null);

    this.logger.debug(`Linkup « ${query} » : ${results.length} résultat(s)`);
    return results;
  }

  private mapRow(row: LinkupResultRow): NewsSearchResult | null {
    // Linkup peut renvoyer des résultats `image` ; on ne garde que le texte.
    const type = asStringOrNull(row.type);
    if (type !== null && type !== 'text') {
      return null;
    }
    const url = asStringOrNull(row.url);
    if (!url) {
      return null;
    }
    return {
      url,
      title: asStringOrNull(row.name) ?? asStringOrNull(row.title),
      publishedDate:
        asStringOrNull(row.date) ?? asStringOrNull(row.publishedDate),
      snippet: asStringOrNull(row.content) ?? asStringOrNull(row.snippet),
    };
  }
}
