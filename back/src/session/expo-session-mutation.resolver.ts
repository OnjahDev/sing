import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type {
  CreateExpoSessionInput as CreateExpoSessionInputGql,
  SessionSetupStep as SessionSetupStepGql,
  UpdateExpoSessionInput as UpdateExpoSessionInputGql,
} from '../generated/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import {
  requireRoleAdmin,
  requireRoleManagerOrAdmin,
} from '../auth-scope/graphql-context';
import {
  sessionSetupStepFromGql,
  toSessionSetupStepResultGql,
} from './session-setup.mapper';
import { SessionSetupService } from './session-setup.service';
import { SessionService } from './session.service';

@Resolver()
export class ExpoSessionMutationResolver {
  constructor(
    private readonly sessions: SessionService,
    private readonly setup: SessionSetupService,
  ) {}

  @Mutation('createSession')
  async createSession(
    @Context() ctx: GraphqlRequestContext,
    @Args('input') input: CreateExpoSessionInputGql,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.sessions.create(input);
  }

  @Mutation('updateSession')
  async updateSession(
    @Context() ctx: GraphqlRequestContext,
    @Args('id') id: string,
    @Args('input') input: UpdateExpoSessionInputGql,
  ) {
    requireRoleAdmin(ctx);
    return this.sessions.update(id, input);
  }

  @Mutation('setSessionActive')
  async setSessionActive(
    @Context() ctx: GraphqlRequestContext,
    @Args('id') id: string,
    @Args('isActive') isActive: boolean,
  ) {
    const scope = requireRoleManagerOrAdmin(ctx);
    // Retirer révoque au passage l'autorisation de synchro Salesforce (cf. SessionService) :
    // on trace donc qui l'a fait, comme pour une bascule explicite du drapeau.
    return this.sessions.setActive(id, isActive, scope.user.email);
  }

  @Mutation('deleteSession')
  async deleteSession(
    @Context() ctx: GraphqlRequestContext,
    @Args('id') id: string,
  ) {
    requireRoleAdmin(ctx);
    return this.sessions.delete(id);
  }

  @Mutation('ensureExpoSessionSetupStep')
  async ensureExpoSessionSetupStep(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('step') step: SessionSetupStepGql,
  ) {
    requireRoleManagerOrAdmin(ctx);
    const result = await this.setup.ensureStep(
      sessionId,
      sessionSetupStepFromGql(step),
    );
    return toSessionSetupStepResultGql(result);
  }
}
