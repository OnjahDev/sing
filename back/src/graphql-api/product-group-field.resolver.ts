import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { Image, Product, ProductGroup } from '@prisma/client';

export type ProductGroupWithRelations = ProductGroup & {
  image?: Image | null;
  products?: Product[];
};

@Resolver('ProductGroup')
export class ProductGroupFieldResolver {
  @ResolveField('image')
  image(@Parent() group: ProductGroupWithRelations): Image | null {
    return group.image ?? null;
  }

  @ResolveField('products')
  products(@Parent() group: ProductGroupWithRelations): Product[] {
    return group.products ?? [];
  }
}
