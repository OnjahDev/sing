import { Prisma, type Exhibitor, type ExhibitorPrio } from '@prisma/client';
import { salespersonPortfolioScopeSql } from '../lib/exhibitor-sales-portfolio';
import { PRIO_SORT_MISSING_RANK } from './exhibitor-prio.helpers';
import type { ExhibitorPrioritizedFilter } from './exhibitor-prio-list';

export type ExhibitorPrioritizedSortField =
  | 'COMPANY_NAME'
  | 'COUNTRY'
  | 'SF_STATUS'
  | 'PROSPECTION_STATE'
  | 'INCREMENT_VAS'
  | 'CA_HORS_VAS'
  | 'CA_VAS'
  | 'SURFACE_STAND_NU'
  | 'SURFACE_STAND_NU_PREC'
  | 'SURFACE_DELTA'
  | 'CA_HORS_VAS_PREC'
  | 'CA_VAS_PREC'
  | 'ANNEE_PARTICIPATION_PREC'
  | 'POTENTIEL_VAS';

export type SortDirection = 'ASC' | 'DESC';

export type ExhibitorPrioritizedSortInput = {
  field: ExhibitorPrioritizedSortField;
  direction: SortDirection;
};

export type ResolvedExhibitorPrioritizedSort =
  | { mode: 'default' }
  | {
      mode: 'field';
      field: ExhibitorPrioritizedSortField;
      direction: SortDirection;
    };

export type PrioSqlListRow = {
  list_rank: number;
  exhibitor_id: string;
};

const CURSOR_VERSION = 7;

export function resolveExhibitorPrioritizedSort(
  sort: ExhibitorPrioritizedSortInput | null | undefined,
): ResolvedExhibitorPrioritizedSort {
  if (sort?.field && sort?.direction) {
    return {
      mode: 'field',
      field: sort.field,
      direction: sort.direction,
    };
  }
  return { mode: 'default' };
}

function parseFilterDecimal(
  raw: string | null | undefined,
): Prisma.Decimal | null {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    return new Prisma.Decimal(trimmed);
  } catch {
    return null;
  }
}

/** Expression SQL du code pays affiché (affilié prioritaire). */
export function exhibitorCountryCodeSql(): Prisma.Sql {
  return Prisma.sql`COALESCE(NULLIF(TRIM(e.affiliated_country), ''), NULLIF(TRIM(e.country), ''), '')`;
}

function normalizedCountryCodes(
  countries: string[] | null | undefined,
): string[] {
  if (!countries?.length) {
    return [];
  }
  return [
    ...new Set(
      countries
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c.length === 2),
    ),
  ];
}

export function buildSfStatusFilterSql(
  statuses: string[] | null | undefined,
): Prisma.Sql | null {
  if (!statuses?.length) {
    return null;
  }
  const hasNa = statuses.includes('NA');
  const others = statuses.filter((s) => s !== 'NA');
  if (hasNa && others.length > 0) {
    return Prisma.sql`AND (e.sf_status IS NULL OR e.sf_status::text IN (${Prisma.join(
      others.map((s) => Prisma.sql`${s}`),
    )}))`;
  }
  if (hasNa) {
    return Prisma.sql`AND e.sf_status IS NULL`;
  }
  if (others.length > 0) {
    return Prisma.sql`AND e.sf_status::text IN (${Prisma.join(
      others.map((s) => Prisma.sql`${s}`),
    )})`;
  }
  return null;
}

/** Filtre discret sur l'état de prospection ; OR entre valeurs (miroir du statut VAS). */
export function buildProspectionStateFilterSql(
  states: string[] | null | undefined,
): Prisma.Sql | null {
  if (!states?.length) {
    return null;
  }
  return Prisma.sql`AND e.prospection_state::text IN (${Prisma.join(
    states.map((s) => Prisma.sql`${s}`),
  )})`;
}

/**
 * Filtre prospect/inscrit. `INSCRIT_ENREGISTRE` (et, par tolérance, l'état non encore
 * importé `NULL`) = inscrit ; tout autre état non-null = prospect. Le repli `NULL = inscrit`
 * reflète le périmètre actuel (le catalogue ne contient que des comptes inscrits tant que
 * vas_recommender n'a pas importé les prospects).
 */
