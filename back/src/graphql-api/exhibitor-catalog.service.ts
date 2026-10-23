import { Injectable } from '@nestjs/common';
import { type Exhibitor } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { exhibitorInSalespersonPortfolio } from '../lib/exhibitor-sales-portfolio';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import { buildPrefixTsQuery } from './product-catalog.search-query';
import type { ExhibitorWithPrioBatch } from './exhibitor-prio.helpers';
import type { ExhibitorPrioritizedFilter } from './exhibitor-prio-list';
import type { ExhibitorPrioritizedSortInput } from '../generated/graphql';
import {
  cursorForSqlListRow,
  listPrioritizedExhibitorsSql,
  loadExhibitorsWithPrioByIds,
  resolveExhibitorPrioritizedSort,
} from './exhibitor-prio-sql-list';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
/** Limite de sécurité pour le tri global (recherche ou catalogue complet). */
const MAX_EXHIBITORS_PRIORITIZED = 5000;

export type ExhibitorScope = { salespersonId: string } | null;

export type ExhibitorCatalogEdge = {
  cursor: string;
  node: ExhibitorWithPrioBatch;
  rank: number;
};

@Injectable()
export class ExhibitorCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async findByCompanyName(
    companyName: string,
    sessionId: string = defaultSessionIdFromEnv(),
  ): Promise<Exhibitor> {
    const trimmed = companyName.trim();
    if (!trimmed) {
      throw new Error('Nom d’exposant vide');
    }
    // Scopé session : un même nom de compte peut exister dans plusieurs salons.
    // `deleted: false` exclut les doublons SF marqués « à supprimer » (sinon un homonyme
    // fantôme fait échouer la résolution ci-dessous avec « plusieurs exposants trouvés »).
    const matches = await this.prisma.exhibitor.findMany({
      where: { companyName: trimmed, sessionId, deleted: false },
    });
    if (matches.length === 0) {
      throw new Error(`Aucun exposant trouvé pour « ${trimmed} »`);
    }
    if (matches.length > 1) {
      throw new Error(
        `Plusieurs exposants trouvés pour « ${trimmed} » (${matches.length})`,
      );
    }
    return matches[0];
  }

  async findById(
    id: string,
    scope: ExhibitorScope = null,
  ): Promise<Exhibitor | null> {
    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id },
    });
    if (!exhibitor) {
      return null;
    }
    if (
      scope &&
      !exhibitorInSalespersonPortfolio(exhibitor, scope.salespersonId)
    ) {
      return null;
    }
    return exhibitor;
  }

  /**
   * Liste paginée : tri SQL (défaut = rang prio import croissant),
   * rang d’edge = position 1-based dans la liste triée.
   */
  async listPaged(params: {
    sessionId?: string | null;
    first?: number | null;
    after?: string | null;
    search?: string | null;
    scope?: ExhibitorScope;
    sort?: ExhibitorPrioritizedSortInput | null;
    filter?: ExhibitorPrioritizedFilter | null;
  }): Promise<{ edges: ExhibitorCatalogEdge[]; hasNextPage: boolean }> {
    const pageSize = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
    const after = params.after?.trim() || null;
    const searchTrimmed = params.search?.trim() ?? '';
    const scope = params.scope ?? null;
    const sessionId = params.sessionId?.trim() || defaultSessionIdFromEnv();
    const resolvedSort = resolveExhibitorPrioritizedSort(params.sort);

    const tsQuery =
      searchTrimmed.length > 0 ? buildPrefixTsQuery(searchTrimmed) : null;
    if (searchTrimmed.length > 0 && tsQuery == null) {
      return { edges: [], hasNextPage: false };
    }

    const sqlResult = await listPrioritizedExhibitorsSql(this.prisma, {
      sessionId,
      first: pageSize,
      after,
      sort: params.sort,
      filter: params.filter,
      salespersonId: scope?.salespersonId ?? null,
      searchTsQuery: tsQuery,
      maxRows: MAX_EXHIBITORS_PRIORITIZED,
    });

    if (sqlResult.exhibitorIds.length === 0) {
      return { edges: [], hasNextPage: sqlResult.hasNextPage };
    }

    const byId = await loadExhibitorsWithPrioByIds(
      this.prisma,
      sessionId,
      sqlResult.exhibitorIds,
    );

    const edges: ExhibitorCatalogEdge[] = sqlResult.exhibitorIds.map(
      (id, index) => {
        const node = byId.get(id);
        if (!node) {
          throw new Error(`Exposant introuvable après tri SQL: ${id}`);
        }
        const listRank = sqlResult.ranks[index];
        return {
          cursor: cursorForSqlListRow(listRank, id, resolvedSort),
          node,
          rank: listRank,
        };
      },
    );

    return { edges, hasNextPage: sqlResult.hasNextPage };
  }
}
