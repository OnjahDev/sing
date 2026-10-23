import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import type { CartItemInput } from '../generated/graphql';
import { resolveCartSalespersonContext } from './cart-salesperson.helper';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { RecommendationCartService } from './recommendation-cart.service';

@Resolver()
export class RecommendationCartMutationResolver {
  constructor(
    private readonly carts: RecommendationCartService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Mutation('setRecommendationCart')
  async setRecommendationCart(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('items') items: CartItemInput[],
  ) {
    const { salespersonId } = await resolveCartSalespersonContext(
      ctx,
      this.exhibitors,
      exhibitorId,
      sessionId,
    );
    return this.carts.setItems(
      sessionId,
      salespersonId,
      exhibitorId.trim(),
      items,
    );
  }

  @Mutation('dismissRecommendationCartWithdrawnProducts')
  async dismissRecommendationCartWithdrawnProducts(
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
    return this.carts.dismissWithdrawnProducts(
      sessionId,
      salespersonId,
      exhibitorId.trim(),
    );
  }
}
