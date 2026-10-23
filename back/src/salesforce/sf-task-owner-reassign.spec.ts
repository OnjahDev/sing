import {
  buildOwnerRevertPlan,
  computeOwnerEmailPair,
  csvCell,
  ownerReassignRowsToCsv,
  parseCsv,
  reassignSalesforceTaskOwners,
  reportRowsToShare,
  type CurrentTaskOwner,
  type OwnerReassignCandidate,
  type OwnerReassignPort,
} from './sf-task-owner-reassign';

const OWNER = 'owner@comexposium.com';
const SECONDARY = 'secondary@comexposium.com';
const AGENCY = 'agent@promosalons.com';

const USER_IDS: Record<string, string> = {
  [OWNER]: '005000000000001AAA',
  [SECONDARY]: '005000000000002AAA',
  [AGENCY]: '005000000000003AAA',
};

describe('computeOwnerEmailPair', () => {
  it('owner Comexposium + secondaire (flag corrigé) : à réattribuer du secondaire vers le propriétaire', () => {
    expect(
      computeOwnerEmailPair({
        opportunityOwnerEmail: OWNER,
        salesRepEmail: OWNER,
        managedByAgency: false,
        salesperson: { email: OWNER },
        secondarySalesperson: { email: SECONDARY },
      }),
    ).toEqual({ expectedEmail: OWNER, legacyEmail: SECONDARY });
  });

  it('owner régie + secondaire Comexposium : rien à faire (règle #30 inchangée)', () => {
    expect(
      computeOwnerEmailPair({
        opportunityOwnerEmail: AGENCY,
        salesRepEmail: AGENCY,
        managedByAgency: true,
        salesperson: { email: SECONDARY },
        secondarySalesperson: null,
      }),
    ).toBeNull();
  });

  it('owner régie sans secondaire : rien à faire', () => {
    expect(
      computeOwnerEmailPair({
        opportunityOwnerEmail: AGENCY,
        salesRepEmail: AGENCY,
        managedByAgency: true,
        salesperson: { email: AGENCY },
        secondarySalesperson: null,
      }),
    ).toBeNull();
  });

  it('flag resté faux en base (compte absent du ré-import) : réattribué quand même', () => {
    expect(
      computeOwnerEmailPair({
        opportunityOwnerEmail: OWNER,
        salesRepEmail: OWNER,
        managedByAgency: true,
        salesperson: { email: OWNER },
        secondarySalesperson: { email: SECONDARY },
      }),
    ).toEqual({ expectedEmail: OWNER, legacyEmail: SECONDARY });
  });

  it('owner régie avec flag absent en base : la règle #30 reste appliquée', () => {
    expect(
      computeOwnerEmailPair({
        opportunityOwnerEmail: AGENCY,
        salesRepEmail: AGENCY,
        managedByAgency: false,
        salesperson: { email: SECONDARY },
        secondarySalesperson: null,
      }),
    ).toBeNull();
  });
});

function candidate(
  sfTaskId: string,
  overrides: Partial<OwnerReassignCandidate> = {},
): OwnerReassignCandidate {
  return {
    sessionId: 'sia-2027',
    dataLakeSessionLabel: 'SIA 2027',
    exhibitorId: `sia-2027:${sfTaskId}`,
    sfAccountId: '001000000000001AAA',
    companyName: 'INTERBEV',
    sfTaskId,
    expectedEmail: OWNER,
    legacyEmail: SECONDARY,
    ...overrides,
  };
}

function owner(id: string | null): CurrentTaskOwner {
  return { ownerId: id, ownerName: null, ownerEmail: null };
}

function makePort(
  owners: Record<string, string | null>,
  overrides: Partial<OwnerReassignPort> = {},
): OwnerReassignPort & { updateTaskOwners: jest.Mock } {
  return {
    getTaskOwners: jest.fn((ids: string[]) => {
      const m = new Map<string, CurrentTaskOwner>();
      for (const id of ids) {
        if (id in owners) {
          m.set(id, owner(owners[id]));
        }
      }
      return Promise.resolve(m);
    }),
    resolveUserId: jest.fn((email: string) =>
      Promise.resolve(USER_IDS[email] ?? null),
    ),
    updateTaskOwners: jest.fn((updates: Array<{ id: string }>) =>
      Promise.resolve(updates.map((u) => ({ id: u.id, success: true }))),
    ),
    ...overrides,
  } as OwnerReassignPort & { updateTaskOwners: jest.Mock };
}

