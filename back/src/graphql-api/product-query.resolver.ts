import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { ProductCatalogService } from './product-catalog.service';
import { SessionService } from '../session/session.service';

@Resolver()
export class ProductQueryResolver {
  constructor(
    private readonly catalog: ProductCatalogService,
    private readonly sessions: SessionService,
  ) {}

  @Query('products')
  async products(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    await this.sessions.assertScopeCanAccess(requireScope(ctx), sessionId);
    const { nodes, hasNextPage } = await this.catalog.listPaged({
      sessionId,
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

  @Query('product')
  async product(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
  ) {
    await this.sessions.assertScopeCanAccess(requireScope(ctx), sessionId);
    return this.catalog.findById(sessionId, id);
  }
}
