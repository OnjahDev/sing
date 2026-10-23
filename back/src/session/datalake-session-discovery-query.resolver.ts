import { Query, Resolver, Context } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { DatalakeSessionDiscoveryService } from '../session/datalake-session-discovery.service';

@Resolver()
export class DatalakeSessionDiscoveryQueryResolver {
  constructor(private readonly discovery: DatalakeSessionDiscoveryService) {}

  @Query('availableDatalakeSessions')
  async availableDatalakeSessions(@Context() ctx: GraphqlRequestContext) {
    requireRoleManagerOrAdmin(ctx);
    return this.discovery.listAvailableSessions();
  }
}
