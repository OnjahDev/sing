import { z } from 'zod';

/**
 * Verdict de pertinence d'un article pour un exposant, produit par le classifieur
 * LLM (Phase « relevance » du pipeline Brief 2).
 */
export const articleRelevanceVerdictSchema = z.object({
  /**
   * Index 1-based de l'article jugé (clé de rapprochement déterministe). On ne
   * matche plus par URL : le LLM réécrit parfois l'URL, ce qui faisait échouer le
   * rapprochement et retenir par défaut des articles pourtant jugés hors-sujet.
   */
  id: z.number().int().positive(),
  /** Vrai si l'article parle PRINCIPALEMENT de l'exposant (pas une mention en passant). */
  isAboutExhibitor: z.boolean(),
  /** Vrai si c'est un signal commercial exploitable. */
  isActionable: z.boolean(),
  /**
   * Catégorie de signal (taxonomie). Tolère `null` : le LLM la laisse parfois vide
   * sur un article qu'il juge non pertinent — un seul `null` ne doit pas faire
   * échouer toute la réponse (et donc tout le brief).
   */
  category: z.string().nullish(),
  /**
   * Identifiant court du fait d'actualité — identique pour un même événement (dédup).
   * Tolère `null` (même raison que `category`) ; le classifieur retombe alors sur
   * l'URL comme clé de dédup.
   */
  storyKey: z.string().nullish(),
  /** Confiance 0 → 1. */
  confidence: z.number().min(0).max(1),
});

export const articleRelevanceOutputSchema = z.object({
  verdicts: z.array(articleRelevanceVerdictSchema),
});

export type ArticleRelevanceVerdict = z.infer<
  typeof articleRelevanceVerdictSchema
>;
export type ArticleRelevanceOutput = z.infer<
  typeof articleRelevanceOutputSchema
>;
