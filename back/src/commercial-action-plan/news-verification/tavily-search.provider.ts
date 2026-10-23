import { Injectable, Logger } from '@nestjs/common';
import { NewsSearchConfigService } from './news-search.config';
import type {
  NewsSearchOptions,
  NewsSearchProvider,
  NewsSearchResult,
} from './news-search-provider';

type TavilyResultRow = {
  url?: unknown;
  title?: unknown;
  content?: unknown;
  published_date?: unknown;
};

type TavilyResponse = {
  results?: TavilyResultRow[];
};

const DEFAULT_MAX_AGE_DAYS = 365;

function asStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

/**
 * Implémentation {@link NewsSearchProvider} via l'API Tavily (`POST /search`,
 * `topic: "news"`). Renvoie des résultats structurés (URL + date + titre + extrait)
 * en quelques secondes — là où l'agent web_search Mistral mettait plusieurs minutes.
 */
@Injectable()
export class TavilySearchProvider implements NewsSearchProvider {
  private readonly logger = new Logger(TavilySearchProvider.name);

  constructor(private readonly config: NewsSearchConfigService) {}

  async search(
    query: string,
    options?: NewsSearchOptions,
  ): Promise<NewsSearchResult[]> {
    if (!this.config.hasApiKey()) {
      throw new Error(
        'TAVILY_API_KEY manquante : configurez la recherche Tavily dans back/.env.',
      );
    }

    const days = options?.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;
    const maxResults = options?.maxResults ?? this.config.maxResults;
    const topic = options?.topic ?? 'news';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.config.tavilyBaseUrl}/search`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.tavilyApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query,
          topic,
          // `days` (fenêtre de fraîcheur native Tavily) ne s'applique qu'à `news` ;
          // pour `general`, la fraîcheur est filtrée en aval (date lue dans la page).
          ...(topic === 'news' ? { days } : {}),
          max_results: maxResults,
          search_depth: 'advanced',
          ...(options?.includeDomains?.length
            ? { include_domains: options.includeDomains }
            : {}),
        }),
        signal: controller.signal,
      });
    } catch (err) {
      throw new Error(
        `Échec réseau Tavily : ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      // Remonter le corps de la réponse : Tavily y détaille la cause (ex. « Query is
      // too long. Max query length is 400 characters. »), sinon un simple « HTTP 400 »
      // laisse croire à tort à un problème de clé.
      const detail = await response.text().catch(() => '');
      throw new Error(
        `Tavily a répondu HTTP ${response.status}${detail ? ` : ${detail.slice(0, 500)}` : ''}`,
      );
    }

    const payload = (await response.json()) as TavilyResponse;
    const rows = Array.isArray(payload.results) ? payload.results : [];
    const results = rows
      .map((row) => this.mapRow(row))
      .filter((result): result is NewsSearchResult => result !== null);

    this.logger.debug(`Tavily « ${query} » : ${results.length} résultat(s)`);
    return results;
  }

  private mapRow(row: TavilyResultRow): NewsSearchResult | null {
    const url = asStringOrNull(row.url);
    if (!url) {
      return null;
    }
    return {
      url,
      title: asStringOrNull(row.title),
      publishedDate: asStringOrNull(row.published_date),
      snippet: asStringOrNull(row.content),
    };
  }
}
