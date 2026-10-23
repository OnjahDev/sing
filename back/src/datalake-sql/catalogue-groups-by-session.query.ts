export const CATALOGUE_GROUPS_BY_SESSION_SQL = `
SELECT
  LTRIM(RTRIM(p.[code_marketing])) AS code_marketing,
  LTRIM(RTRIM(p.[article_nom_kli])) AS article_nom_kli,
  LTRIM(RTRIM(p.[produit_code_kli])) AS produit_code_kli,
  LTRIM(RTRIM(p.[sous_famille])) AS sous_famille,
  LTRIM(RTRIM(p.[sous_sous_famille])) AS sous_sous_famille,
  LTRIM(RTRIM(p.[famille])) AS family_short,
  LTRIM(RTRIM(p.[article_nom])) AS article_nom,
  LTRIM(RTRIM(p.[Libelle_En])) AS name_en
FROM [dwh].[mvp_ai_vas_produit] AS p
-- Ticket #46: a product flagged invisible front AND back in Klipso is withdrawn from
-- sale and never seeds a catalogue group. Invisible front only / back only stay.
LEFT JOIN [klipso].[produit] AS kp ON kp.[Id] = p.[produit_id_kli]
-- WORKAROUND(session_nom_gc-null): repli session_nom quand session_nom_gc NULL/vide
-- (ex. RETROMOBILE 2027). ROLLBACK dès que le lake est propre : revenir au filtre
-- session_nom_gc = @session seul. Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md
WHERE COALESCE(NULLIF(LTRIM(RTRIM(p.[session_nom_gc])), N''), p.[session_nom]) = @session
  AND NULLIF(LTRIM(RTRIM(p.[code_marketing])), N'') IS NOT NULL
  AND NULLIF(LTRIM(RTRIM(p.[produit_code_kli])), N'') IS NOT NULL
  AND NOT (ISNULL(kp.[x_Invisible_Front], 0) = 1 AND ISNULL(kp.[x_Invisible_Back], 0) = 1)
ORDER BY p.[code_marketing], p.[produit_code_kli]
`;

export type CatalogueGroupRow = {
  code_marketing: string;
  article_nom_kli: string;
  produit_code_kli: string;
  sous_famille: string | null;
  sous_sous_famille: string | null;
  family_short: string | null;
  article_nom: string | null;
  name_en: string | null;
};
