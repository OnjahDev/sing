import { Injectable, Logger } from '@nestjs/common';
import { LlmService } from '../llm/llm.service';
import type { LlmModelTier } from '../app-settings/app-setting.service';
import type { VerifiedArticle } from './news-verification/news-verification.service';
import {
  articleRelevanceOutputSchema,
  type ArticleRelevanceVerdict,
} from './article-relevance.schema';
import { getBrief2NewsDefaults } from './brief2-news-defaults';

/** Options communes aux méthodes du classifieur. */
type ClassifyOptions = {
  minConfidence?: number;
  modelTier?: LlmModelTier;
  /**
   * Override de la taxonomie de signaux (ex. tests). Absent → défaut global
   * (`brief2-news-defaults.json`), identique pour tous les salons.
   */
  signalCategories?: string[];
  /**
   * Nombre maximal d'articles par appel LLM (override de test). Absent →
   * {@link DEFAULT_CHUNK_SIZE}.
   */
  chunkSize?: number;
  /**
   * Secteur du salon (`ExpoSession.sector`), si connu. Permet au classifieur de
   * distinguer une marque qui exerce plusieurs activités sans rapport (ex. Yamaha
   * motos / Yamaha pianos) : un article hors de ce secteur est écarté même si le nom
   * de marque correspond. `undefined`/vide → aucun garde-fou sectoriel (comportement
   * inchangé).
   */
  sector?: string | null;
};

/** Article retenu par le classifieur, accompagné de son verdict LLM. */
export type ClassifiedArticle = {
  article: VerifiedArticle;
  verdict: ArticleRelevanceVerdict;
};

const EXCERPT_MAX_CHARS = 600;
const DEFAULT_MIN_CONFIDENCE = 0.5;
/**
 * Taille de lot par appel LLM. Au-delà, on découpe en plusieurs appels séquentiels :
 * un trop gros lot (ex. 25-30 articles très médiatisés × extraits de 600 c.) fait
 * dépasser le timeout Mistral et fait échouer TOUT le Brief 2. Le découpage borne la
 * taille de chaque prompt ; la dédup sémantique reste appliquée sur l'ensemble fusionné.
 */
const DEFAULT_CHUNK_SIZE = 10;

