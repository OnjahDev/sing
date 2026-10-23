import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import type { ExhibitorWithPrioBatch } from './exhibitor-prio.helpers';
import type { ExhibitorPrioritizedFilter } from './exhibitor-prio-list';
import type { ExhibitorPrioritizedSortInput } from '../generated/graphql';
import { buildPrefixTsQuery } from './product-catalog.search-query';
import { salespersonPortfolioScopeSql } from '../lib/exhibitor-sales-portfolio';
import {
  cursorForSqlListRow,
  listPrioritizedExhibitorsSql,
  loadExhibitorsWithPrioByIds,
  resolveExhibitorPrioritizedSort,
} from './exhibitor-prio-sql-list';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const MAX_EXHIBITORS_PRIORITIZED = 5000;

export type SalespersonGql = {
  id: string;
  email: string;
  name: string;
  assignedExhibitorCount: number;
};

export type SalespersonScoredExhibitorEdge = {
  cursor: string;
  rank: number;
  score: number;
  exhibitor: ExhibitorWithPrioBatch;
};

export type SalespersonScoredExhibitorConnection = {
  edges: SalespersonScoredExhibitorEdge[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  maxScore: number;
};

function mapSalespersonRow(row: {
  id: string;
  email: string;
  name: string;
  _count: { exhibitors: number; secondaryExhibitors: number };
}): SalespersonGql {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    assignedExhibitorCount:
      row._count.exhibitors + row._count.secondaryExhibitors,
  };
}

