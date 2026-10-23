/** Réponse normalisée du moteur vas_recommender (GET /jobs/{id}). */
export type EngineJobStatus = {
  status?: string;
  phase?: string | null;
  percent?: number | null;
  recommendations_path?: string | null;
  priorisation_path?: string | null;
  catalogue_path?: string | null;
  output?: {
    recommendations?: string | null;
    priorisation?: string | null;
    catalogue?: string | null;
  };
  error?: string | null;
};

export function engineResultPaths(j: EngineJobStatus): {
  recommendationsPath: string | null;
  priorisationPath: string | null;
  cataloguePath: string | null;
} {
  return {
    recommendationsPath:
      j.output?.recommendations ?? j.recommendations_path ?? null,
    priorisationPath: j.output?.priorisation ?? j.priorisation_path ?? null,
    cataloguePath: j.output?.catalogue ?? j.catalogue_path ?? null,
  };
}

export function engineStatusToResult(
  engineJobId: string | null | undefined,
  j: EngineJobStatus,
): {
  engineJobId?: string | null;
  status?: string;
  phase?: string | null;
  percent?: number | null;
  recommendationsPath?: string | null;
  priorisationPath?: string | null;
  cataloguePath?: string | null;
  error?: string | null;
} {
  const paths = engineResultPaths(j);
  return {
    engineJobId,
    status: j.status,
    phase: j.phase ?? null,
    percent: j.percent ?? null,
    ...paths,
    error: j.error ?? null,
  };
}
