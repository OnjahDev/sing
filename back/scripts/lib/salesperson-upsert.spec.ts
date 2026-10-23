import {
  buildSalespersonNamesByEmail,
  formatEmailLocalPartAsDisplayName,
  isAgencyCommercialEmail,
  isComexposiumCommercialEmail,
  resolveExhibitorSalesAssignment,
  salespersonDisplayNameFromEmail,
} from './salesperson-upsert';

describe('resolveExhibitorSalesAssignment', () => {
  const map = new Map([
    ['bettina.lancereau@comexposium.com', 'sp-bettina'],
    ['sahwang@promosalons.co.kr', 'sp-regie'],
  ]);

  it('traite les autres régies comme Promosalons : le secondaire Comexposium devient principal (issue #30)', () => {
    const map = new Map([
      ['dfioravanti@salonifrancesi.it', 'sp-donatella'],
      ['fabrice.esso@comexposium.com', 'sp-fabrice'],
    ]);
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'dfioravanti@salonifrancesi.it',
      ownerName: 'Donatella FIORAVANTI',
      ownerSfUserId: '00520000003on6sAAA',
      secondaryEmail: 'fabrice.esso@comexposium.com',
      salespersonIdByEmail: map,
    });
    expect(r.salespersonId).toBe('sp-fabrice');
    expect(r.secondarySalespersonId).toBeNull();
    expect(r.managedByAgency).toBe(true);
    expect(r.opportunityOwnerEmail).toBe('dfioravanti@salonifrancesi.it');
  });

  it('garde une autre régie en principal sans référent Comexposium', () => {
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'macczak@iec.international',
      ownerName: 'Robert MACCZAK',
      ownerSfUserId: null,
      secondaryEmail: null,
      salespersonIdByEmail: new Map([['macczak@iec.international', 'sp-iec']]),
    });
    expect(r.salespersonId).toBe('sp-iec');
    expect(r.secondarySalespersonId).toBeNull();
  });

  it('expose le commercial en secondaire quand il est déclaré secondaire SF', () => {
    const map = new Map([
      ['bettina.lancereau@comexposium.com', 'sp-bettina'],
      ['dfioravanti@salonifrancesi.it', 'sp-donatella'],
    ]);
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'bettina.lancereau@comexposium.com',
      ownerName: 'Bettina LANCEREAU PICHARD',
      ownerSfUserId: '005BET',
      secondaryEmail: 'dfioravanti@salonifrancesi.it',
      salespersonIdByEmail: map,
    });
    expect(r.salespersonId).toBe('sp-bettina');
    expect(r.secondarySalespersonId).toBe('sp-donatella');
    // Comexposium owner: a secondary agency does not make it an agency account (#60).
    expect(r.managedByAgency).toBe(false);
  });

  it('ne marque pas régie un compte Comexposium avec un secondaire Comexposium (issue #60)', () => {
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'bettina.lancereau@comexposium.com',
      ownerName: 'Bettina LANCEREAU PICHARD',
      ownerSfUserId: '005BET',
      secondaryEmail: 'fabrice.esso@comexposium.com',
      salespersonIdByEmail: new Map([
        ['bettina.lancereau@comexposium.com', 'sp-bettina'],
        ['fabrice.esso@comexposium.com', 'sp-fabrice'],
      ]),
    });
    expect(r.managedByAgency).toBe(false);
    expect(r.salespersonId).toBe('sp-bettina');
    expect(r.secondarySalespersonId).toBe('sp-fabrice');
  });

  it('priorise le commercial secondaire pour le portefeuille app (régie)', () => {
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'sahwang@promosalons.co.kr',
      ownerName: 'Sung-A HWANG',
      ownerSfUserId: '005OWNER',
      secondaryEmail: 'bettina.lancereau@comexposium.com',
      salespersonIdByEmail: map,
    });
    expect(r.salespersonId).toBe('sp-bettina');
    expect(r.secondarySalespersonId).toBeNull();
    expect(r.managedByAgency).toBe(true);
    expect(r.opportunityOwnerEmail).toBe('sahwang@promosalons.co.kr');
    expect(r.opportunityOwnerName).toBe('Sung-A HWANG');
    expect(r.opportunityOwnerSfUserId).toBe('005OWNER');
  });

  it('garde l’owner Comexposium en direct sans secondaire', () => {
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'bettina.lancereau@comexposium.com',
      ownerName: 'Bettina LANCEREAU PICHARD',
      ownerSfUserId: '005BET',
      secondaryEmail: null,
      salespersonIdByEmail: map,
    });
    expect(r.salespersonId).toBe('sp-bettina');
    expect(r.secondarySalespersonId).toBeNull();
    expect(r.managedByAgency).toBe(false);
  });

  it('garde la régie en principal sans référent Comexposium', () => {
    const r = resolveExhibitorSalesAssignment({
      ownerEmail: 'sahwang@promosalons.co.kr',
      ownerName: 'Sung-A HWANG',
      ownerSfUserId: null,
      secondaryEmail: null,
      salespersonIdByEmail: map,
    });
    expect(r.salespersonId).toBe('sp-regie');
    expect(r.secondarySalespersonId).toBeNull();
    expect(r.managedByAgency).toBe(true);
  });
});

