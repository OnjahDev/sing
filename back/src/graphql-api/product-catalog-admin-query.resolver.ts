import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { ProductCatalogAdminService } from './product-catalog-admin.service';

@Resolver()
export class ProductCatalogAdminQueryResolver {
  constructor(private readonly catalog: ProductCatalogAdminService) {}

  @Query('productCatalogAdmin')
  async productCatalogAdmin(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('first', { nullable: true, type: () => Number }) first: number | null,
    @Args('after', { nullable: true }) after: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    requireRoleManagerOrAdmin(ctx);
    const { edges, hasNextPage } = await this.catalog.listPaged({
      sessionId,
      first,
      after,
      search,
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
}
