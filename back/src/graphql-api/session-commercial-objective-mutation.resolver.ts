import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { SessionCommercialObjectiveService } from './session-commercial-objective.service';

@Resolver()
export class SessionCommercialObjectiveMutationResolver {
  constructor(private readonly service: SessionCommercialObjectiveService) {}

  @Mutation('upsertSessionCommercialObjective')
  async upsertSessionCommercialObjective(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('revenueTargetHt') revenueTargetHt: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.service.upsert({ sessionId, revenueTargetHt });
  }
}