export function buildProspectScopeFilterSql(
  scope: string | null | undefined,
): Prisma.Sql | null {
  if (scope === 'PROSPECTS') {
    return Prisma.sql`AND e.prospection_state IS NOT NULL AND e.prospection_state::text <> 'INSCRIT_ENREGISTRE'`;
  }
  if (scope === 'INSCRITS') {
    return Prisma.sql`AND (e.prospection_state IS NULL OR e.prospection_state::text = 'INSCRIT_ENREGISTRE')`;
  }
  return null;
}

type DecimalRangeSpec = {
  min?: string | null;
  max?: string | null;
  columnSql: Prisma.Sql;
};

function appendDecimalRange(
  parts: Prisma.Sql[],
  spec: DecimalRangeSpec,
): boolean {
  const min = parseFilterDecimal(spec.min);
  const max = parseFilterDecimal(spec.max);
  if (min == null && max == null) {
    return false;
  }
  if (min != null) {
    parts.push(Prisma.sql`AND ${spec.columnSql} >= ${min}`);
  }
  if (max != null) {
    parts.push(Prisma.sql`AND ${spec.columnSql} <= ${max}`);
  }
  return true;
}

type IntRangeSpec = {
  min?: number | null;
  max?: number | null;
  columnSql: Prisma.Sql;
};

function appendIntRange(parts: Prisma.Sql[], spec: IntRangeSpec): boolean {
  const { min, max } = spec;
  if (min == null && max == null) {
    return false;
  }
  if (min != null) {
    parts.push(Prisma.sql`AND ${spec.columnSql} >= ${min}`);
  }
  if (max != null) {
    parts.push(Prisma.sql`AND ${spec.columnSql} <= ${max}`);
  }
  return true;
}

/** Fragments SQL `AND …` pour les filtres de colonnes (liste priorisée). */
export function buildPrioFilterSql(
  filter: ExhibitorPrioritizedFilter | null | undefined,
): Prisma.Sql {
  if (!filter) {
    return Prisma.empty;
  }

  const parts: Prisma.Sql[] = [];
  let needsPrioRow = false;

  const countries = normalizedCountryCodes(filter.countries ?? null);
  if (countries.length > 0) {
    parts.push(
      Prisma.sql`AND ${exhibitorCountryCodeSql()} IN (${Prisma.join(
        countries.map((c) => Prisma.sql`${c}`),
      )})`,
    );
  }

  const statusSql = buildSfStatusFilterSql(filter.sfStatuses ?? null);
  if (statusSql != null) {
    parts.push(statusSql);
  }

  const prospectionSql = buildProspectionStateFilterSql(
    filter.prospectionStates ?? null,
  );
  if (prospectionSql != null) {
    parts.push(prospectionSql);
  }

  const scopeSql = buildProspectScopeFilterSql(filter.prospectScope ?? null);
  if (scopeSql != null) {
    parts.push(scopeSql);
  }

  const decimalRanges: DecimalRangeSpec[] = [
    {
      min: filter.minIncrementVas,
      max: filter.maxIncrementVas,
      columnSql: Prisma.sql`p."incrementVas"`,
    },
    {
      min: filter.minCaHorsVas,
      max: filter.maxCaHorsVas,
      columnSql: Prisma.sql`p."caHorsVas"`,
    },
    {
      min: filter.minCaVas,
      max: filter.maxCaVas,
      columnSql: Prisma.sql`p."caVas"`,
    },
    {
      min: filter.minSurfaceStandNu,
      max: filter.maxSurfaceStandNu,
      columnSql: Prisma.sql`p."surfaceStandNu"`,
    },
    {
      min: filter.minSurfaceStandNuPrec,
      max: filter.maxSurfaceStandNuPrec,
      columnSql: Prisma.sql`p."surfaceStandNuPrec"`,
    },
    {
      min: filter.minSurfaceDelta,
      max: filter.maxSurfaceDelta,
      columnSql: Prisma.sql`p.surface_delta`,
    },
    {
      min: filter.minCaHorsVasPrec,
      max: filter.maxCaHorsVasPrec,
      columnSql: Prisma.sql`p."caHorsVasPrec"`,
    },
    {
      min: filter.minCaVasPrec,
      max: filter.maxCaVasPrec,
      columnSql: Prisma.sql`p."caVasPrec"`,
    },
    {
      min: filter.minPotentielVas,
      max: filter.maxPotentielVas,
      columnSql: Prisma.sql`p."potentielVas"`,
    },
  ];

  for (const range of decimalRanges) {
    if (appendDecimalRange(parts, range)) {
      needsPrioRow = true;
    }
  }

  if (
    appendIntRange(parts, {
      min: filter.minAnneeParticipationPrec,
      max: filter.maxAnneeParticipationPrec,
      columnSql: Prisma.sql`p."anneeParticipationPrec"`,
    })
  ) {
    needsPrioRow = true;
  }

  if (needsPrioRow) {
    parts.unshift(Prisma.sql`AND p.id IS NOT NULL`);
  }

  if (parts.length === 0) {
    return Prisma.empty;
  }
  return Prisma.join(parts, ' ');
}