@Injectable()
export class SalespersonCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<SalespersonGql | null> {
    const row = await this.prisma.salesperson.findUnique({
      where: { id: id.trim() },
      include: {
        _count: {
          select: {
            exhibitors: { where: { deleted: false } },
            secondaryExhibitors: { where: { deleted: false } },
          },
        },
      },
    });
    return row ? mapSalespersonRow(row) : null;
  }

  async listPaged(params: {
    first?: number | null;
    after?: string | null;
    search?: string | null;
  }): Promise<{ nodes: SalespersonGql[]; hasNextPage: boolean }> {
    const take = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) + 1;
    const after = params.after?.trim() || null;
    const searchTrimmed = params.search?.trim() ?? '';

    const where: Prisma.SalespersonWhereInput =
      searchTrimmed.length > 0
        ? {
            OR: [
              {
                email: {
                  contains: searchTrimmed,
                  mode: 'insensitive',
                },
              },
              {
                name: {
                  contains: searchTrimmed,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {};

    const cursorArgs: Pick<Prisma.SalespersonFindManyArgs, 'cursor' | 'skip'> =
      after != null ? { cursor: { id: after }, skip: 1 } : {};

    const rows = await this.prisma.salesperson.findMany({
      where,
      ...cursorArgs,
      take,
      orderBy: { id: 'asc' },
      include: {
        _count: {
          select: {
            exhibitors: { where: { deleted: false } },
            secondaryExhibitors: { where: { deleted: false } },
          },
        },
      },
    });

    const hasNextPage = rows.length === take;
    const slice = hasNextPage ? rows.slice(0, take - 1) : rows;
    return {
      nodes: slice.map(mapSalespersonRow),
      hasNextPage,
    };
  }

  /**
   * Exposants du commercial : score produit agrégé (`score` / `maxScore`),
   * tri par rang prio import (croissant), exposants sans prio en dernier,
   * pagination curseur (sortRank, id).
   */
  async listScoredExhibitorsForSalesperson(params: {
    sessionId?: string | null;
    salespersonId: string;
    first?: number | null;
    after?: string | null;
    search?: string | null;
    sort?: ExhibitorPrioritizedSortInput | null;
    filter?: ExhibitorPrioritizedFilter | null;
  }): Promise<SalespersonScoredExhibitorConnection> {
    const pageSize = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    const afterRaw = params.after?.trim() || null;
    const resolvedSort = resolveExhibitorPrioritizedSort(params.sort);
    const searchTrimmed = params.search?.trim() ?? '';
    const hasSearch = searchTrimmed.length > 0;
    const salespersonId = params.salespersonId.trim();
    const sessionId = params.sessionId?.trim() || defaultSessionIdFromEnv();

    const tsQuery = hasSearch ? buildPrefixTsQuery(searchTrimmed) : null;
    if (hasSearch && tsQuery == null) {
      return {
        edges: [],
        pageInfo: { hasNextPage: false, endCursor: null },
        maxScore: 0,
      };
    }

    const searchSql =
      tsQuery && tsQuery.length > 0
        ? Prisma.sql`AND e.search_document @@ to_tsquery('simple', ${tsQuery})`
        : Prisma.empty;

    const maxRow = await this.prisma.$queryRaw<{ max_score: number | null }[]>`
      WITH score_by_exhibitor AS (
        SELECT e.id,
          COALESCE(sum_sub.total, 0)::double precision AS total
        FROM expo_exhibitor e
        LEFT JOIN (
          SELECT s."exhibitorId", SUM(s.score)::double precision AS total
          FROM expo_exhibitor_product_score s
          INNER JOIN expo_product p ON p.id = s."productId"
            AND p."isActive" = true
            AND p."hiddenInBackOffice" = false
          GROUP BY s."exhibitorId"
        ) sum_sub ON sum_sub."exhibitorId" = e.id
        WHERE e.session_id = ${sessionId}
        AND e.deleted = false
        ${salespersonPortfolioScopeSql(salespersonId)}
        ${searchSql}
      )
      SELECT MAX(total)::double precision AS max_score FROM score_by_exhibitor
    `;
    const maxScore = maxRow[0]?.max_score ?? 0;

    const sqlResult = await listPrioritizedExhibitorsSql(this.prisma, {
      sessionId,
      first: pageSize,
      after: afterRaw,
      sort: params.sort,
      filter: params.filter,
      salespersonId,
      searchTsQuery: tsQuery,
      maxRows: MAX_EXHIBITORS_PRIORITIZED,
    });

    if (sqlResult.exhibitorIds.length === 0) {
      return {
        edges: [],
        pageInfo: { hasNextPage: sqlResult.hasNextPage, endCursor: null },
        maxScore,
      };
    }

    const byId = await loadExhibitorsWithPrioByIds(
      this.prisma,
      sessionId,
      sqlResult.exhibitorIds,
    );

    const scoreRows = await this.prisma.$queryRaw<
      { id: string; score: number }[]
    >`
      WITH score_by_exhibitor AS (
        SELECT e.id,
          COALESCE(sum_sub.total, 0)::double precision AS total
        FROM expo_exhibitor e
        LEFT JOIN (
          SELECT s."exhibitorId", SUM(s.score)::double precision AS total
          FROM expo_exhibitor_product_score s
          INNER JOIN expo_product p ON p.id = s."productId"
            AND p."isActive" = true
            AND p."hiddenInBackOffice" = false
          GROUP BY s."exhibitorId"
        ) sum_sub ON sum_sub."exhibitorId" = e.id
        WHERE e.id IN (${Prisma.join(
          sqlResult.exhibitorIds.map((id) => Prisma.sql`${id}`),
        )})
      )
      SELECT id, total AS score FROM score_by_exhibitor
    `;
    const scoreById = new Map(scoreRows.map((r) => [r.id, r.score] as const));

    const edges: SalespersonScoredExhibitorEdge[] = sqlResult.exhibitorIds.map(
      (id, index) => {
        const exhibitor = byId.get(id);
        if (!exhibitor) {
          throw new Error(`Exposant introuvable après tri SQL: ${id}`);
        }
        const listRank = sqlResult.ranks[index];
        return {
          cursor: cursorForSqlListRow(listRank, id, resolvedSort),
          rank: listRank,
          score: scoreById.get(id) ?? 0,
          exhibitor,
        };
      },
    );

    const hasNextPage = sqlResult.hasNextPage;
    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor,
      },
      maxScore,
    };
  }
}
