import { ForbiddenException } from '@nestjs/common';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import type { RequestScope } from '../auth-scope/auth-scope.service';
import { ExpoSessionQueryResolver } from './expo-session-query.resolver';

function ctxWithScope(scope: RequestScope | null): GraphqlRequestContext {
  return { req: {}, res: {}, scope };
}

const SALES_SCOPE: RequestScope = {
  user: { id: 'u1', email: 'sales@example.com', name: 'Sales' },
  role: 'SALES',
  salespersonId: 'sp-1',
};

const MANAGER_SCOPE: RequestScope = {
  user: { id: 'u2', email: 'mgr@example.com', name: 'Mgr' },
  role: 'MANAGER',
  salespersonId: null,
};

function makeResolver() {
  const sessionService = {
    list: jest.fn().mockResolvedValue([{ id: 'all' }]),
    listForSalesperson: jest.fn().mockResolvedValue([{ id: 'mine' }]),
  };
  const resolver = new ExpoSessionQueryResolver(
    sessionService as never,
    {} as never,
  );
  return { resolver, sessionService };
}

describe('ExpoSessionQueryResolver.sessions', () => {
  it('SALES (activeOnly) → uniquement les salons affectés au commercial', async () => {
    const { resolver, sessionService } = makeResolver();
    const res = await resolver.sessions(ctxWithScope(SALES_SCOPE), true);
    expect(sessionService.listForSalesperson).toHaveBeenCalledWith(
      'sp-1',
      true,
    );
    expect(sessionService.list).not.toHaveBeenCalled();
    expect(res).toEqual([{ id: 'mine' }]);
  });

  it('MANAGER (activeOnly) → tous les salons actifs', async () => {
    const { resolver, sessionService } = makeResolver();
    const res = await resolver.sessions(ctxWithScope(MANAGER_SCOPE), true);
    expect(sessionService.list).toHaveBeenCalledWith(true);
    expect(sessionService.listForSalesperson).not.toHaveBeenCalled();
    expect(res).toEqual([{ id: 'all' }]);
  });

  it('liste complète (activeOnly faux) reste réservée aux managers/admins', async () => {
    const { resolver, sessionService } = makeResolver();
    await expect(
      resolver.sessions(ctxWithScope(SALES_SCOPE), false),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sessionService.list).not.toHaveBeenCalled();
  });
});
