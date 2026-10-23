import { Prisma } from '@prisma/client';
import {
  PRIO_SORT_MISSING_RANK,
  type ExhibitorWithPrioBatch,
} from './exhibitor-prio.helpers';

export type ExhibitorPrioritizedSort =
  | 'PRIO_RANK'
  | 'SURFACE_DELTA_DESC'
  | 'SURFACE_DELTA_ASC';

export type ExhibitorPrioritizedFilter = {
  countries?: string[] | null;
  sfStatuses?: string[] | null;
  /** États de prospection Salesforce ; OR entre valeurs. */
  prospectionStates?: string[] | null;
  /** Périmètre prospect/inscrit (filtre serveur) : `ALL` | `PROSPECTS` | `INSCRITS`. */
  prospectScope?: string | null;
  minIncrementVas?: string | null;
  maxIncrementVas?: string | null;
  minCaHorsVas?: string | null;
  maxCaHorsVas?: string | null;
  minCaVas?: string | null;
  maxCaVas?: string | null;
  minSurfaceStandNu?: string | null;
  maxSurfaceStandNu?: string | null;
  minSurfaceStandNuPrec?: string | null;
  maxSurfaceStandNuPrec?: string | null;
  minSurfaceDelta?: string | null;
  maxSurfaceDelta?: string | null;
  minCaHorsVasPrec?: string | null;
  maxCaHorsVasPrec?: string | null;
  minCaVasPrec?: string | null;
  maxCaVasPrec?: string | null;
  minAnneeParticipationPrec?: number | null;
  maxAnneeParticipationPrec?: number | null;
  minPotentielVas?: string | null;
  maxPotentielVas?: string | null;
};

export type PrioListScoredRow<
  T extends ExhibitorWithPrioBatch = ExhibitorWithPrioBatch,
> = {
  node: T;
  sortRank: number;
  exhibitorId: string;
  rankOneBased: number;
};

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

function hasSurfaceDeltaFilter(
  filter: ExhibitorPrioritizedFilter | null | undefined,
): boolean {
  if (!filter) {
    return false;
  }
  return (
    parseFilterDecimal(filter.minSurfaceDelta) != null ||
    parseFilterDecimal(filter.maxSurfaceDelta) != null
  );
}

export function applyPrioFilter<T extends ExhibitorWithPrioBatch>(
  rows: PrioListScoredRow<T>[],
  filter: ExhibitorPrioritizedFilter | null | undefined,
): PrioListScoredRow<T>[] {
  if (!hasSurfaceDeltaFilter(filter)) {
    return rows;
  }
  const min = parseFilterDecimal(filter?.minSurfaceDelta);
  const max = parseFilterDecimal(filter?.maxSurfaceDelta);

  return rows.filter((row) => {
    const delta = row.node._prioRow?.surfaceDelta;
    if (delta == null) {
      return false;
    }
    if (min != null && delta.lessThan(min)) {
      return false;
    }
    if (max != null && delta.greaterThan(max)) {
      return false;
    }
    return true;
  });
}

function surfaceDeltaSortKey(row: PrioListScoredRow): number {
  const delta = row.node._prioRow?.surfaceDelta;
  if (delta == null) {
    return Number.NEGATIVE_INFINITY;
  }
  return delta.toNumber();
}

export function sortPrioListRows<T extends ExhibitorWithPrioBatch>(
  rows: PrioListScoredRow<T>[],
  sort: ExhibitorPrioritizedSort = 'PRIO_RANK',
): void {
  if (sort === 'SURFACE_DELTA_DESC') {
    rows.sort((a, b) => {
      const da = surfaceDeltaSortKey(a);
      const db = surfaceDeltaSortKey(b);
      if (da !== db) {
        return db - da;
      }
      return a.exhibitorId.localeCompare(b.exhibitorId);
    });
    return;
  }
  if (sort === 'SURFACE_DELTA_ASC') {
    rows.sort((a, b) => {
      const hasA = a.node._prioRow?.surfaceDelta != null;
      const hasB = b.node._prioRow?.surfaceDelta != null;
      if (!hasA && !hasB) {
        return a.exhibitorId.localeCompare(b.exhibitorId);
      }
      if (!hasA) {
        return 1;
      }
      if (!hasB) {
        return -1;
      }
      const da = surfaceDeltaSortKey(a);
      const db = surfaceDeltaSortKey(b);
      if (da !== db) {
        return da - db;
      }
      return a.exhibitorId.localeCompare(b.exhibitorId);
    });
    return;
  }
  rows.sort((a, b) =>
    a.sortRank !== b.sortRank
      ? a.sortRank - b.sortRank
      : a.exhibitorId.localeCompare(b.exhibitorId),
  );
}

