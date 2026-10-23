import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import {
  requireRoleSalesperson,
  requireScope,
} from '../auth-scope/graphql-context';
import { buildSalesforceTaskUrl } from '../salesforce/salesforce.config';
import {
  SfTaskCatalogService,
  type SfTaskWithRelations,
} from './sf-task-catalog.service';

@Resolver('SfTask')
export class SfTaskQueryResolver {
  constructor(private readonly catalog: SfTaskCatalogService) {}

  @Query('sfTasks')
  async sfTasks(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    requireScope(ctx);
    const salesScope = requireRoleSalesperson(ctx);
    const { edges, hasNextPage } = await this.catalog.listPaged({
      sessionId,
      first,
      after,
      search,
      salespersonId: salesScope?.salespersonId ?? null,
    });

    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges: edges.map((e) => ({
        cursor: e.cursor,
        node: this.mapNode(e.node),
      })),
      pageInfo: {
        hasNextPage,
        endCursor,
      },
    };
  }

  private mapNode(node: SfTaskWithRelations) {
    return {
      id: node.id,
      sfTaskId: node.sfTaskId,
      sfTaskUrl: buildSalesforceTaskUrl(node.sfTaskId),
      status: node.status,
      createdAt: node.createdAt,
      updatedAt: node.updatedAt,
      exhibitor: node.exhibitor,
      salesperson: node.exhibitor.salesperson,
      lastProductScoreGenerationId: node.lastProductScoreGenerationId,
      lastProductScoreGenerationAt: node.lastProductScoreGeneration.createdAt,
    };
  }
}
