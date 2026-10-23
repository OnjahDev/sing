import { Injectable, Logger } from '@nestjs/common';

/**
 * Récupération du HTML d'une page d'article, en aval du moteur de recherche.
 *
 * C'est ici qu'est implémenté le **vrai garde-fou « HTTP 200 »** spécifié au §6 de
 * `prompts-kit.md` (le prompt se contentait de le demander au LLM) : une page qui ne
 * répond pas correctement n'est tout simplement pas exploitée, donc l'actualité
 * associée sera exclue du brief. Le HTML récupéré alimente l'extraction de la date
 * de publication.
 */

export type FetchedArticlePage = {
  /** URL finale après redirections. */
  finalUrl: string;
  /** Code HTTP de la réponse (toujours 2xx ici). */
  status: number;
  /** Corps HTML brut. */
  html: string;
};

export type FetchArticleOptions = {
  timeoutMs?: number;
  maxBytes?: number;
  userAgent?: string;
};

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 3_000_000;

/**
 * Construit le User-Agent du bot de recherche d'actualités. Quand le site officiel
 * du salon est connu (`ExpoSession.salonWebsiteUrl`), il est référencé via `+<url>`
 * (convention bot : page de contact/identification) ; sinon User-Agent neutre, sans
 * aucun salon en dur.
 */
export function buildNewsBotUserAgent(siteUrl?: string | null): string {
  const site = siteUrl?.trim();
  const suffix = site ? `; +${site}` : '';
  return `Mozilla/5.0 (compatible; SingulierVAS-NewsBot/1.0${suffix})`;
}

const DEFAULT_USER_AGENT = buildNewsBotUserAgent();

@Injectable()
export class ArticlePageFetcher {
  private readonly logger = new Logger(ArticlePageFetcher.name);

  /**
   * Récupère le HTML d'une page d'article. Retourne `null` (et n'exclut donc jamais
   * brutalement par exception) si la page n'est pas exploitable : URL invalide,
   * statut non-2xx (garde-fou HTTP 200), type non-HTML, dépassement de taille,
   * erreur réseau ou timeout.
   */
  async fetch(
    url: string,
    options: FetchArticleOptions = {},
  ): Promise<FetchedArticlePage | null> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      if (!response.ok) {
        this.logger.debug(`Fetch ignoré (HTTP ${response.status}) : ${url}`);
        return null;
      }

      const contentType = (
        response.headers.get('content-type') ?? ''
      ).toLowerCase();
      if (contentType && !contentType.includes('html')) {
        this.logger.debug(`Fetch ignoré (type ${contentType}) : ${url}`);
        return null;
      }

      const declaredLength = Number(
        response.headers.get('content-length') ?? '',
      );
      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        this.logger.debug(`Fetch ignoré (taille ${declaredLength}) : ${url}`);
        return null;
      }

      const html = await response.text();
      if (html.length > maxBytes) {
        this.logger.debug(`Fetch ignoré (corps > ${maxBytes} octets) : ${url}`);
        return null;
      }

      return {
        finalUrl: response.url || url,
        status: response.status,
        html,
      };
    } catch (err) {
      this.logger.debug(`Fetch échoué : ${url} — ${String(err)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
