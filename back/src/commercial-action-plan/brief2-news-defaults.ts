import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Défauts GLOBAUX du Brief 2 — identiques pour tous les salons, donc volontairement
 * NON configurables par salon (absents de la popup de config session). La source de
 * vérité est le fichier versionné `back/prompts/brief2-news-defaults.json`, édité par un
 * dev (modification = commit + déploiement, comme les prompts `back/prompts/*.md`).
 *
 * Ce qui reste propre au salon (presse pro sectorielle, ajouts de stopwords, seuils,
 * site officiel) vit dans `ExpoSession` et s'édite en /admin — voir `Brief2PipelineParams`.
 */
export type Brief2NewsDefaults = {
  /** Mots-clés d'enrichissement de la requête news (passe #2). */
  enrichmentKeywords: string[];
  /** Taxonomie des catégories de signaux injectée au classifieur de pertinence. */
  signalCategories: string[];
  /**
   * Mots-clés négatifs (procès, scandale, faillite…) : un article dont le titre/extrait
   * en contient un est écarté à la vérification — le brief doit outiller la vente, pas
   * exposer le client à une actualité qui le met en difficulté.
   */
  negativeKeywords: string[];
  /**
   * Socle de stopwords du garde-fou nom (universels : formes juridiques, mots de
   * structure). Inviolable : un salon ne peut qu'AJOUTER les siens, jamais retirer
   * ceux-ci (union au runtime avec `ExpoSession.newsNameStopwords`).
   */
  universalNameStopwords: string[];
};

const DEFAULTS_PATH = resolve(
  __dirname,
  '../../prompts/brief2-news-defaults.json',
);

/** Échoue clairement si une clé manque ou n'est pas une liste de chaînes non vides. */
function parseStringList(raw: unknown, key: string): string[] {
  if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string')) {
    throw new Error(
      `brief2-news-defaults.json : "${key}" doit être une liste de chaînes.`,
    );
  }
  const list = (raw as string[])
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
  if (list.length === 0) {
    throw new Error(`brief2-news-defaults.json : "${key}" est vide.`);
  }
  return list;
}

let cached: Brief2NewsDefaults | null = null;

/**
 * Charge (et met en cache) les défauts globaux du Brief 2 depuis le JSON versionné.
 * Lecture fichier au runtime — même approche que les prompts par défaut.
 */
export function getBrief2NewsDefaults(): Brief2NewsDefaults {
  if (cached) {
    return cached;
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(readFileSync(DEFAULTS_PATH, 'utf8')) as Record<
      string,
      unknown
    >;
  } catch (err) {
    throw new Error(
      `Impossible de lire ${DEFAULTS_PATH} : ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  cached = {
    enrichmentKeywords: parseStringList(
      parsed.enrichmentKeywords,
      'enrichmentKeywords',
    ),
    signalCategories: parseStringList(
      parsed.signalCategories,
      'signalCategories',
    ),
    negativeKeywords: parseStringList(
      parsed.negativeKeywords,
      'negativeKeywords',
    ),
    universalNameStopwords: parseStringList(
      parsed.universalNameStopwords,
      'universalNameStopwords',
    ),
  };
  return cached;
}
