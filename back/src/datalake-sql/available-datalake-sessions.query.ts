export const DISTINCT_DATALAKE_SESSIONS_SQL = `
SELECT DISTINCT LTRIM(RTRIM(p.[Session])) AS session_label
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE NULLIF(LTRIM(RTRIM(p.[Session])), N'') IS NOT NULL
ORDER BY session_label
`;

export type DistinctDatalakeSessionRow = {
  session_label: string;
};

// WORKAROUND(session_nom_gc-null): le lake laisse session_nom_gc NULL pour certaines
// éditions récentes (ex. RETROMOBILE 2027) alors que session_nom est rempli. Sans repli,
// l'auto-découverte du code analytique échoue et le front invente un code faux
// (ex. ARETROMOB27). Repli sur session_nom (chaîne vide traitée comme manquante).
// ROLLBACK dès que dwh.mvp_ai_vas_produit est propre : revenir à
// `WHERE p.[session_nom_gc] = @session`. Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md
export const SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL = `
SELECT DISTINCT TOP 1 LTRIM(RTRIM(p.[session_code_analytique])) AS code_analytique
FROM [dwh].[mvp_ai_vas_produit] AS p
WHERE COALESCE(NULLIF(LTRIM(RTRIM(p.[session_nom_gc])), N''), p.[session_nom]) = @session
  AND NULLIF(LTRIM(RTRIM(p.[session_code_analytique])), N'') IS NOT NULL
`;

export type SessionCodeAnalytiqueRow = {
  code_analytique: string;
};
