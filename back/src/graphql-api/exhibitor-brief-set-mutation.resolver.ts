import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { resolveCartSalespersonContext } from './cart-salesperson.helper';
import { CommercialActionPlanGeneratorService } from '../commercial-action-plan/commercial-action-plan-generator.service';
import {
  localeFromHttpRequest,
  resolveOutputLocale,
} from '../commercial-action-plan/output-locale';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import type { ExhibitorBriefSetRecord } from '../commercial-action-plan/exhibitor-brief-set.service';

@Resolver()
export class ExhibitorBriefSetMutationResolver {
  constructor(
    private readonly generator: CommercialActionPlanGeneratorService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Mutation('ensureExhibitorBriefSet')
  async ensureExhibitorBriefSet(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('force', { nullable: true }) force?: boolean,
  ) {
    return this.runEnsure(ctx, sessionId, exhibitorId, force, (locale) =>
      this.generator.ensureBriefSet(exhibitorId.trim(), {
        locale,
        force: force === true,
      }),
    );
  }

  @Mutation('ensureExhibitorBrief1')
  async ensureExhibitorBrief1(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('force', { nullable: true }) force?: boolean,
  ) {
    return this.runEnsure(ctx, sessionId, exhibitorId, force, (locale) =>
      this.generator.ensureBrief1(exhibitorId.trim(), {
        locale,
        force: force === true,
      }),
    );
  }

  @Mutation('ensureExhibitorBrief2')
  async ensureExhibitorBrief2(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('exhibitorId') exhibitorId: string,
    @Args('force', { nullable: true }) force?: boolean,
  ) {
    return this.runEnsure(ctx, sessionId, exhibitorId, force, (locale) =>
      this.generator.ensureBrief2(exhibitorId.trim(), {
        locale,
        force: force === true,
      }),
    );
  }

  private async runEnsure(
    ctx: GraphqlRequestContext,
    sessionId: string,
    exhibitorId: string,
    force: boolean | undefined,
    run: (locale: string) => Promise<ExhibitorBriefSetRecord>,
  ) {
    void force;
    await resolveCartSalespersonContext(
      ctx,
      this.exhibitors,
      exhibitorId,
      sessionId,
    );

    const briefSet = await run(
      resolveOutputLocale(localeFromHttpRequest(ctx.req)),
    );

    return {
      id: briefSet.id,
      exhibitorId: briefSet.exhibitorId,
      brief1: briefSet.brief1,
      brief2: briefSet.brief2,
      generatedAt: briefSet.generatedAt,
      locale: briefSet.locale,
    };
  }
}
