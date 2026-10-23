import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { RecoJob } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  requireRoleManagerOrAdmin,
  type GraphqlRequestContext,
} from '../auth-scope/graphql-context';
import {
  decodeDatetimeIdCursor,
  encodeDatetimeIdCursor,
  datetimeIdCursorWhere,
} from '../graphql-api/datetime-id-cursor';
import { RecoJobConfig } from './reco-job.config';
import { ACTIVE_STATUSES } from './reco-job.service';
import { normalizeRecoJob } from './reco-graphql.mapper';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
// Timeout court de l'enrichissement live (le moteur est en localhost) : on ne veut
// pas qu'un moteur lent fasse traîner la query GraphQL pollée toutes les 3s.
const ENGINE_PROGRESS_TIMEOUT_MS = 4000;

@Resolver()
export class RecoQueryResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: RecoJobConfig,
  ) {}

  @Query('recoJobs')
  async recoJobs(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
  ) {
    requireRoleManagerOrAdmin(ctx);
    const take = Math.min(first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) + 1;
    const afterRaw = after?.trim() || null;
    const cursor = afterRaw ? decodeDatetimeIdCursor(afterRaw) : null;
    const sid = sessionId.trim();

    const rows = await this.prisma.recoJob.findMany({
      where: {
        sessionId: sid,
        ...(cursor ? datetimeIdCursorWhere(cursor) : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    });

    const hasNextPage = rows.length === take;
    const pageRows = hasNextPage ? rows.slice(0, take - 1) : rows;
    const edges = await Promise.all(
      pageRows.map(async (node) => ({
        cursor: encodeDatetimeIdCursor(node.createdAt, node.id),
        node: await this.withLiveProgress(node),
      })),
    );

    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor: edges.length > 0 ? edges[edges.length - 1].cursor : null,
      },
    };
  }

  /**
   * Enrichit un job actif avec la progression LIVE du moteur (phase/percent/message),
   * interrogé à la volée — le reconcile (120s) est trop lent pour un pipeline qui finit
   * en quelques dizaines de secondes, le front poll lui toutes les 3s. Overlay en
   * mémoire uniquement : ni écriture DB, ni changement de statut (l'import reste piloté
   * par le webhook / le reconcile), donc aucun risque de double-import.
   */
  private async withLiveProgress(job: RecoJob) {
    const gql = normalizeRecoJob(job);
    const active = (ACTIVE_STATUSES as readonly string[]).includes(job.status);
    if (!active || !job.engineJobId || !this.config.hasEngine()) {
      return gql;
    }
    try {
      const res = await fetch(
        `${this.config.recommenderUrl}/jobs/${job.engineJobId}`,
        { signal: AbortSignal.timeout(ENGINE_PROGRESS_TIMEOUT_MS) },
      );
      if (!res.ok) {
        return gql;
      }
      const live = (await res.json()) as {
        status?: string | null;
        phase?: string | null;
        percent?: number | null;
        message?: string | null;
      };
      // Moteur terminé : l'import EN BASE (catalogue → reco → groupes) prend le relais
      // et écrit sa propre progression en DB. On NE superpose pas le 100 % moteur, qui
      // masquerait l'avancement de l'import (visible via phase/percent/message DB).
      if (
        live.status === 'DONE' ||
        live.status === 'ERROR' ||
        (live.percent != null && live.percent >= 100)
      ) {
        return gql;
      }
      return {
        ...gql,
        phase: live.phase ?? gql.phase,
        percent: live.percent ?? gql.percent,
        message: live.message ?? gql.message,
      };
    } catch {
      // Moteur injoignable : on retombe sur la valeur DB (dernier reconcile).
      return gql;
    }
  }
}