describe('reassignSalesforceTaskOwners', () => {
  it('dry-run par défaut : classe les tâches sans rien écrire', async () => {
    const port = makePort({
      '00T000000000001AAA': USER_IDS[SECONDARY],
      '00T000000000002AAA': USER_IDS[OWNER],
      '00T000000000003AAA': '005000000000099AAA',
      '00T000000000005AAA': USER_IDS[SECONDARY],
    });
    const rows = await reassignSalesforceTaskOwners(
      port,
      [
        candidate('00T000000000001AAA'),
        candidate('00T000000000002AAA'),
        candidate('00T000000000003AAA'),
        candidate('00T000000000004AAA'),
        candidate('00T000000000005AAA', {
          expectedEmail: 'gone@comexposium.com',
        }),
      ],
      { apply: false },
    );
    expect(rows.map((r) => r.status)).toEqual([
      'to_update',
      'already_ok',
      'skipped_owner_changed',
      'task_not_found',
      'owner_unresolved',
    ]);
    expect(port.updateTaskOwners).not.toHaveBeenCalled();
    expect(reportRowsToShare(rows)).toHaveLength(4);
  });

  it('--apply : écrit seulement OwnerId des tâches à corriger', async () => {
    const port = makePort({
      '00T000000000001AAA': USER_IDS[SECONDARY],
      '00T000000000002AAA': '005000000000099AAA',
    });
    const rows = await reassignSalesforceTaskOwners(
      port,
      [candidate('00T000000000001AAA'), candidate('00T000000000002AAA')],
      { apply: true },
    );
    expect(port.updateTaskOwners).toHaveBeenCalledTimes(1);
    expect(port.updateTaskOwners).toHaveBeenCalledWith([
      { id: '00T000000000001AAA', ownerId: USER_IDS[OWNER] },
    ]);
    expect(rows[0].status).toBe('updated');
    expect(rows[1].status).toBe('skipped_owner_changed');
  });

  it('isole les erreurs : un rejet par tâche ou un lot en échec ne stoppe pas la suite', async () => {
    const ids = Array.from({ length: 5 }, (_, i) =>
      `00T00000000000${i}AAAA`.slice(0, 18),
    );
    const owners = Object.fromEntries(
      ids.map((id) => [id, USER_IDS[SECONDARY]]),
    );
    let call = 0;
    const port = makePort(owners, {
      updateTaskOwners: jest.fn((updates: Array<{ id: string }>) => {
        call++;
        if (call === 2) {
          return Promise.reject(new Error('HTTP 500'));
        }
        return Promise.resolve(
          updates.map((u, i) =>
            i === 0
              ? {
                  id: u.id,
                  success: false,
                  errors: [{ message: 'INSUFFICIENT_ACCESS' }],
                }
              : { id: u.id, success: true },
          ),
        );
      }),
    });
    const rows = await reassignSalesforceTaskOwners(
      port,
      ids.map((id) => candidate(id)),
      { apply: true, batchSize: 2 },
    );
    expect(port.updateTaskOwners).toHaveBeenCalledTimes(3);
    expect(rows.map((r) => r.status)).toEqual([
      'error',
      'updated',
      'error',
      'error',
      'error',
    ]);
    expect(rows[0].detail).toBe('INSUFFICIENT_ACCESS');
    expect(rows[2].detail).toContain('HTTP 500');
  });

  it('une lecture Salesforce en échec marque le lot en erreur et continue', async () => {
    let call = 0;
    const port = makePort(
      { '00T000000000002AAA': USER_IDS[SECONDARY] },
      {
        getTaskOwners: jest.fn((ids: string[]) => {
          call++;
          if (call === 1) {
            return Promise.reject(new Error('timeout'));
          }
          return Promise.resolve(
            new Map(ids.map((id) => [id, owner(USER_IDS[SECONDARY])])),
          );
        }),
      },
    );
    const rows = await reassignSalesforceTaskOwners(
      port,
      [candidate('00T000000000001AAA'), candidate('00T000000000002AAA')],
      { apply: false, batchSize: 1 },
    );
    expect(rows.map((r) => r.status)).toEqual(['error', 'to_update']);
  });
});

