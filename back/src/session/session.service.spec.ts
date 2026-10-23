import { ForbiddenException } from '@nestjs/common';
import type { RequestScope } from '../auth-scope/auth-scope.service';
import { SessionService } from './session.service';

const SALES: RequestScope = {
  user: { id: 'u1', email: 'sales@example.com', name: 'Sales' },
  role: 'SALES',
  salespersonId: 'sp-1',
};

const SALES_NO_ID: RequestScope = {
  user: { id: 'u1', email: 'sales@example.com', name: 'Sales' },
  role: 'SALES',
  salespersonId: null,
};

const MANAGER: RequestScope = {
  user: { id: 'u2', email: 'mgr@example.com', name: 'Mgr' },
  role: 'MANAGER',
  salespersonId: null,
};

const ADMIN: RequestScope = {
  user: { id: 'u3', email: 'admin@example.com', name: 'Admin' },
  role: 'ADMIN',
  salespersonId: null,
};

const SESSION_ROW = {
  id: 'retromobile-2027',
  dataLakeSessionLabel: 'RETROMOBILE 2027',
  codeAnalytique: 'ARETROMOB27',
  salonName: 'RETROMOBILE',
  isActive: true,
  previousSession: null,
};

function makeService(assignedCount: number) {
  const prisma = {
    exhibitor: { count: jest.fn().mockResolvedValue(assignedCount) },
    expoSession: { findUnique: jest.fn().mockResolvedValue(SESSION_ROW) },
  };
  const service = new SessionService(prisma as never);
  return { service, prisma };
}

describe('SessionService.assertScopeCanAccess', () => {
  it('MANAGER : accès global, aucune requête d’affectation', async () => {
    const { service, prisma } = makeService(0);
    await expect(
      service.assertScopeCanAccess(MANAGER, 'retromobile-2027'),
    ).resolves.toBeUndefined();
    expect(prisma.exhibitor.count).not.toHaveBeenCalled();
  });

  it('ADMIN : accès global, aucune requête d’affectation', async () => {
    const { service, prisma } = makeService(0);
    await expect(
      service.assertScopeCanAccess(ADMIN, 'retromobile-2027'),
    ).resolves.toBeUndefined();
    expect(prisma.exhibitor.count).not.toHaveBeenCalled();
  });

  it('SALES affecté au salon : autorisé (filtre principal OU secondaire)', async () => {
    const { service, prisma } = makeService(1);
    await expect(
      service.assertScopeCanAccess(SALES, 'retromobile-2027'),
    ).resolves.toBeUndefined();
    expect(prisma.exhibitor.count).toHaveBeenCalledWith({
      where: {
        sessionId: 'retromobile-2027',
        deleted: false,
        OR: [{ salespersonId: 'sp-1' }, { secondarySalespersonId: 'sp-1' }],
      },
    });
  });

  it('SALES non affecté au salon : refusé (403)', async () => {
    const { service } = makeService(0);
    await expect(
      service.assertScopeCanAccess(SALES, 'retromobile-2027'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('SALES sans commercial associé : refusé sans requête', async () => {
    const { service, prisma } = makeService(1);
    await expect(
      service.assertScopeCanAccess(SALES_NO_ID, 'retromobile-2027'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.exhibitor.count).not.toHaveBeenCalled();
  });
});

describe('SessionService.resolveForScope', () => {
  it('SALES non affecté : refusé même si la session existe', async () => {
    const { service } = makeService(0);
    await expect(
      service.resolveForScope(SALES, 'retromobile-2027'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('MANAGER : renvoie la session résolue', async () => {
    const { service } = makeService(0);
    const resolved = await service.resolveForScope(MANAGER, 'retromobile-2027');
    expect(resolved.sessionId).toBe('retromobile-2027');
  });
});

describe('SessionService.update — instance Klipso', () => {
  function makeUpdateService(klipsoInstance: string | null) {
    const prisma = {
      expoSession: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...SESSION_ROW, klipsoInstance }),
        update: jest.fn().mockResolvedValue(SESSION_ROW),
      },
    };
    const service = new SessionService(prisma as never);
    return { service, prisma };
  }

  it.each(['evil.example', 'evil.example/x#', 'user@evil', 'host:8443', '-x'])(
    'refuse une instance qui n’est pas un label DNS (%s)',
    async (instance) => {
      const { service, prisma } = makeUpdateService('cmxpsilmo');
      await expect(
        service.update('retromobile-2027', { klipsoInstance: instance }),
      ).rejects.toThrow('Instance Klipso invalide');
      expect(prisma.expoSession.update).not.toHaveBeenCalled();
    },
  );

  it('changer d’instance sans nouveau jeton efface le jeton stocké', async () => {
    const { service, prisma } = makeUpdateService('cmxpsilmo');
    await service.update('retromobile-2027', { klipsoInstance: 'cmxpwine' });
    const { data } = prisma.expoSession.update.mock.calls[0][0];
    expect(data.klipsoInstance).toBe('cmxpwine');
    expect(data.klipsoBasicToken).toBeNull();
  });

  it('renvoyer la même instance garde le jeton stocké', async () => {
    const { service, prisma } = makeUpdateService('cmxpsilmo');
    await service.update('retromobile-2027', { klipsoInstance: ' cmxpsilmo ' });
    const { data } = prisma.expoSession.update.mock.calls[0][0];
    expect(data).not.toHaveProperty('klipsoBasicToken');
  });
});
