import { createSalesforceTask } from './salesforce-task.service';

const session = {
  instanceUrl: 'https://example.my.salesforce.com',
  apiVersion: 'v60.0',
  accessToken: 'tok',
};

function buildFetch() {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetchImpl = (url: string, init?: RequestInit) => {
    const body = JSON.parse(
      (init?.body as string | undefined) ?? '{}',
    ) as Record<string, unknown>;
    calls.push({ url, body });
    return Promise.resolve({
      ok: true,
      status: 201,
      statusText: 'Created',
      text: () =>
        Promise.resolve(JSON.stringify({ id: '00TNEW', success: true })),
    } as unknown as Response);
  };
  return { fetchImpl, calls };
}

describe('createSalesforceTask — WhatId', () => {
  const base = {
    ownerId: '005',
    recordTypeId: '012',
    subject: 'VAS',
    description: 'desc',
  };

  it('inclut WhatId dans le payload quand fourni', async () => {
    const { fetchImpl, calls } = buildFetch();
    const id = await createSalesforceTask(
      session,
      { ...base, whatId: '006ABC' },
      fetchImpl,
    );
    expect(id).toBe('00TNEW');
    expect(calls[0].body.WhatId).toBe('006ABC');
  });

  it('omet WhatId quand absent', async () => {
    const { fetchImpl, calls } = buildFetch();
    await createSalesforceTask(session, base, fetchImpl);
    expect(calls[0].body).not.toHaveProperty('WhatId');
  });

  it('omet WhatId quand chaîne vide', async () => {
    const { fetchImpl, calls } = buildFetch();
    await createSalesforceTask(session, { ...base, whatId: '   ' }, fetchImpl);
    expect(calls[0].body).not.toHaveProperty('WhatId');
  });

  it('inclut les champs VAS custom quand exhibitorPrio est fourni', async () => {
    const { fetchImpl, calls } = buildFetch();
    await createSalesforceTask(
      session,
      {
        ...base,
        exhibitorPrio: {
          rank: 0,
          potentielVas: { toNumber: () => 5000 } as never,
          caVas: { toNumber: () => 500 } as never,
          caVasPrec: { toNumber: () => 2000 } as never,
        } as never,
      },
      fetchImpl,
    );
    expect(calls[0].body).toMatchObject({
      Statut_VAS__c: 'Non contacté',
      Score__c: 1,
      Potentiel_VAS__c: 5000,
      CA_VAS_Y__c: 500,
      CA_VAS_Y_1__c: 2000,
    });
    expect(calls[0].body).not.toHaveProperty('Panier_VAS_en_cours__c');
    expect(calls[0].body).not.toHaveProperty('Produits_VAS_proposes__c');
  });

  it('omet les champs VAS numériques sans exhibitorPrio', async () => {
    const { fetchImpl, calls } = buildFetch();
    await createSalesforceTask(session, base, fetchImpl);
    expect(calls[0].body.Statut_VAS__c).toBe('Non contacté');
    expect(calls[0].body).not.toHaveProperty('Score__c');
    expect(calls[0].body).not.toHaveProperty('Potentiel_VAS__c');
  });

  it('omet Description (« Commentaires ») quand non fournie', async () => {
    const { fetchImpl, calls } = buildFetch();
    const { description: _description, ...withoutDescription } = base;
    await createSalesforceTask(session, withoutDescription, fetchImpl);
    expect(calls[0].body).not.toHaveProperty('Description');
  });

  it('utilise le statut standard FR et n’envoie pas de date d’échéance par défaut', async () => {
    const { fetchImpl, calls } = buildFetch();
    const { description: _description, ...withoutDescription } = base;
    await createSalesforceTask(session, withoutDescription, fetchImpl);
    expect(calls[0].body.Status).toBe('Not Started');
    expect(calls[0].body).not.toHaveProperty('ActivityDate');
  });
});