describe('CSV', () => {
  it('neutralise les formules et échappe les guillemets', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell('INTERBEV')).toBe('INTERBEV');
    expect(csvCell(null)).toBe('');
  });

  it('produit une ligne par écart avec l’ancien et le nouveau propriétaire', () => {
    const csv = ownerReassignRowsToCsv([
      {
        ...candidate('00T000000000001AAA'),
        currentOwnerId: USER_IDS[SECONDARY],
        currentOwnerName: 'Secondary',
        currentOwnerEmail: SECONDARY,
        newOwnerId: USER_IDS[OWNER],
        status: 'updated',
        detail: '',
      },
    ]);
    const [header, line] = csv.trim().split('\n');
    expect(header).toBe(
      'session,compte,sfAccountId,sfTaskId,ancienOwnerEmail,ancienOwnerNom,ancienOwnerId,nouvelOwnerEmail,nouvelOwnerId,statut,detail',
    );
    expect(line).toBe(
      `sia-2027,INTERBEV,001000000000001AAA,00T000000000001AAA,${SECONDARY},Secondary,${USER_IDS[SECONDARY]},${OWNER},${USER_IDS[OWNER]},updated,`,
    );
  });
});

const isSfId = (v: string) => /^[a-zA-Z0-9]{15}(?:[a-zA-Z0-9]{3})?$/.test(v);

describe('buildOwnerRevertPlan / --revert-from', () => {
  const T1 = '00T000000000001AAA';
  const T2 = '00T000000000002AAA';
  const T3 = '00T000000000003AAA';

  async function applyReport(): Promise<string> {
    const port = makePort({
      [T1]: USER_IDS[SECONDARY],
      [T2]: USER_IDS[SECONDARY],
      [T3]: USER_IDS[OWNER],
    });
    const rows = await reassignSalesforceTaskOwners(
      port,
      [candidate(T1), candidate(T2, { companyName: '=EVIL()' }), candidate(T3)],
      { apply: true },
    );
    return ownerReassignRowsToCsv(reportRowsToShare(rows));
  }

  function revertPort(
    plan: ReturnType<typeof buildOwnerRevertPlan>,
    owners: Record<string, string | null>,
  ) {
    return makePort(owners, {
      resolveUserId: jest.fn((key: string) =>
        Promise.resolve(plan.userIds.get(key) ?? null),
      ),
    });
  }

  it('ne reprend que les lignes « updated », avec les ids du rapport', async () => {
    const plan = buildOwnerRevertPlan(await applyReport(), isSfId);
    expect(plan.candidates.map((c) => c.sfTaskId)).toEqual([T1, T2]);
    expect(plan.candidates[1].companyName).toBe('=EVIL()');
    // The former owner becomes the target, the owner we set is the one expected in SF.
    const c = plan.candidates[0];
    expect(plan.userIds.get(c.expectedEmail)).toBe(USER_IDS[SECONDARY]);
    expect(plan.userIds.get(c.legacyEmail)).toBe(USER_IDS[OWNER]);
  });

  it('aller-retour : remet l’ancien propriétaire, sans toucher une tâche modifiée à la main', async () => {
    const plan = buildOwnerRevertPlan(await applyReport(), isSfId);
    const port = revertPort(plan, {
      [T1]: USER_IDS[OWNER],
      [T2]: '005000000000099AAA',
    });
    const rows = await reassignSalesforceTaskOwners(port, plan.candidates, {
      apply: true,
    });
    expect(port.updateTaskOwners).toHaveBeenCalledWith([
      { id: T1, ownerId: USER_IDS[SECONDARY] },
    ]);
    expect(rows.map((r) => r.status)).toEqual([
      'updated',
      'skipped_owner_changed',
    ]);
  });

  it('dry-run par défaut : n’écrit rien', async () => {
    const plan = buildOwnerRevertPlan(await applyReport(), isSfId);
    const port = revertPort(plan, {
      [T1]: USER_IDS[OWNER],
      [T2]: USER_IDS[SECONDARY],
    });
    const rows = await reassignSalesforceTaskOwners(port, plan.candidates, {
      apply: false,
    });
    expect(port.updateTaskOwners).not.toHaveBeenCalled();
    expect(rows.map((r) => r.status)).toEqual(['to_update', 'already_ok']);
  });

  it('refuse un fichier qui n’est pas un rapport de réattribution', () => {
    expect(() => buildOwnerRevertPlan('a,b,c\n1,2,3\n', isSfId)).toThrow(
      'en-tête inattendu',
    );
  });

  it('lit les cellules entre guillemets', () => {
    expect(parseCsv('a,"b,c","d ""e"""\r\n1,2,3\n')).toEqual([
      ['a', 'b,c', 'd "e"'],
      ['1', '2', '3'],
    ]);
  });
});
