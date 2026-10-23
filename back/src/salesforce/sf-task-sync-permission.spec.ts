import { isSfTaskSyncEnabledForSession } from './sf-task-sync-permission';

function buildPrisma(session: { sfTaskSyncEnabled: boolean } | null) {
  return {
    expoSession: { findUnique: jest.fn().mockResolvedValue(session) },
  } as never;
}

describe('isSfTaskSyncEnabledForSession', () => {
  it('autorise un salon dont le drapeau est vrai', async () => {
    await expect(
      isSfTaskSyncEnabledForSession(
        buildPrisma({ sfTaskSyncEnabled: true }),
        'silmo-paris-2026',
      ),
    ).resolves.toBe(true);
  });

  it('refuse un salon dont le drapeau est faux', async () => {
    await expect(
      isSfTaskSyncEnabledForSession(
        buildPrisma({ sfTaskSyncEnabled: false }),
        'gourmet-selection-2027',
      ),
    ).resolves.toBe(false);
  });

  // Fail closed : une session inconnue ou un id vide ne doit jamais être la raison pour
  // laquelle des tâches partent en production.
  it('refuse une session inconnue', async () => {
    await expect(
      isSfTaskSyncEnabledForSession(buildPrisma(null), 'inconnu'),
    ).resolves.toBe(false);
  });

  it('refuse un identifiant vide sans interroger la base', async () => {
    const prisma = buildPrisma({ sfTaskSyncEnabled: true });
    await expect(isSfTaskSyncEnabledForSession(prisma, '   ')).resolves.toBe(
      false,
    );
    expect(
      (prisma as unknown as { expoSession: { findUnique: jest.Mock } })
        .expoSession.findUnique,
    ).not.toHaveBeenCalled();
  });
});
