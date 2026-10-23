import {
  OPEN_MICROSOFT_TENANTS,
  resolveMicrosoftTenantId,
} from './microsoft-tenant';

describe('resolveMicrosoftTenantId', () => {
  const guid = '11111111-2222-3333-4444-555555555555';

  it('renvoie le tenant quand un GUID est renseigné', () => {
    expect(resolveMicrosoftTenantId({ MICROSOFT_TENANT_ID: guid })).toBe(guid);
  });

  it('tolère les espaces autour de la valeur', () => {
    expect(
      resolveMicrosoftTenantId({ MICROSOFT_TENANT_ID: `  ${guid}  ` }),
    ).toBe(guid);
  });

  it('refuse une variable absente', () => {
    expect(() => resolveMicrosoftTenantId({})).toThrow(/manquant/i);
  });

  it('refuse une variable vide ou blanche', () => {
    expect(() =>
      resolveMicrosoftTenantId({ MICROSOFT_TENANT_ID: '   ' }),
    ).toThrow(/manquant/i);
  });

  it.each(OPEN_MICROSOFT_TENANTS)(
    'refuse le tenant ouvert « %s »',
    (tenant) => {
      expect(() =>
        resolveMicrosoftTenantId({ MICROSOFT_TENANT_ID: tenant }),
      ).toThrow(/comptes extérieurs à l'annuaire/);
    },
  );

  it('refuse un tenant ouvert quelle que soit la casse', () => {
    expect(() =>
      resolveMicrosoftTenantId({ MICROSOFT_TENANT_ID: 'COMMON' }),
    ).toThrow(/comptes extérieurs à l'annuaire/);
  });

  it('accepte un tenant ouvert avec l’opt-in explicite', () => {
    expect(
      resolveMicrosoftTenantId({
        MICROSOFT_TENANT_ID: 'common',
        MICROSOFT_ALLOW_ANY_TENANT: 'true',
      }),
    ).toBe('common');
  });

  it('retombe sur « common » si l’opt-in est posé sans tenant', () => {
    expect(
      resolveMicrosoftTenantId({ MICROSOFT_ALLOW_ANY_TENANT: 'TRUE' }),
    ).toBe('common');
  });

  it('ignore un opt-in qui ne vaut pas exactement « true »', () => {
    expect(() =>
      resolveMicrosoftTenantId({
        MICROSOFT_TENANT_ID: 'common',
        MICROSOFT_ALLOW_ANY_TENANT: '1',
      }),
    ).toThrow(/comptes extérieurs à l'annuaire/);
  });
});
