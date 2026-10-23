import { Inject, Injectable, Logger } from '@nestjs/common';
import type { LlmModelTier } from '../app-settings/app-setting.service';
import { buildNewsBotUserAgent } from './news-verification/article-page-fetcher';
import { LlmService } from '../llm/llm.service';
import {
  NewsVerificationService,
  type VerifiedArticle,
} from './news-verification/news-verification.service';
import {
  NEWS_SEARCH_PROVIDER,
  type NewsSearchProvider,
  type NewsSearchResult,
} from './news-verification/news-search-provider';
import {
  buildBrief2WriteUserPrompt,
  buildNoSignalsBrief2,
  formatVerifiedArticles,
} from './brief2-write-prompt.builder';
import { llmBrief2OutputSchema } from './llm-output-brief2.schema';
import { ArticleRelevanceClassifier } from './article-relevance.classifier';
import { buildBrief2SearchSpecs } from './brief2-search-specs';
import { getBrief2NewsDefaults } from './brief2-news-defaults';

const DEFAULT_MAX_ARTICLES = 3;
const DEFAULT_MAX_AGE_DAYS = 365;

/**
 * Palier de modèle par défaut du Brief 2 (override, ne change pas le palier global des
 * autres appels Mistral). `MEDIUM` : meilleur jugement de pertinence que `small`
 * (distingue « principalement sur l'exposant » d'une mention du groupe), sans le
 * surcoût de `large` — voir le comparatif small/medium/large du diagnostic 2026-06-16.
 * Surchargeable par salon via `ExpoSession.newsModelTier` (param `modelTier`).
 */
const DEFAULT_BRIEF2_MODEL_TIER: LlmModelTier = 'MEDIUM';

function dedupeByUrl(
  results: ReadonlyArray<NewsSearchResult>,
): NewsSearchResult[] {
  const seen = new Set<string>();
  const unique: NewsSearchResult[] = [];
  for (const result of results) {
    if (!seen.has(result.url)) {
      seen.add(result.url);
      unique.push(result);
    }
  }
  return unique;
}

export type Brief2PipelineParams = {
  /** System prompt partagé (`system.md` rendu) — utilisé pour la rédaction (Phase 2). */
  systemPrompt: string;
  /**
   * Rend les consignes éditoriales de rédaction (prompt `USER_BRIEF2` éditable en
   * /admin) en y insérant le bloc d'articles vérifiés fourni. Fourni par l'appelant
   * (qui a accès au moteur de templates) pour ne pas coupler le pipeline aux settings.
   */
  renderWritePrompt: (articlesBlock: string) => Promise<string>;
  locale: string;
  exhibitorName: string;
  /**
   * Secteur du salon (`ExpoSession.sector`), si connu. Fourni au classifieur de
   * pertinence pour distinguer une marque qui exerce plusieurs activités sans rapport
   * (ex. Yamaha motos / Yamaha pianos) : un article hors de ce secteur est écarté même
   * si le nom de marque correspond.
   */
  sector?: string | null;
  /** Site officiel de l'exposant (recall ciblé sur son newsroom), si connu. */
  officialSiteUrl?: string;
  /** Requête de recherche (défaut : nom de l'exposant). */
  searchQuery?: string;
  /** Fenêtre de fraîcheur en jours (défaut : 365). */
  maxAgeDays?: number;
  /** Référence temporelle (défaut : maintenant). Injectable pour les tests. */
  referenceNow?: Date;
  /** Nombre maximum d'actualités retenues (défaut : 3). */
  maxArticles?: number;
  /**
   * Allowlist de presse pro pour la passe de recherche ciblée (par salon, depuis
   * `ExpoSession.newsSearchDomains`). `undefined`/`[]` désactive la passe — aucun repli.
   */
  searchDomains?: string[];
  /**
   * Stopwords ADDITIONNELS du salon pour le garde-fou nom (`ExpoSession.newsNameStopwords`).
   * Unis au socle universel global ; ne peuvent pas le réduire.
   */
  nameStopwords?: string[];
  /** Seuil de confiance minimal du classifieur (par salon). `undefined` → 0,5. */
  minConfidence?: number;
  /**
   * Site web officiel du salon (par salon). Sert à dériver le User-Agent du fetcher
   * d'articles ; `undefined` → User-Agent neutre.
   */
  salonWebsiteUrl?: string;
  /** Palier de modèle LLM du Brief 2 (par salon). `undefined` → `DEFAULT_BRIEF2_MODEL_TIER`. */
  modelTier?: LlmModelTier;
};

