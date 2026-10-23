import { SALON_SESSIONS_IN_SQL } from './salon-session-labels.service';

/**
 * CTE OPENJSON (prédiction cross-salon) + référentiel produit du salon.
 * Nécessite les paramètres SQL `@predJson` (NVARCHAR MAX) et `@salonSessionsJson`
 * (libellés de session du salon, voir `SalonSessionLabelsService.loadLabelsJson`).
 *
 * Le référentiel (`dwh.mvp_ai_vas_produit`, scopé aux sessions du salon selon
 * `dwh.dim_salon_v2`, toutes éditions) fait autorité sur la prédiction cross-salon : un
 * produit qu'il connaît (même avec un code marketing vide, donc explicitement hors VAS)
 * ne doit jamais être requalifié VAS par un mapping cross-salon générique. Même
 * garde-fou que `vas_recommender.extract.enrich_code_marketing` (régression réelle :
 * FISKENS / RETROMOBILE 2026, "Remise m²" / "3 faces" prédits VAS par le CSV cross-salon
 * alors que le référentiel Rétromobile les liste avec un code marketing vide).
 */
export const MARKETING_CODE_PREDICTION_CTE = `
WITH pred AS (
  SELECT product_name, marketing_code
  FROM OPENJSON(@predJson)
  WITH (
    product_name NVARCHAR(500) '$.productName',
    marketing_code NVARCHAR(50) '$.marketingCode'
  )
),
cat AS (
  SELECT
    article_nom,
    MAX(NULLIF(LTRIM(RTRIM(code_marketing)), N'')) AS code_marketing
  FROM [dwh].[mvp_ai_vas_produit]
  WHERE LTRIM(RTRIM(COALESCE(NULLIF(LTRIM(RTRIM(session_nom_gc)), N''), session_nom)))
    COLLATE Latin1_General_CI_AI ${SALON_SESSIONS_IN_SQL}
  GROUP BY article_nom
)`;

/**
 * Code marketing effectif d'une ligne de vente `v` (alias configurable).
 *
 * Priorité : code brut de la ligne > référentiel produit du salon (`cat`, fait autorité,
 * y compris quand il classe explicitement hors VAS via un code vide) > prédiction
 * cross-salon (`pred`, en dernier recours, uniquement pour les produits absents du
 * référentiel). L'appelant doit joindre `cat` en plus de `pred` (jointure sur le nom
 * de produit de la table `v`), et lier le paramètre `@salonSessionsJson`.
 */
export function enrichedMarketingCodeExpr(tableAlias = 'v'): string {
  return `COALESCE(NULLIF(LTRIM(RTRIM(${tableAlias}.[Code marketing])), N''), cat.code_marketing, CASE WHEN cat.article_nom IS NULL THEN pred.marketing_code END)`;
}
