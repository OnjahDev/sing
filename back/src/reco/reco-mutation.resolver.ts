import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import {
  requireRoleAdmin,
  type GraphqlRequestContext,
} from '../auth-scope/graphql-context';
import { RecoTriggerService } from './reco-trigger.service';
import { normalizeRecoJob } from './reco-graphql.mapper';

@Resolver()
export class RecoMutationResolver {
  constructor(private readonly trigger: RecoTriggerService) {}

  @Mutation('triggerRecoComputation')
  async triggerRecoComputation(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    const scope = requireRoleAdmin(ctx);
    const job = await this.trigger.trigger({
      triggeredBy: 'ADMIN',
      userId: scope.user.id,
      sessionId,
    });
    return normalizeRecoJob(job);
  }
}
