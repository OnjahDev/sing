import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { createParamDecorator } from '@nestjs/common';
import type { RequestScope } from './auth-scope.service';

export type GraphqlRequestContext = {
  req: unknown;
  res: unknown;
  scope: RequestScope | null;
};

export function getScopeFromContext(
  ctx: GraphqlRequestContext,
): RequestScope | null {
  return ctx?.scope ?? null;
}

export function requireScope(ctx: GraphqlRequestContext): RequestScope {
  const scope = getScopeFromContext(ctx);
  if (!scope) {
    throw new UnauthorizedException('Authentification requise');
  }
  return scope;
}

export function requireRoleSalesperson(
  ctx: GraphqlRequestContext,
): { salespersonId: string } | null {
  const scope = requireScope(ctx);
  if (scope.role === 'SALES') {
    if (!scope.salespersonId) {
      throw new ForbiddenException(
        "Aucun commercial n'est associé à votre compte",
      );
    }
    return { salespersonId: scope.salespersonId };
  }
  return null;
}

export function requireRoleManagerOrAdmin(
  ctx: GraphqlRequestContext,
): RequestScope {
  const scope = requireScope(ctx);
  // Défense en profondeur : seuls MANAGER et ADMIN passent (un éventuel
  // `role: null` est refusé, en plus du blocage déjà effectué en amont par
  // `resolveScope` qui renvoie `null` hors whitelist).
  if (scope.role !== 'MANAGER' && scope.role !== 'ADMIN') {
    throw new ForbiddenException(
      'Accès réservé aux managers et administrateurs',
    );
  }
  return scope;
}

/**
 * Guard of the ADMIN-only actions.
 *
 * TEMPORARY (issue #26): MANAGER passes too. Comexposium has no ADMIN account for now
 * and has not settled who adds and configures a salon, so every admin action must be
 * reachable by a manager. Restore the strict `role !== 'ADMIN'` check once that
 * process is defined (see knowledge/ajout-nouvelle-session.md § 6). The front mirror
 * is `hasAdminRights` in front/src/lib/use-current-scope.ts.
 */
export function requireRoleAdmin(ctx: GraphqlRequestContext): RequestScope {
  const scope = requireScope(ctx);
  if (scope.role !== 'ADMIN' && scope.role !== 'MANAGER') {
    throw new ForbiddenException('Accès réservé aux administrateurs');
  }
  return scope;
}

export const CurrentScope = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestScope | null => {
    const gqlCtx = GqlExecutionContext.create(context);
    const ctx = gqlCtx.getContext<GraphqlRequestContext>();
    return getScopeFromContext(ctx);
  },
);
