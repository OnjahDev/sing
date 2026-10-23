import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { resolveCartSalespersonContext } from './cart-salesperson.helper';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { KlipsoBasketExportService } from '../klipso/klipso-basket-export.service';
import { parseKlipsoBasketExportStrategy } from '../klipso/klipso-export-strategy';

@Resolver()
export class KlipsoBasketExportMutationResolver {
  constructor(
    private readonly exports: KlipsoBasketExportService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Mutation('exportRecommendationCartToKlipso')
  async exportRecommendationCartToKlipso(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('simulate') simulate?: boolean,
    @Args('exportStrategy') exportStrategy?: string,
  ) {
    const { salespersonId } = await resolveCartSalespersonContext(
      ctx,
      this.exhibitors,
      exhibitorId,
      sessionId,
    );
    return this.exports.exportCart({
      sessionId,
      exhibitorId: exhibitorId.trim(),
      salespersonId,
      simulate: simulate ?? undefined,
      exportStrategy: parseKlipsoBasketExportStrategy(exportStrategy),
    });
  }
}

@Resolver()
export class KlipsoBasketExportQueryResolver {
  constructor(
    private readonly exports: KlipsoBasketExportService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Query('klipsoBasketExports')
  async klipsoBasketExports(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
  ) {
    await resolveCartSalespersonContext(
      ctx,
      this.exhibitors,
      exhibitorId,
      sessionId,
    );
    return this.exports.listExports(sessionId, exhibitorId.trim());
  }
}
