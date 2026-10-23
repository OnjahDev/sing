export const TAXONOMY_DISTINCT_IMPLANTATION_SQL = `
SELECT DISTINCT LTRIM(RTRIM(p.[Secteur d'implantation client])) AS label_fr
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE p.[Session] = @session
  AND NULLIF(LTRIM(RTRIM(p.[Secteur d'implantation client])), N'') IS NOT NULL
ORDER BY label_fr
`;

export const TAXONOMY_DISTINCT_ACTIVITY_CATEGORY_SQL = `
SELECT DISTINCT LTRIM(RTRIM(p.[Domaine d'activité catégorie])) AS label_fr
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE p.[Session] = @session
  AND NULLIF(LTRIM(RTRIM(p.[Domaine d'activité catégorie])), N'') IS NOT NULL
ORDER BY label_fr
`;

export const TAXONOMY_DISTINCT_ACTIVITY_DOMAIN_SQL = `
SELECT DISTINCT LTRIM(RTRIM(p.[Domaine d'activité])) AS label_fr
FROM [dwh].[mvp_ai_vas_prospection] AS p
WHERE p.[Session] = @session
  AND NULLIF(LTRIM(RTRIM(p.[Domaine d'activité])), N'') IS NOT NULL
ORDER BY label_fr
`;

export type TaxonomyDistinctRow = { label_fr: string };