describe('salespersonDisplayNameFromEmail', () => {
  it('conserve le nom catalogue quand il est renseigné', () => {
    expect(
      salespersonDisplayNameFromEmail(
        'fabrice.esso@comexposium.com',
        'Panawe fabrice ESSO SOLITOKI',
      ),
    ).toBe('Panawe fabrice ESSO SOLITOKI');
  });

  it('formate la partie locale de l’email en nom lisible', () => {
    expect(
      salespersonDisplayNameFromEmail('fabrice.esso@comexposium.com', null),
    ).toBe('Fabrice Esso');
    expect(formatEmailLocalPartAsDisplayName('bettina.lancereau')).toBe(
      'Bettina Lancereau',
    );
  });
});

describe('buildSalespersonNamesByEmail', () => {
  it('ne laisse pas un secondaire sans nom écraser le nom owner', () => {
    const names = buildSalespersonNamesByEmail([
      {
        email: 'fabrice.esso@comexposium.com',
        name: 'Panawe fabrice ESSO SOLITOKI',
      },
      { email: 'fabrice.esso@comexposium.com', name: '' },
      { email: 'fabrice.esso@comexposium.com', name: '' },
    ]);
    expect(names.get('fabrice.esso@comexposium.com')).toBe(
      'Panawe fabrice ESSO SOLITOKI',
    );
  });

  it('retombe sur un nom formaté si aucune ligne ne fournit de libellé', () => {
    const names = buildSalespersonNamesByEmail([
      { email: 'fabrice.esso@comexposium.com', name: '' },
    ]);
    expect(names.get('fabrice.esso@comexposium.com')).toBe('Fabrice Esso');
  });
});

describe('isComexposiumCommercialEmail', () => {
  it('reconnaît @comexposium.com', () => {
    expect(isComexposiumCommercialEmail('fabrice.esso@comexposium.com')).toBe(
      true,
    );
    expect(isComexposiumCommercialEmail('x@promosalons.co.kr')).toBe(false);
  });
});

describe('isAgencyCommercialEmail', () => {
  it('traite toute adresse hors @comexposium.com comme une régie', () => {
    expect(isAgencyCommercialEmail('sahwang@promosalons.co.kr')).toBe(true);
    expect(isAgencyCommercialEmail('x@promosalons.com')).toBe(true);
    expect(isAgencyCommercialEmail('dfioravanti@salonifrancesi.it')).toBe(true);
    expect(isAgencyCommercialEmail('fabrice.esso@comexposium.com')).toBe(false);
    expect(isAgencyCommercialEmail(null)).toBe(false);
  });
});
