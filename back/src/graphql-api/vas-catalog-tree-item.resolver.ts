import { ResolveField, Resolver } from '@nestjs/graphql';
import type { Product, ProductGroup } from '@prisma/client';

@Resolver('VasCatalogTreeItem')
export class VasCatalogTreeItemResolver {
  @ResolveField('__resolveType')
  resolveType(
    value: (ProductGroup & { key: string }) | (Product & { code: string }),
  ): string {
    if ('key' in value && typeof value.key === 'string') {
      return 'ProductGroup';
    }
    return 'Product';
  }
}
