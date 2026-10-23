/**
 * Abstraction de la couche **recherche** (Phase 1 du pipeline Brief 2).
 *
 * Remplace l'agent `web_search` de Mistral (lent et peu fiable) par un fournisseur
 * de recherche dédié, qui renvoie des résultats **structurés** (URL + date + titre +
 * extrait). L'interface garde le pipeline agnostique du fournisseur (Tavily
 * aujourd'hui, Exa ou autre demain).
 */

export type NewsSearchResult = {
  /** URL de l'article. */
  url: string;
  /** Titre fourni par le moteur (`null` si absent). */
  title: string | null;
  /** Date de publication fournie par le moteur, ISO si dispo (`null` sinon). */
  publishedDate: string | null;
  /** Extrait / résumé court fourni par le moteur. */
  snippet: string | null;
};

export type NewsSearchOptions = {
  /** Fenêtre de fraîcheur en jours (passée au moteur s'il la supporte). */
  maxAgeDays?: number;
  /** Nombre maximum de résultats souhaités. */
  maxResults?: number;
  /** Restreint la recherche à ces domaines (ex. site officiel, presse spécialisée). */
  includeDomains?: string[];
  /**
   * Index interrogé : `news` (presse datée, mainstream) ou `general` (web large).
   * Défaut `news`. `general` capte la presse pro / les newsrooms que l'index news
   * ignore — la fraîcheur est alors filtrée en aval (date lue dans la page).
   */
  topic?: 'news' | 'general';
};

export interface NewsSearchProvider {
  /** Recherche des actualités correspondant à `query`. */
  search(
    query: string,
    options?: NewsSearchOptions,
  ): Promise<NewsSearchResult[]>;
}

/** Jeton d'injection NestJS pour le fournisseur de recherche courant. */
export const NEWS_SEARCH_PROVIDER = Symbol('NEWS_SEARCH_PROVIDER');
