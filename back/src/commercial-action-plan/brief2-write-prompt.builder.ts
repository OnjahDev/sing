import { COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION } from './commercial-action-plan-content.types';
import type { VerifiedArticle } from './news-verification/news-verification.service';

/**
 * Assemblage du prompt **Phase 2 (rédaction)** du pipeline Brief 2.
 *
 * La rédaction n'a **plus accès au web** : elle résume uniquement les articles déjà
 * **vérifiés** (joignables, datés depuis la page, récents) qu'on lui fournit.
 *
 * Découpage volontaire :
 * - les **consignes éditoriales** (ton, format des actus, verrous) viennent du prompt
 *   `USER_BRIEF2` **éditable en /admin**, rendu en amont (placeholder articles inclus) ;
 * - le **bloc d'articles vérifiés** ({@link formatVerifiedArticles}) et le **contrat
 *   JSON de sortie** sont assemblés **en dur** ici — couplés au schéma, ils ne doivent
 *   pas pouvoir être cassés depuis l'admin.
 */

/** Date ISO → `AAAA-MM-JJ` (la mise en forme « Mois Année » est faite par le modèle). */
function isoDay(iso: string): string {
  return iso.slice(0, 10);
}

function articleBlock(article: VerifiedArticle, index: number): string {
  return [
    `Article ${index + 1}`,
    `- Titre source : ${article.title ?? '(titre non disponible)'}`,
    `- Date de publication VÉRIFIÉE (fait foi, à ne pas recalculer) : ${isoDay(article.publishedIso)}`,
    `- URL (à citer telle quelle) : ${article.url}`,
    `- Extrait factuel : ${article.excerpt}`,
  ].join('\n');
}

/**
 * Bloc « articles vérifiés » injecté dans le prompt de rédaction (placeholder
 * `{actualites_verifiees}` du template éditable, ou ajouté en dur en garde-fou).
 */
export function formatVerifiedArticles(
  articles: ReadonlyArray<VerifiedArticle>,
): string {
  return articles
    .map((article, index) => articleBlock(article, index))
    .join('\n\n');
}

/**
 * Message de repli localisé quand aucun article n'a survécu à la vérification.
 * Remplace l'ancien comportement où le modèle pouvait halluciner faute de signal.
 */
export function buildNoSignalsBrief2(locale: string): string {
  return locale === 'en-GB'
    ? 'Few public signals: no recent, verifiable news (under 12 months) was found for this exhibitor.'
    : "Peu de signaux publics : aucune actualité récente et vérifiable (moins de 12 mois) n'a été trouvée pour cet exposant.";
}

/**
 * User prompt final de rédaction = consignes éditoriales (template `USER_BRIEF2`
 * rendu, articles déjà injectés) **+ contrat JSON en dur** (couplé au schéma).
 */
export function buildBrief2WriteUserPrompt(
  editorialPrompt: string,
  locale: string,
): string {
  return `${editorialPrompt}

## Sortie JSON (obligatoire)
Réponds UNIQUEMENT avec un objet JSON valide (sans markdown, sans commentaire) :

{
  "schemaVersion": ${COMMERCIAL_ACTION_PLAN_SCHEMA_VERSION},
  "locale": "${locale}",
  "brief2": "string — 1 à 3 actualités concaténées, séparées par une ligne vide (\\n\\n). NE PAS renvoyer un tableau."
}`;
}
