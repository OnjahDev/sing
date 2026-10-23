import { ForbiddenException } from '@nestjs/common';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleSalesperson } from '../auth-scope/graphql-context';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';

/**
 * Résout l’exposant et contrôle l’accès commercial ; retourne la raison sociale (`Compte` côté lake).
 */
export async function resolveLakeCompteForExhibitor(
  ctx: GraphqlRequestContext,
  exhibitorId: string,
  exhibitors: ExhibitorCatalogService,
): Promise<{ exhibitorId: string; companyName: string }> {
  const scope = requireRoleSalesperson(ctx);
  const row = await exhibitors.findById(exhibitorId.trim(), scope);
  if (!row) {
    throw new ForbiddenException('Accès refusé');
  }
  const companyName = row.companyName.trim();
  if (!companyName) {
    throw new ForbiddenException('Exposant sans raison sociale');
  }
  return { exhibitorId: row.id, companyName };
}
