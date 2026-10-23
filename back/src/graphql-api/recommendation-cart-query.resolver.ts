import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { resolveCartSalespersonContext } from './cart-salesperson.helper';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { RecommendationCartService } from './recommendation-cart.service';

@Resolver()
export class RecommendationCartQueryResolver {
  constructor(
    private readonly carts: RecommendationCartService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Query('recommendationCart')
  async recommendationCart(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
  ) {
    const { salespersonId } = await resolveCartSalespersonContext(
      ctx,
      this.exhibitors,
      exhibitorId,
      sessionId,
    );
    return this.carts.getOrCreate(sessionId, salespersonId, exhibitorId.trim());
  }
}
