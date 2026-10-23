import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { resolveCartSalespersonContext } from './cart-salesperson.helper';
import { CommercialActionPlanService } from './commercial-action-plan.service';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';

@Resolver()
export class CommercialActionPlanQueryResolver {
  constructor(
    private readonly plans: CommercialActionPlanService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Query('commercialActionPlans')
  async commercialActionPlans(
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
    return this.plans.listForExhibitor(salespersonId, exhibitorId.trim());
  }
}