function sortDirectionSql(direction: SortDirection): Prisma.Sql {
  return direction === 'DESC' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
}

function nullsSql(direction: SortDirection): Prisma.Sql {
  return direction === 'DESC'
    ? Prisma.sql`NULLS FIRST`
    : Prisma.sql`NULLS LAST`;
}

/** Expressions de tri exposées dans le CTE `ranked`. */
function orderByParts(sort: ResolvedExhibitorPrioritizedSort): Prisma.Sql[] {
  if (sort.mode !== 'field') {
    return [Prisma.sql`sort_prio_rank ASC`, Prisma.sql`exhibitor_id ASC`];
  }
  const dir = sortDirectionSql(sort.direction);
  const nulls = nullsSql(sort.direction);
  const tie = Prisma.sql`exhibitor_id ${dir}`;

  switch (sort.field) {
    case 'COMPANY_NAME':
      return [Prisma.sql`company_name ${dir}`, tie];
    case 'COUNTRY':
      return [Prisma.sql`sort_country ${dir} ${nulls}`, tie];
    case 'SF_STATUS':
      return [Prisma.sql`sort_sf_status ${dir} ${nulls}`, tie];
    case 'PROSPECTION_STATE':
      return [Prisma.sql`sort_prospection_state ${dir} ${nulls}`, tie];
    case 'INCREMENT_VAS':
      return [Prisma.sql`increment_vas ${dir} ${nulls}`, tie];
    case 'CA_HORS_VAS':
      return [Prisma.sql`ca_hors_vas ${dir} ${nulls}`, tie];
    case 'CA_VAS':
      return [Prisma.sql`ca_vas ${dir} ${nulls}`, tie];
    case 'SURFACE_STAND_NU':
      return [Prisma.sql`surface_stand_nu ${dir} ${nulls}`, tie];
    case 'SURFACE_STAND_NU_PREC':
      return [Prisma.sql`surface_stand_nu_prec ${dir} ${nulls}`, tie];
    case 'SURFACE_DELTA':
      return [Prisma.sql`surface_delta ${dir} ${nulls}`, tie];
    case 'CA_HORS_VAS_PREC':
      return [Prisma.sql`ca_hors_vas_prec ${dir} ${nulls}`, tie];
    case 'CA_VAS_PREC':
      return [Prisma.sql`ca_vas_prec ${dir} ${nulls}`, tie];
    case 'ANNEE_PARTICIPATION_PREC':
      return [Prisma.sql`annee_participation_prec ${dir} ${nulls}`, tie];
    case 'POTENTIEL_VAS':
      return [Prisma.sql`potentiel_vas ${dir} ${nulls}`, tie];
    default:
      return [Prisma.sql`sort_prio_rank ASC`, Prisma.sql`exhibitor_id ASC`];
  }
}

export type PrioListCursorV7 = {
  sort: ResolvedExhibitorPrioritizedSort;
  listRank: number;
  exhibitorId: string;
};