/** Découpe un tableau en tranches de `size` (≥ 1). */
function chunk<T>(items: ReadonlyArray<T>, size: number): T[][] {
  const safeSize = Math.max(1, size);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Résume le secteur du salon en une phrase de contexte, ou `null` si non renseigné
 * (pas de garde-fou sectoriel dans ce cas).
 */
function buildSectorContext(sector?: string | null): string | null {
  const cleanSector = sector?.trim() || null;
  return cleanSector ? `secteur « ${cleanSector} »` : null;
}

function buildRelevancePrompt(
  exhibitorName: string,
  articles: ReadonlyArray<VerifiedArticle>,
  signalCategories: ReadonlyArray<string>,
  sectorContext: string | null,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt =
    "Tu es analyste veille. Tu juges la pertinence commerciale d'articles pour un " +
    'exposant donné. Tu réponds uniquement en JSON valide selon la consigne.';

  const blocks = articles
    .map((article, index) => {
      const excerpt = (article.excerpt ?? '').slice(0, EXCERPT_MAX_CHARS);
      return `Article id=${index + 1}
URL : ${article.url}
Titre : ${article.title ?? '(non disponible)'}
Extrait : ${excerpt}`;
    })
    .join('\n\n');

  const sectorParagraph = sectorContext
    ? `Contexte salon : ${sectorContext}. Certaines marques exercent plusieurs
  activités SANS RAPPORT entre elles sous le même nom (ex. Yamaha fabrique aussi bien
  des motos que des pianos ; un article sur l'une n'a aucune valeur commerciale pour
  un salon sur l'autre). Si l'article porte sur une activité DIFFÉRENTE de ce
  secteur, réponds isAboutExhibitor: false même si le nom de marque correspond
  exactement : ce n'est pas la même activité, donc pas le bon exposant pour CE
  salon.\n\n`
    : '';

  const userPrompt = `Exposant cible : « ${exhibitorName} ».

${sectorParagraph}Pour CHAQUE article ci-dessous, juge :
- isAboutExhibitor : true UNIQUEMENT si l'article parle PRINCIPALEMENT de
  « ${exhibitorName} ». false si l'exposant n'est qu'une mention en passant, un lien
  connexe, ou si l'article porte sur le secteur / un concurrent / un autre acteur.
  Le NOM DE MARQUE compte, pas ses suffixes : « Safilo », « Safilo Group » et
  « Safilo France » désignent le MÊME exposant (ignore « France », « Group », « SAS »…).
  En revanche, une société DISTINCTE qui possède l'exposant (maison mère d'un autre
  nom, ex. un groupe qui rachète sa filiale) n'est PAS l'exposant.
- isActionable : true si c'est un signal exploitable par un commercial (nouveau
  produit, acquisition/fusion, nouveau marché, changement de stratégie, levée de
  fonds, ouverture, partenariat, distinction, bad buzz). false pour une actu
  générique, institutionnelle ou peu actionnable.
- category : une valeur parmi [${signalCategories.join(' | ')}].
- storyKey : identifiant court en kebab-case du FAIT d'actualité sous-jacent
  (ex. « rachat-spy-serengeti »). Deux articles décrivant le MÊME événement (même
  annonce / opération, vus par des médias différents) DOIVENT avoir le MÊME storyKey ;
  des événements distincts ont des storyKey distincts.
- confidence : 0 à 1.

ARTICLES
${blocks}

Réponds UNIQUEMENT avec un objet JSON valide (sans markdown) :
{
  "verdicts": [
    { "id": 1, "isAboutExhibitor": true, "isActionable": true, "category": "nouveau_produit", "storyKey": "rachat-spy-serengeti", "confidence": 0.9 }
  ]
}
Donne exactement un verdict par article, en reprenant l'« id » (numéro) de chaque article.`;

  return { systemPrompt, userPrompt };
}

/**
 * Classifieur LLM de pertinence (filet « précision » du pipeline Brief 2).
 *
 * Là où le garde-fou « nom présent » ne sait dire que « l'exposant est mentionné »,
 * ce classifieur juge si l'article **parle vraiment de l'exposant** et constitue un
 * **signal commercial actionnable** — en un **seul appel** (batch) pour limiter la
 * latence (la file LLM est en concurrence 1 par défaut).
 */
@Injectable()
export class ArticleRelevanceClassifier {
  private readonly logger = new Logger(ArticleRelevanceClassifier.name);

  constructor(private readonly llm: LlmService) {}

  async filter(
    exhibitorName: string,
    articles: ReadonlyArray<VerifiedArticle>,
    options?: ClassifyOptions,
  ): Promise<VerifiedArticle[]> {
    const classified = await this.classify(exhibitorName, articles, options);
    return classified.map((entry) => entry.article);
  }

  /**
   * Comme {@link filter}, mais expose aussi le verdict LLM de chaque article retenu
   * (catégorie, storyKey, confiance) — utile pour le diagnostic du choix d'articles.
   */
  async classify(
    exhibitorName: string,
    articles: ReadonlyArray<VerifiedArticle>,
    options?: ClassifyOptions,
  ): Promise<ClassifiedArticle[]> {
    if (articles.length === 0) {
      return [];
    }
    const minConfidence = options?.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
    const signalCategories =
      options?.signalCategories && options.signalCategories.length > 0
        ? options.signalCategories
        : getBrief2NewsDefaults().signalCategories;

    // Découpe en lots séquentiels : chaque appel ne juge que `chunkSize` articles
    // (prompt borné → pas de timeout). Les verdicts sont rapprochés par index 1-based
    // PROPRE AU LOT (le LLM renumérote à 1 dans chaque appel), puis reprojetés sur
    // l'index GLOBAL de l'article. Le rapprochement reste par index (pas par URL) :
    // le LLM réécrit parfois l'URL fournie.
    const chunkSize = options?.chunkSize ?? DEFAULT_CHUNK_SIZE;
    const sectorContext = buildSectorContext(options?.sector);
    const verdictByIndex = new Map<number, ArticleRelevanceVerdict>();
    let offset = 0;
    for (const batch of chunk(articles, chunkSize)) {
      const { systemPrompt, userPrompt } = buildRelevancePrompt(
        exhibitorName,
        batch,
        signalCategories,
        sectorContext,
      );
      const output = await this.llm.generate({
        systemPrompt,
        userPrompt,
        modelTier: options?.modelTier,
        schema: articleRelevanceOutputSchema,
        webSearch: false,
      });
      for (const verdict of output.verdicts) {
        const globalIndex = offset + (verdict.id - 1);
        // Ignore tout id hors de la fenêtre du lot (LLM qui hallucine un id).
        if (globalIndex >= offset && globalIndex < offset + batch.length) {
          verdictByIndex.set(globalIndex, verdict);
        }
      }
      offset += batch.length;
    }

    const seenStory = new Set<string>();
    const kept: ClassifiedArticle[] = [];

    // Articles parcourus dans l'ordre reçu (date décroissante) : on garde donc
    // l'occurrence la plus récente de chaque fait d'actualité.
    for (const [index, article] of articles.entries()) {
      const verdict = verdictByIndex.get(index);
      // Verdict absent (LLM qui n'a pas jugé cet article) → exclu : mieux vaut un
      // faux négatif qu'un article hors-sujet glissé dans le brief commercial.
      if (!verdict) {
        continue;
      }
      if (
        !verdict.isAboutExhibitor ||
        !verdict.isActionable ||
        verdict.confidence < minConfidence
      ) {
        continue;
      }

      // Dédup sémantique : un seul article par fait d'actualité (storyKey).
      // storyKey peut être null (LLM) → repli sur l'URL (dédup au pire par article).
      const storyKey = (verdict.storyKey ?? '').trim() || article.url;
      if (seenStory.has(storyKey)) {
        continue;
      }
      seenStory.add(storyKey);
      kept.push({ article, verdict });
    }

    this.logger.debug(
      `Pertinence « ${exhibitorName} » : ${kept.length}/${articles.length} article(s) retenu(s) (après dédup sémantique)`,
    );
    return kept;
  }
}
