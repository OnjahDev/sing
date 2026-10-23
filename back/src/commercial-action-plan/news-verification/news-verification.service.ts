import { Injectable } from '@nestjs/common';
import { ArticlePageFetcher } from './article-page-fetcher';
import { canonicalizeUrl } from './url-canonical.util';
import {
  isBlockedArticleDomain,
  isFetchableArticleUrl,
} from './article-url-filter.util';
import {
  extractPublishedDate,
  type PublishedDateSource,
} from './article-published-date.util';
import { isWithinRecency, DEFAULT_MAX_AGE_DAYS } from './article-recency.util';
import { extractTitle, extractExcerpt } from './article-content.util';
import { exhibitorNameMatches } from './exhibitor-name-match.util';
import { containsNegativeKeyword } from './article-negative-keyword-filter.util';

/**
 * Orchestrateur de la couche `verify`.
 *
 * Prend les candidats issus de la recherche (URL + métadonnées) et n'en retient que
 * des **articles vérifiés** : URL d'article (pas un PDF/doc, pas un domaine bloqué type
 * LinkedIn) propre et joignable (HTTP 200), date de publication **réelle** (métadonnée
 * de page, permalien, ou date du moteur en repli — jamais devinée par le LLM),
 * **récente** (< 365 j), qui **parlent réellement de l'exposant** (garde-fou nom), et
 * dont le contenu n'est **pas négatif** pour le client (garde-fou mots-clés). L'extrait
 * propre fourni par le moteur (Tavily) alimente la rédaction.
 */

/**
 * Source de la date retenue : métadonnée de page / permalien, ou moteur de recherche
 * (Tavily) en repli. Toutes sont des dates RÉELLES — jamais devinées par le LLM. La
 * provenance est conservée (traçabilité + affichage « source : … » au commercial).
 */
export type VerifiedDateSource = PublishedDateSource | 'search-provider';

/** Candidat à vérifier — forme générique, indépendante du moteur de recherche. */
export type ArticleCandidate = {
  url: string;
  title?: string | null;
  snippet?: string | null;
  publishedDate?: string | null;
};

export type VerifiedArticle = {
  /** URL canonique (sans tracking) — sert aussi de clé de déduplication. */
  url: string;
  /** URL finale après redirections, telle que renvoyée par le fetch. */
  finalUrl: string;
  /** Date de publication vérifiée, ISO 8601 (UTC). */
  publishedIso: string;
  /** Provenance de la date (page ou moteur de recherche). */
  dateSource: VerifiedDateSource;
  /** Titre de l'article (`null` si introuvable). */
  title: string | null;
  /** Extrait lisible — matière première de la rédaction (Phase 2). */
  excerpt: string;
};

export type VerifyNewsOptions = {
  /** Référence temporelle injectée (déterministe, testable). */
  referenceNow: Date;
  /** Fenêtre de fraîcheur en jours (défaut : 365). */
  maxAgeDays?: number;
  /** Timeout par fetch de page, en ms. */
  fetchTimeoutMs?: number;
  /** Nom de l'exposant : si fourni, on exige qu'il apparaisse dans l'article. */
  exhibitorName?: string;
  /**
   * Stopwords du garde-fou nom (par salon). `undefined` → liste par défaut (optique) ;
   * `[]` → aucun stopword (tous les tokens du nom comptent).
   */
  nameStopwords?: string[];
  /** User-Agent du fetcher (par salon, dérivé du site salon). `undefined` → défaut neutre. */
  userAgent?: string;
  /**
   * Mots-clés négatifs (procès, scandale, faillite…) : un article dont le titre/extrait
   * en contient un est écarté — le brief doit outiller la vente, pas exposer le client à
   * une actualité qui le met en difficulté. Défaut global : `brief2-news-defaults.json`.
   */
  negativeKeywords?: string[];
};

/** Normalise une date libre (ex. date Tavily) en ISO 8601, ou `null`. */
function toIso(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? null : new Date(ts).toISOString();
}

@Injectable()
export class NewsVerificationService {
  constructor(private readonly fetcher: ArticlePageFetcher) {}

