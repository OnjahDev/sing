import { NotFoundException } from '@nestjs/common';
import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import {
  assertCartAccess,
  assertCommercialActionPlanAccess,
} from './cart-salesperson.helper';
import { CommercialActionPlanService } from './commercial-action-plan.service';
import { CommercialActionPlanGeneratorService } from '../commercial-action-plan/commercial-action-plan-generator.service';
import {
  localeFromHttpRequest,
  resolveOutputLocale,
} from '../commercial-action-plan/output-locale';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { RecommendationCartService } from './recommendation-cart.service';

@Resolver()
export class CommercialActionPlanMutationResolver {
  constructor(
    private readonly plans: CommercialActionPlanService,
    private readonly generator: CommercialActionPlanGeneratorService,
    private readonly carts: RecommendationCartService,
    private readonly exhibitors: ExhibitorCatalogService,
  ) {}

  @Mutation('generateCommercialActionPlan')
  async generateCommercialActionPlan(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('cartId') cartId: string,
  ) {
    const cart = await this.carts.findByIdWithItems(cartId.trim());
    if (!cart) {
      throw new NotFoundException('Panier introuvable');
    }

    await assertCartAccess(ctx, this.exhibitors, cart, sessionId);

    const result = await this.generator.generateFromCart(cart.id, {
      locale: resolveOutputLocale(localeFromHttpRequest(ctx.req)),
    });

    return this.plans.createFromGenerated({
      salespersonId: cart.salespersonId,
      exhibitorId: cart.exhibitorId,
      briefSetId: result.briefSetId,
      content: result.content,
      products: cart.items.map((item) => ({
        productId: item.product.id,
        nameFr: item.product.nameFr,
        nameEn: item.product.nameEn,
        quantity: item.quantity,
      })),
    });
  }

  @Mutation('renameCommercialActionPlan')
  async renameCommercialActionPlan(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
    @Args('name', { nullable: true }) name?: string | null,
  ) {
    const plan = await this.plans.findById(id.trim());
    if (!plan) {
      throw new NotFoundException('Plan introuvable');
    }
    await assertCommercialActionPlanAccess(
      ctx,
      this.exhibitors,
      plan,
      sessionId,
    );

    const trimmed = name?.trim() ?? '';
    return this.plans.renameById(plan.id, trimmed.length > 0 ? trimmed : null);
  }

  @Mutation('generateRelanceEmail')
  async generateRelanceEmail(
    @Context() ctx: GraphqlRequestContext,
    @Args('planId') planId: string,
  ) {
    const plan = await this.plans.findById(planId.trim());
    if (!plan) {
      throw new NotFoundException('Plan introuvable');
    }
    await assertCommercialActionPlanAccess(ctx, this.exhibitors, plan);

    return this.generator.generateRelanceEmailFromPlan(plan, {
      locale: resolveOutputLocale(localeFromHttpRequest(ctx.req)),
    });
  }

  @Mutation('deleteCommercialActionPlan')
  async deleteCommercialActionPlan(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
  ) {
    const plan = await this.plans.findById(id.trim());
    if (!plan) {
      throw new NotFoundException('Plan introuvable');
    }
    await assertCommercialActionPlanAccess(
      ctx,
      this.exhibitors,
      plan,
      sessionId,
    );
    return this.plans.deleteById(plan.id);
  }
}
