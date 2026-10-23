import {
  Args,
  Context,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { NotFoundException } from '@nestjs/common';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { assertCommercialActionPlanAccess } from './cart-salesperson.helper';
import { CommercialActionPlanService } from './commercial-action-plan.service';
import { KlipsoBasketExportService } from '../klipso/klipso-basket-export.service';
import { parseKlipsoBasketExportStrategy } from '../klipso/klipso-export-strategy';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';

type CommercialActionPlanParent = {
  id: string;
  exhibitorId: string;
  salespersonId: string;
};

@Resolver('CommercialActionPlan')
export class CommercialActionPlanKlipsoFieldResolver {
  constructor(private readonly exports: KlipsoBasketExportService) {}

  @ResolveField('klipsoExport')
  async klipsoExport(@Parent() plan: CommercialActionPlanParent) {
    const row = await this.exports.findExportForPlan(plan.id);
    if (!row) {
      return null;
    }
    return this.exports.toGraphqlExport(row);
  }
}

@Resolver()
export class CommercialActionPlanKlipsoMutationResolver {
  constructor(
    private readonly exports: KlipsoBasketExportService,
    private readonly plans: CommercialActionPlanService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Mutation('exportCommercialActionPlanToKlipso')
  async exportCommercialActionPlanToKlipso(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('planId') planId: string,
    @Args('simulate') simulate?: boolean,
    @Args('exportStrategy') exportStrategy?: string,
  ) {
    const plan = await this.plans.findById(planId.trim());
    if (!plan) {
      throw new NotFoundException('Brief introuvable');
    }
    await assertCommercialActionPlanAccess(
      ctx,
      this.exhibitors,
      plan,
      sessionId,
    );

    return this.exports.exportPlan({
      sessionId,
      planId: plan.id,
      simulate: simulate ?? undefined,
      exportStrategy: parseKlipsoBasketExportStrategy(exportStrategy),
    });
  }
}
