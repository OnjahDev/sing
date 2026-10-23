import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Args, Context, Query, ResolveField, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleSalesperson } from '../auth-scope/graphql-context';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import {
  ExhibitorRecommendedItemsService,
  type ExhibitorRecommendedItem,
} from './exhibitor-recommended-items.service';

@Resolver('ExhibitorRecommendedItem')
export class ExhibitorRecommendedItemResolver {
  @ResolveField('__resolveType')
  resolveType(value: ExhibitorRecommendedItem): string {
    if (value.__typename === 'ExhibitorRecommendedGroupItem') {
      return 'ExhibitorRecommendedGroupItem';
    }
    return 'ExhibitorRecommendedProductItem';
  }
}

@Resolver()
export class ExhibitorRecommendedItemsQueryResolver {
  constructor(
    private readonly recommended: ExhibitorRecommendedItemsService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Query('exhibitorRecommendedItems')
  async exhibitorRecommendedItems(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('productScoreGenerationId', { nullable: true })
    productScoreGenerationId: string | null,
    @Args('search', { nullable: true }) search: string | null,
  ) {
    const salesScope = requireRoleSalesperson(ctx);
    if (salesScope) {
      const exhibitor = await this.exhibitors.findById(exhibitorId, salesScope);
      if (!exhibitor) {
        throw new ForbiddenException('Accès refusé');
      }
      if (exhibitor.sessionId !== sessionId.trim()) {
        throw new BadRequestException('Exposant hors session');
      }
    }

    return this.recommended.listForExhibitor({
      sessionId,
      exhibitorId,
      productScoreGenerationId: productScoreGenerationId ?? undefined,
      search,
    });
  }
}
