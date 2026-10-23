import { NotFoundException } from '@nestjs/common';
import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireScope } from '../auth-scope/graphql-context';
import { ProductVasSegmentService } from './product-vas-segment.service';
import { ProductCatalogService } from './product-catalog.service';
import { SessionService } from '../session/session.service';

@Resolver()
export class ProductAudienceSegmentsQueryResolver {
  constructor(
    private readonly products: ProductCatalogService,
    private readonly vasSegments: ProductVasSegmentService,
    private readonly sessions: SessionService,
  ) {}

  @Query('productAudienceSegments')
  async productAudienceSegments(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('productId') productId: string,
  ) {
    const resolved = await this.sessions.resolveForScope(
      requireScope(ctx),
      sessionId,
    );
    const product = await this.products.findById(
      resolved.sessionId,
      productId.trim(),
    );
    if (!product) {
      throw new NotFoundException('Produit introuvable');
    }
    const nameFr = product.nameFr?.trim() ?? '';
    const nameEn = product.nameEn?.trim() ?? '';
    const code = product.code?.trim() ?? '';
    return this.vasSegments.getProductAudienceSegments(
      resolved.sessionId,
      product.id,
      code,
      nameFr,
      nameEn,
    );
  }
}