export function buildPrioListScoredRows<T extends ExhibitorWithPrioBatch>(
  nodes: T[],
): PrioListScoredRow<T>[] {
  return nodes.map((node) => ({
    node,
    sortRank: node._prioRow?.rank ?? PRIO_SORT_MISSING_RANK,
    exhibitorId: node.id,
    rankOneBased: 0,
  }));
}

export function assignRankOneBased<T extends ExhibitorWithPrioBatch>(
  rows: PrioListScoredRow<T>[],
): void {
  for (let i = 0; i < rows.length; i++) {
    rows[i].rankOneBased = i + 1;
  }
}

export type PrioListCursorV6 = {
  sort: ExhibitorPrioritizedSort;
  sortRank: number;
  surfaceDelta: string | null;
  exhibitorId: string;
};

export function encodePrioListCursorV6(cursor: PrioListCursorV6): string {
  return Buffer.from(JSON.stringify({ v: 6, ...cursor }), 'utf-8').toString(
    'base64url',
  );
}

export function decodePrioListCursor(
  after: string | null,
  expectedSort: ExhibitorPrioritizedSort,
): PrioListCursorV6 | null {
  if (after == null || after.length === 0) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(after, 'base64url').toString('utf-8'),
    ) as {
      v?: unknown;
      sort?: unknown;
      sortRank?: unknown;
      surfaceDelta?: unknown;
      exhibitorId?: unknown;
    };
    if (
      parsed.v === 6 &&
      parsed.sort === expectedSort &&
      typeof parsed.sortRank === 'number' &&
      Number.isFinite(parsed.sortRank) &&
      typeof parsed.exhibitorId === 'string' &&
      parsed.exhibitorId.length > 0 &&
      (parsed.surfaceDelta === null || typeof parsed.surfaceDelta === 'string')
    ) {
      return {
        sort: expectedSort,
        sortRank: parsed.sortRank,
        surfaceDelta:
          typeof parsed.surfaceDelta === 'string' ? parsed.surfaceDelta : null,
        exhibitorId: parsed.exhibitorId,
      };
    }
    if (
      expectedSort === 'PRIO_RANK' &&
      parsed.v === 5 &&
      typeof parsed.sortRank === 'number' &&
      Number.isFinite(parsed.sortRank) &&
      typeof parsed.exhibitorId === 'string' &&
      parsed.exhibitorId.length > 0
    ) {
      return {
        sort: 'PRIO_RANK',
        sortRank: parsed.sortRank,
        surfaceDelta: null,
        exhibitorId: parsed.exhibitorId,
      };
    }
  } catch {
    /* curseur invalide */
  }
  return null;
}

export function cursorForScoredRow(
  row: PrioListScoredRow,
  sort: ExhibitorPrioritizedSort,
): string {
  const delta = row.node._prioRow?.surfaceDelta;
  return encodePrioListCursorV6({
    sort,
    sortRank: row.sortRank,
    surfaceDelta: delta != null ? delta.toString() : null,
    exhibitorId: row.exhibitorId,
  });
}

function rowMatchesCursor(
  row: PrioListScoredRow,
  cursor: PrioListCursorV6,
  sort: ExhibitorPrioritizedSort,
): boolean {
  if (row.exhibitorId !== cursor.exhibitorId) {
    return false;
  }
  if (sort === 'PRIO_RANK') {
    return row.sortRank === cursor.sortRank;
  }
  const delta = row.node._prioRow?.surfaceDelta;
  const deltaStr = delta != null ? delta.toString() : null;
  return deltaStr === cursor.surfaceDelta;
}

export function findStartIndexAfterCursor<T extends ExhibitorWithPrioBatch>(
  rows: PrioListScoredRow<T>[],
  after: string | null,
  sort: ExhibitorPrioritizedSort,
): number {
  const c = decodePrioListCursor(after, sort);
  if (!c) {
    return 0;
  }
  const hit = rows.findIndex((row) => rowMatchesCursor(row, c, sort));
  return hit === -1 ? 0 : hit + 1;
}

export function paginatePrioListRows<T extends ExhibitorWithPrioBatch>(
  rows: PrioListScoredRow<T>[],
  params: {
    first: number;
    after: string | null;
    sort: ExhibitorPrioritizedSort;
    filter?: ExhibitorPrioritizedFilter | null;
  },
): { pageRows: PrioListScoredRow<T>[]; hasNextPage: boolean } {
  const filtered = applyPrioFilter(rows, params.filter);
  sortPrioListRows(filtered, params.sort);
  assignRankOneBased(filtered);

  const startIdx = findStartIndexAfterCursor(
    filtered,
    params.after,
    params.sort,
  );
  const take = params.first + 1;
  const pageSlice = filtered.slice(startIdx, startIdx + take);
  const hasNextPage = pageSlice.length === take;
  const pageRows = hasNextPage ? pageSlice.slice(0, take - 1) : pageSlice;

  return { pageRows, hasNextPage };
}