  /**
   * Vérifie une liste de candidats et retourne les articles retenus, triés du plus
   * récent au plus ancien.
   */
  async verify(
    candidates: ReadonlyArray<ArticleCandidate>,
    options: VerifyNewsOptions,
  ): Promise<VerifiedArticle[]> {
    // 1. Canonicaliser + dédupliquer en amont (garde le 1er candidat par URL).
    // Les URL non-article (PDF, documents, médias) sont écartées AVANT tout fetch :
    // les sources sectorielles renvoient beaucoup de PDF (plans/listes d'exposants)
    // qui passent le garde-fou nom mais ne sont pas des actualités.
    const byCanonical = new Map<string, ArticleCandidate>();
    for (const candidate of candidates) {
      const canonical = canonicalizeUrl(candidate.url);
      if (
        canonical &&
        isFetchableArticleUrl(canonical) &&
        !isBlockedArticleDomain(canonical) &&
        !byCanonical.has(canonical)
      ) {
        byCanonical.set(canonical, { ...candidate, url: canonical });
      }
    }

    // 2. Vérifier chaque candidat en parallèle. Le Set de stopwords (par salon) est
    // construit une seule fois ici, puis partagé entre tous les garde-fous nom.
    const stopwords = options.nameStopwords
      ? new Set(options.nameStopwords)
      : undefined;
    const verified = await Promise.all(
      [...byCanonical.values()].map((candidate) =>
        this.verifyOne(candidate, options, stopwords),
      ),
    );

    // 3. Filtrer les rejets, trier par date décroissante (ISO UTC ⇒ ordre lexical).
    return verified
      .filter((article): article is VerifiedArticle => article !== null)
      .sort((a, b) => b.publishedIso.localeCompare(a.publishedIso));
  }

  private async verifyOne(
    candidate: ArticleCandidate,
    options: VerifyNewsOptions,
    stopwords?: ReadonlySet<string>,
  ): Promise<VerifiedArticle | null> {
    const maxAgeDays = options.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;

    const page = await this.fetcher.fetch(candidate.url, {
      timeoutMs: options.fetchTimeoutMs,
      userAgent: options.userAgent,
    });
    if (!page) {
      return null; // injoignable / non-HTML → garde-fou HTTP 200
    }

    // Date : métadonnée de page puis date du permalien (URL) en priorité, sinon date du
    // moteur (Tavily) en repli. Toutes sont des dates RÉELLES (jamais devinées par le
    // LLM) ; la fenêtre 365 j ci-dessous écarte de toute façon une date aberrante.
    const pageDate = extractPublishedDate(page.html, candidate.url);
    const iso = pageDate?.iso ?? toIso(candidate.publishedDate);
    if (!iso) {
      return null; // aucune date vérifiable (page + permalien + moteur) → exclu
    }
    if (!isWithinRecency(iso, options.referenceNow, maxAgeDays)) {
      return null; // trop vieux ou date future douteuse (fenêtre 365 j inchangée)
    }

    const title = extractTitle(page.html) ?? candidate.title ?? null;
    const snippet = candidate.snippet?.trim() ?? '';
    const haystack = `${title ?? ''} ${snippet} ${extractExcerpt(page.html, 1500)}`;

    // Garde-fou pertinence : l'exposant doit réellement apparaître dans l'article.
    if (
      options.exhibitorName &&
      !exhibitorNameMatches(
        options.exhibitorName,
        haystack,
        undefined,
        stopwords,
      )
    ) {
      return null;
    }

    // Garde-fou ton : un article qui met le client en difficulté (procès, scandale,
    // faillite…) n'a pas sa place dans un brief destiné à outiller une vente.
    if (
      options.negativeKeywords &&
      containsNegativeKeyword(haystack, options.negativeKeywords)
    ) {
      return null;
    }

    // Extrait propre fourni par le moteur, sinon repli sur le texte de la page.
    const excerpt = snippet.length > 0 ? snippet : extractExcerpt(page.html);

    return {
      url: candidate.url,
      finalUrl: page.finalUrl,
      publishedIso: iso,
      dateSource: pageDate?.source ?? 'search-provider',
      title,
      excerpt,
    };
  }
}
