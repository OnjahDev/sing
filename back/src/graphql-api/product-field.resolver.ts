import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { Image } from '@prisma/client';
import { productImageUrlFromStorageKey } from '../lib/product-image-url';
import { resolveDefaultProductImageStorageKey } from '../lib/product-image-defaults';
import type { ProductWithImage } from './product-catalog.service';

@Resolver('Product')
export class ProductFieldResolver {
  @ResolveField('basePrice')
  basePrice(@Parent() product: ProductWithImage): string {
    return product.basePrice.toString();
  }

  @ResolveField('dateLimiteCommandeVas')
  dateLimiteCommandeVas(@Parent() product: ProductWithImage): string | null {
    // Champ Prisma `@db.Date` (Date JS à minuit UTC) → date ISO « YYYY-MM-DD » côté client.
    return product.dateLimiteCommandeVas
      ? product.dateLimiteCommandeVas.toISOString().slice(0, 10)
      : null;
  }

  @ResolveField('primaryImageUrl')
  primaryImageUrl(@Parent() product: ProductWithImage): string | null {
    const storageKey =
      product.image?.storageKey ??
      resolveDefaultProductImageStorageKey(product) ??
      undefined;
    return storageKey ? productImageUrlFromStorageKey(storageKey) : null;
  }

  @ResolveField('image')
  image(@Parent() product: ProductWithImage): Image | null {
    return product.image ?? null;
  }
}

@Resolver('Image')
export class ImageFieldResolver {
  @ResolveField('url')
  url(@Parent() image: Image): string {
    return productImageUrlFromStorageKey(image.storageKey);
  }
}