export function encodePrioListCursorV7(cursor: PrioListCursorV7): string {
  const sortPayload =
    cursor.sort.mode === 'default'
      ? ({ mode: 'default' } as const)
      : ({
          mode: 'field' as const,
          field: cursor.sort.field,
          direction: cursor.sort.direction,
        } as const);
  return Buffer.from(
    JSON.stringify({
      v: CURSOR_VERSION,
      sort: sortPayload,
      listRank: cursor.listRank,
      exhibitorId: cursor.exhibitorId,
    }),
    'utf-8',
  ).toString('base64url');
}

export function decodePrioListCursorV7(
  after: string | null,
  expected: ResolvedExhibitorPrioritizedSort,
): PrioListCursorV7 | null {
  if (after == null || after.length === 0) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(after, 'base64url').toString('utf-8'),
    ) as {
      v?: unknown;
      sort?: { mode?: string; field?: string; direction?: string };
      listRank?: unknown;
      exhibitorId?: unknown;
    };
    if (parsed.v !== CURSOR_VERSION) {
      return null;
    }
    const resolved = parseCursorSort(parsed.sort);
    if (!sortsMatch(resolved, expected)) {
      return null;
    }
    if (
      typeof parsed.listRank !== 'number' ||
      !Number.isFinite(parsed.listRank) ||
      typeof parsed.exhibitorId !== 'string' ||
      parsed.exhibitorId.length === 0
    ) {
      return null;
    }
    return {
      sort: resolved,
      listRank: parsed.listRank,
      exhibitorId: parsed.exhibitorId,
    };
  } catch {
    return null;
  }
}

function parseCursorSort(
  raw: { mode?: string; field?: string; direction?: string } | undefined,
): ResolvedExhibitorPrioritizedSort {
  if (raw?.mode === 'field' && raw.field && raw.direction) {
    return {
      mode: 'field',
      field: raw.field as ExhibitorPrioritizedSortField,
      direction: raw.direction as SortDirection,
    };
  }
  return { mode: 'default' };
}

function sortsMatch(
  a: ResolvedExhibitorPrioritizedSort,
  b: ResolvedExhibitorPrioritizedSort,
): boolean {
  if (a.mode === 'default' && b.mode === 'default') {
    return true;
  }
  if (a.mode !== 'field' || b.mode !== 'field') {
    return false;
  }
  return a.field === b.field && a.direction === b.direction;
}

export type ListPrioritizedExhibitorsSqlParams = {
  sessionId: string;
  first: number;
  after: string | null;
  sort: ExhibitorPrioritizedSortInput | null | undefined;
  filter?: ExhibitorPrioritizedFilter | null;
  /** Filtre commercial (portée salesperson). */
  salespersonId?: string | null;
  /** Recherche plein texte sur `search_document` (carte d'identité indexée à l'import). */
  searchTsQuery?: string | null;
  exhibitorIds?: string[] | null;
  maxRows: number;
};

export type ListPrioritizedExhibitorsSqlResult = {
  exhibitorIds: string[];
  ranks: number[];
  hasNextPage: boolean;
};

