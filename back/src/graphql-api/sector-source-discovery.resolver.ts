import { NotFoundException } from '@nestjs/common';
import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import { PrismaService } from '../prisma/prisma.service';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleAdmin } from '../auth-scope/graphql-context';
import { SectorSourceDiscoveryService } from '../commercial-action-plan/sector-source-discovery.service';

/**
 * Admin-triggered re-run of the sector source discovery (the "relancer la
 * découverte" button). Forces a fresh discovery for the salon, then returns the
 * updated session so the client can refresh the domains list and the button state.
 */
@Resolver()
export class SectorSourceDiscoveryResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly discovery: SectorSourceDiscoveryService,
  ) {}

  @Mutation('rediscoverSectorSources')
  async rediscoverSectorSources(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleAdmin(ctx);
    const session = await this.prisma.expoSession.findUnique({
      where: { id: sessionId },
      select: {
        sector: true,
        salonName: true,
        displayName: true,
        salonWebsiteUrl: true,
      },
    });
    if (!session) {
      throw new NotFoundException('Session introuvable');
    }

    await this.discovery.rediscover(sessionId, {
      sector: session.sector ?? null,
      salonName: session.salonName ?? '',
      displayName: session.displayName ?? '',
      salonWebsiteUrl: session.salonWebsiteUrl ?? null,
      locale: 'fr-FR',
    });

    return this.prisma.expoSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
  }
}
