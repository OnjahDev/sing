import { ForbiddenException } from '@nestjs/common';
import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type {
  ExhibitorPrioritizedFilter,
  ExhibitorPrioritizedSortInput,
} from '../generated/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleSalesperson } from '../auth-scope/graphql-context';
import { SalespersonCatalogService } from './salesperson-catalog.service';

@Resolver()
export class SalespersonQueryResolver {
  constructor(private readonly catalog: SalespersonCatalogService) {}

  @Query('salespeople')
  async salespeople(
    @Context() ctx: GraphqlRequestContext,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    const salesScope = requireRoleSalesperson(ctx);
    if (salesScope) {
      const self = await this.catalog.findById(salesScope.salespersonId);
      const edges = self ? [{ cursor: self.id, node: self }] : [];
      return {
        edges,
        pageInfo: {
          hasNextPage: false,
          endCursor: edges.length > 0 ? edges[0].cursor : null,
        },
      };
    }

    const { nodes, hasNextPage } = await this.catalog.listPaged({
      first,
      after,
      search,
    });

    const edges = nodes.map((node) => ({
      cursor: node.id,
      node,
    }));

    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor,
      },
    };
  }

  @Query('salesperson')
  salesperson(@Context() ctx: GraphqlRequestContext, @Args('id') id: string) {
    const salesScope = requireRoleSalesperson(ctx);
    if (salesScope && salesScope.salespersonId !== id) {
      throw new ForbiddenException('Accès refusé');
    }
    return this.catalog.findById(id);
  }

  @Query('salespersonExhibitors')
  salespersonExhibitors(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('salespersonId') salespersonId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
    @Args('sort', { nullable: true })
    sort: ExhibitorPrioritizedSortInput | null,
    @Args('filter', { nullable: true })
    filter: ExhibitorPrioritizedFilter | null,
  ) {
    const salesScope = requireRoleSalesperson(ctx);
    if (salesScope && salesScope.salespersonId !== salespersonId) {
      throw new ForbiddenException('Accès refusé');
    }
    return this.catalog.listScoredExhibitorsForSalesperson({
      sessionId,
      salespersonId,
      first,
      after,
      search,
      sort,
      filter: filter ?? null,
    });
  }
}
