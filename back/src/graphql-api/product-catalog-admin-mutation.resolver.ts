import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { ProductCatalogAdminService } from './product-catalog-admin.service';

@Resolver()
export class ProductCatalogAdminMutationResolver {
  constructor(private readonly catalog: ProductCatalogAdminService) {}

  @Mutation('updateProductCatalogSetting')
  async updateProductCatalogSetting(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('productId') productId: string,
    @Args('availableForAnalysis', { nullable: true, type: () => Boolean })
    availableForAnalysis: boolean | null,
    @Args('availableForSalonPriorities', {
      nullable: true,
      type: () => Boolean,
    })
    availableForSalonPriorities: boolean | null,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.catalog.updateSetting({
      sessionId,
      productId,
      availableForAnalysis,
      availableForSalonPriorities,
    });
  }
}
