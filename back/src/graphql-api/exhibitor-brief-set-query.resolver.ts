import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { resolveCartSalespersonContext } from './cart-salesperson.helper';
import { ExhibitorBriefSetService } from '../commercial-action-plan/exhibitor-brief-set.service';
import {
  localeFromHttpRequest,
  resolveOutputLocale,
} from '../commercial-action-plan/output-locale';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';

@Resolver()
export class ExhibitorBriefSetQueryResolver {
  constructor(
    private readonly briefSets: ExhibitorBriefSetService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Query('exhibitorBriefSet')
  async exhibitorBriefSet(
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

    const locale = resolveOutputLocale(localeFromHttpRequest(ctx.req));
    const row = await this.briefSets.findByExhibitorAndLocale(
      exhibitorId.trim(),
      locale,
    );
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      exhibitorId: row.exhibitorId,
      brief1: row.brief1,
      brief2: row.brief2,
      generatedAt: row.generatedAt,
      locale: row.locale,
    };
  }
}