export type Brief2PipelineResult = {
  /** Texte du brief 2 (rédigé sur articles vérifiés, ou message de repli). */
  brief2: string;
  /** Nombre d'articles ayant survécu à la vérification et utilisés. */
  verifiedCount: number;
};

/**
 * Pipeline Brief 2 : `search → verify → write`.
 *
 * Phase 1 = recherche d'actualités via un fournisseur dédié (Tavily) qui rend des
 * URLs datées en quelques secondes. Verify = vérification en code (joignable, date
 * réelle de la page, < 365 j). Phase 2 = rédaction LLM **sans accès web** sur les
 * seuls articles vérifiés, dates injectées. Le modèle ne peut plus inventer ni date
 * ni source.
 */
@Injectable()
export class Brief2NewsPipelineService {
  private readonly logger = new Logger(Brief2NewsPipelineService.name);

  constructor(
    private readonly llm: LlmService,
    private readonly verification: NewsVerificationService,
    private readonly relevance: ArticleRelevanceClassifier,
    @Inject(NEWS_SEARCH_PROVIDER)
    private readonly search: NewsSearchProvider,
  ) {}

  async generate(params: Brief2PipelineParams): Promise<Brief2PipelineResult> {
    const maxAgeDays = params.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;
    const modelTier = params.modelTier ?? DEFAULT_BRIEF2_MODEL_TIER;
    const userAgent = buildNewsBotUserAgent(params.salonWebsiteUrl);
    // Défauts globaux (mêmes pour tous les salons) : mots-clés de la passe #2 + socle de
    // stopwords. La presse pro reste propre au salon (params.searchDomains).
    const defaults = getBrief2NewsDefaults();
    const specs = params.searchQuery
      ? [{ query: params.searchQuery, topic: 'news' as const }]
      : buildBrief2SearchSpecs(params.exhibitorName, params.officialSiteUrl, {
          tradePressDomains: params.searchDomains,
          enrichmentKeywords: defaults.enrichmentKeywords,
        });

    // Phase 1 — recherche multi-requêtes fusionnée : candidats datés.
    const resultLists = await Promise.all(
      specs.map((spec) =>
        this.search.search(spec.query, {
          maxAgeDays,
          includeDomains: spec.includeDomains,
          topic: spec.topic,
        }),
      ),
    );
    const results = dedupeByUrl(resultLists.flat());

    this.logger.debug(
      `Brief2 ${params.exhibitorName} : ${results.length} résultat(s) fusionné(s) (Tavily)`,
    );

    // Verify — fetch + date réelle + fraîcheur + garde-fou nom exposant. Stopwords =
    // socle universel global ∪ ajouts du salon (le salon ne peut qu'enrichir le socle).
    const nameStopwords = [
      ...defaults.universalNameStopwords,
      ...(params.nameStopwords ?? []),
    ];
    const verified = await this.verification.verify(results, {
      referenceNow: params.referenceNow ?? new Date(),
      maxAgeDays,
      exhibitorName: params.exhibitorName,
      nameStopwords,
      userAgent,
      negativeKeywords: defaults.negativeKeywords,
    });

    if (verified.length === 0) {
      this.logger.warn(
        `Brief2 ${params.exhibitorName} : 0 article vérifié → message de repli`,
      );
      return { brief2: buildNoSignalsBrief2(params.locale), verifiedCount: 0 };
    }

    // Pertinence — classifieur LLM : ne garde que les articles vraiment sur
    // l'exposant et actionnables (tue les mentions périphériques).
    const relevant = await this.relevance.filter(
      params.exhibitorName,
      verified,
      {
        modelTier,
        minConfidence: params.minConfidence,
        sector: params.sector,
      },
    );

    if (relevant.length === 0) {
      this.logger.warn(
        `Brief2 ${params.exhibitorName} : 0 article pertinent → message de repli`,
      );
      return { brief2: buildNoSignalsBrief2(params.locale), verifiedCount: 0 };
    }

    const selected: VerifiedArticle[] = relevant.slice(
      0,
      params.maxArticles ?? DEFAULT_MAX_ARTICLES,
    );

    // Phase 2 — rédaction sans web search, sur les seuls articles vérifiés.
    // Consignes éditoriales (template éditable) + articles vérifiés injectés, puis
    // contrat JSON ajouté en dur.
    const editorialPrompt = await params.renderWritePrompt(
      formatVerifiedArticles(selected),
    );
    const written = await this.llm.generate({
      systemPrompt: params.systemPrompt,
      userPrompt: buildBrief2WriteUserPrompt(editorialPrompt, params.locale),
      schema: llmBrief2OutputSchema,
      webSearch: false,
      modelTier,
    });

    return { brief2: written.brief2, verifiedCount: selected.length };
  }
}