export async function listPrioritizedExhibitorsSql(
  prisma: {
    $queryRaw: <T>(
      query: TemplateStringsArray,
      ...values: unknown[]
    ) => Promise<T>;
  },
  params: ListPrioritizedExhibitorsSqlParams,
): Promise<ListPrioritizedExhibitorsSqlResult> {
  const resolvedSort = resolveExhibitorPrioritizedSort(params.sort);
  const cursor = decodePrioListCursorV7(params.after, resolvedSort);
  const afterRank = cursor?.listRank ?? 0;
  const take = params.first + 1;

  const scopeSql = params.salespersonId
    ? salespersonPortfolioScopeSql(params.salespersonId)
    : Prisma.empty;

  const ids = params.exhibitorIds?.filter(Boolean) ?? [];
  const idsSql =
    ids.length > 0
      ? Prisma.sql`AND e.id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}`))})`
      : Prisma.empty;

  const tsQuery = params.searchTsQuery?.trim();
  const searchTsSql =
    tsQuery && tsQuery.length > 0
      ? Prisma.sql`AND e.search_document @@ to_tsquery('simple', ${tsQuery})`
      : Prisma.empty;

  const filterSql = buildPrioFilterSql(params.filter);
  const orderParts = orderByParts(resolvedSort);
  const orderBySql = Prisma.join(orderParts, ', ');

  const rows = await prisma.$queryRaw<PrioSqlListRow[]>`
    WITH joined AS (
      SELECT
        e.id AS exhibitor_id,
        e."companyName" AS company_name,
        COALESCE(p.rank, ${PRIO_SORT_MISSING_RANK})::int AS sort_prio_rank,
        COALESCE(
          NULLIF(TRIM(e.affiliated_country), ''),
          NULLIF(TRIM(e.country), ''),
          ''
        ) AS sort_country,
        e.sf_status::text AS sort_sf_status,
        e.prospection_state::text AS sort_prospection_state,
        p."incrementVas" AS increment_vas,
        p."caHorsVas" AS ca_hors_vas,
        p."caVas" AS ca_vas,
        p."surfaceStandNu" AS surface_stand_nu,
        p."surfaceStandNuPrec" AS surface_stand_nu_prec,
        p.surface_delta AS surface_delta,
        p."caHorsVasPrec" AS ca_hors_vas_prec,
        p."caVasPrec" AS ca_vas_prec,
        p."anneeParticipationPrec" AS annee_participation_prec,
        p."potentielVas" AS potentiel_vas
      FROM expo_exhibitor e
      LEFT JOIN expo_exhibitor_prio p
        ON p.session_id = ${params.sessionId}
        AND TRIM(p."companyName") = TRIM(e."companyName")
      WHERE e.session_id = ${params.sessionId}
        AND e.deleted = false
        ${scopeSql}
        ${idsSql}
        ${searchTsSql}
        ${filterSql}
    ),
    ranked AS (
      SELECT
        exhibitor_id,
        ROW_NUMBER() OVER (ORDER BY ${orderBySql})::int AS list_rank
      FROM joined
      LIMIT ${params.maxRows}
    )
    SELECT exhibitor_id, list_rank
    FROM ranked
    WHERE list_rank > ${afterRank}
    ORDER BY list_rank ASC
    LIMIT ${take}
  `;

  const hasNextPage = rows.length === take;
  const page = hasNextPage ? rows.slice(0, take - 1) : rows;

  return {
    exhibitorIds: page.map((r) => r.exhibitor_id),
    ranks: page.map((r) => r.list_rank),
    hasNextPage,
  };
}

export function cursorForSqlListRow(
  listRank: number,
  exhibitorId: string,
  sort: ResolvedExhibitorPrioritizedSort,
): string {
  return encodePrioListCursorV7({ sort, listRank, exhibitorId });
}

export async function loadExhibitorsWithPrioByIds(
  prisma: {
    exhibitor: {
      findMany: (args: {
        where: { id: { in: string[] } };
      }) => Promise<Exhibitor[]>;
    };
    exhibitorPrio: {
      findMany: (args: {
        where: { sessionId: string; companyName: { in: string[] } };
      }) => Promise<ExhibitorPrio[]>;
    };
  },
  sessionId: string,
  exhibitorIds: string[],
): Promise<Map<string, Exhibitor & { _prioRow: ExhibitorPrio | null }>> {
  if (exhibitorIds.length === 0) {
    return new Map();
  }
  const exhibitors = await prisma.exhibitor.findMany({
    where: { id: { in: exhibitorIds } },
  });
  const names = [...new Set(exhibitors.map((e) => e.companyName.trim()))];
  const prios =
    names.length === 0
      ? []
      : await prisma.exhibitorPrio.findMany({
          where: { sessionId, companyName: { in: names } },
        });
  const prioByCompany = new Map(
    prios.map((p) => [p.companyName.trim(), p] as const),
  );
  const byId = new Map<
    string,
    Exhibitor & { _prioRow: ExhibitorPrio | null }
  >();
  for (const e of exhibitors) {
    byId.set(e.id, {
      ...e,
      _prioRow: prioByCompany.get(e.companyName.trim()) ?? null,
    });
  }
  return byId;
}
