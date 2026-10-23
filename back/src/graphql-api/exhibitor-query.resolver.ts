import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type {
  ExhibitorPrioritizedFilter,
  ExhibitorPrioritizedSortInput,
} from '../generated/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleSalesperson } from '../auth-scope/graphql-context';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';

@Resolver()
export class ExhibitorQueryResolver {
  constructor(private readonly catalog: ExhibitorCatalogService) {}

  @Query('exhibitors')
  async exhibitors(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
    @Args('sort', { nullable: true })
    sort: ExhibitorPrioritizedSortInput | null,
    @Args('filter', { nullable: true })
    filter: ExhibitorPrioritizedFilter | null,
  ) {
    const scope = requireRoleSalesperson(ctx);
    const { edges, hasNextPage } = await this.catalog.listPaged({
      sessionId,
      first,
      after,
      search,
      scope,
      sort,
      filter: filter ?? null,
    });

    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor,
      },
    };
  }

  @Query('exhibitor')
  exhibitor(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
  ) {
    const scope = requireRoleSalesperson(ctx);
    return this.catalog.findById(id, scope);
  }
}
