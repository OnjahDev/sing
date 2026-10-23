import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { Exhibitor } from '@prisma/client';
import {
  requireScope,
  requireRoleSalesperson,
} from '../auth-scope/graphql-context';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import type { ExhibitorCatalogService } from './exhibitor-catalog.service';

export type CartSalespersonContext = {
  salespersonId: string;
  exhibitor: Exhibitor;
};

export async function resolveCartSalespersonContext(
  ctx: GraphqlRequestContext,
  exhibitors: ExhibitorCatalogService,
  exhibitorId: string,
  sessionId?: string,
): Promise<CartSalespersonContext> {
  const scope = requireScope(ctx);
  const salesScope = requireRoleSalesperson(ctx);
  const exhibitor = await exhibitors.findById(exhibitorId.trim(), salesScope);
  if (!exhibitor) {
    throw new ForbiddenException('Accès refusé');
  }
  if (sessionId != null && exhibitor.sessionId !== sessionId.trim()) {
    throw new BadRequestException('Exposant hors session');
  }

  const salespersonId =
    scope.salespersonId ??
    exhibitor.salespersonId ??
    exhibitor.secondarySalespersonId ??
    null;
  if (!salespersonId) {
    throw new BadRequestException(
      'Aucun commercial associé à cet exposant pour gérer le panier',
    );
  }

  return { salespersonId, exhibitor };
}

export async function assertCartAccess(
  ctx: GraphqlRequestContext,
  exhibitors: ExhibitorCatalogService,
  cart: { exhibitorId: string; salespersonId: string },
  sessionId?: string,
): Promise<CartSalespersonContext> {
  const context = await resolveCartSalespersonContext(
    ctx,
    exhibitors,
    cart.exhibitorId,
    sessionId,
  );
  if (cart.salespersonId !== context.salespersonId) {
    throw new ForbiddenException('Accès refusé');
  }
  return context;
}

export async function assertCommercialActionPlanAccess(
  ctx: GraphqlRequestContext,
  exhibitors: ExhibitorCatalogService,
  plan: { exhibitorId: string; salespersonId: string },
  sessionId?: string,
): Promise<void> {
  const { salespersonId } = await resolveCartSalespersonContext(
    ctx,
    exhibitors,
    plan.exhibitorId,
    sessionId,
  );
  if (plan.salespersonId !== salespersonId) {
    throw new ForbiddenException('Accès refusé');
  }
}
