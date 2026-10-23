import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { SalespersonCommercialObjectiveService } from './salesperson-commercial-objective.service';

@Resolver()
export class SalespersonCommercialObjectiveMutationResolver {
  constructor(
    private readonly service: SalespersonCommercialObjectiveService,
  ) {}

  @Mutation('upsertSalespersonCommercialObjective')
  async upsertSalespersonCommercialObjective(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('salespersonId') salespersonId: string,
    @Args('revenueTargetHt') revenueTargetHt: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.service.upsert({ sessionId, salespersonId, revenueTargetHt });
  }
}
