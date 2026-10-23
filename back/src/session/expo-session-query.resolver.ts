import { Args, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { Context } from '@nestjs/graphql';
import type { ExpoSession } from '@prisma/client';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import {
  requireRoleManagerOrAdmin,
  requireRoleSalesperson,
} from '../auth-scope/graphql-context';
import { SessionService } from './session.service';
import { SessionSetupService } from './session-setup.service';
import { toExpoSessionSetupStateGql } from './session-setup.mapper';

@Resolver('ExpoSession')
export class ExpoSessionQueryResolver {
  constructor(
    private readonly sessionService: SessionService,
    private readonly setup: SessionSetupService,
  ) {}

  @Query('sessions')
  async sessions(
    @Context() ctx: GraphqlRequestContext,
    @Args('activeOnly', { nullable: true, type: () => Boolean })
    activeOnly: boolean | null,
  ) {
    if (!(activeOnly ?? false)) {
      requireRoleManagerOrAdmin(ctx);
      return this.sessionService.list(false);
    }
    // Liste active : un commercial (SALES) ne voit que les salons où il a des
    // comptes affectés ; managers/admins voient tous les salons actifs.
    const salesScope = requireRoleSalesperson(ctx);
    if (salesScope) {
      return this.sessionService.listForSalesperson(
        salesScope.salespersonId,
        true,
      );
    }
    return this.sessionService.list(true);
  }

  @Query('session')
  async session(@Context() ctx: GraphqlRequestContext, @Args('id') id: string) {
    requireRoleManagerOrAdmin(ctx);
    return this.sessionService.getById(id);
  }

  @Query('sessionSetupStatus')
  sessionSetupStatus(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.setup.inspect(sessionId);
  }

  @Query('activeExpoSessionSetups')
  async activeExpoSessionSetups(@Context() ctx: GraphqlRequestContext) {
    requireRoleManagerOrAdmin(ctx);
    const states = await this.setup.listActiveSetups();
    return states.map(toExpoSessionSetupStateGql);
  }

  @ResolveField('klipsoBasicTokenConfigured')
  klipsoBasicTokenConfigured(@Parent() session: ExpoSession): boolean {
    return Boolean(session.klipsoBasicToken?.trim());
  }
}
