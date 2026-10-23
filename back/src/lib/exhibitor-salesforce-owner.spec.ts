import {
  resolveSalesforceTaskOwnerEmail,
  resolveSalesforceTaskOwnerEmailFromExhibitor,
} from './exhibitor-salesforce-owner';
import { resolveExhibitorSalesAssignment } from './salesperson-upsert';

describe('resolveSalesforceTaskOwnerEmail', () => {
  it('assigne la tâche au référent Comexposium sur compte régie', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'sahwang@promosalons.co.kr',
        secondarySalespersonEmail: 'bettina.lancereau@comexposium.com',
        primarySalespersonEmail: 'bettina.lancereau@comexposium.com',
      }),
    ).toBe('bettina.lancereau@comexposium.com');
  });

  it('priorise le secondaire SF puis le principal app si régie sans secondaire explicite', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'agent@promosalons.com',
        secondarySalespersonEmail: 'fabrice.esso@comexposium.com',
        primarySalespersonEmail: 'bettina.lancereau@comexposium.com',
      }),
    ).toBe('fabrice.esso@comexposium.com');
  });

  it('retombe sur le commercial principal app si régie sans secondaire renseigné', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'sahwang@promosalons.co.kr',
        primarySalespersonEmail: 'bettina.lancereau@comexposium.com',
      }),
    ).toBe('bettina.lancereau@comexposium.com');
  });

  it('retourne null pour une régie sans référent Comexposium', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'sahwang@promosalons.co.kr',
      }),
    ).toBeNull();
  });

  it('bascule sur le référent quand le flag agence est posé (régie hors Promosalons, ex. Saloni Francesi)', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'dfioravanti@salonifrancesi.it',
        managedByAgency: true,
        secondarySalespersonEmail: 'fabrice.esso@comexposium.com',
      }),
    ).toBe('fabrice.esso@comexposium.com');
  });

  it('garde l’owner Comexposium même avec un secondaire renseigné (issue #60)', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'zoe.zhang@comexposium.com',
        managedByAgency: false,
        secondarySalespersonEmail: 'bettina.lancereau@comexposium.com',
      }),
    ).toBe('zoe.zhang@comexposium.com');
  });

  it('traite les autres régies comme Promosalons, même sans flag (issue #30)', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'dfioravanti@salonifrancesi.it',
        secondarySalespersonEmail: 'fabrice.esso@comexposium.com',
      }),
    ).toBe('fabrice.esso@comexposium.com');
  });

  it('conserve l’owner Comexposium direct', () => {
    expect(
      resolveSalesforceTaskOwnerEmail({
        opportunityOwnerEmail: 'bettina.lancereau@comexposium.com',
      }),
    ).toBe('bettina.lancereau@comexposium.com');
  });
});

/**
 * Issue #60: end to end from the import assignment (flag computed at import) to the
 * task owner, for the three cases of the ticket.
 */
describe('task owner from the imported assignment (issue #60)', () => {
  const emailById = new Map([
    ['sp-owner', 'owner@comexposium.com'],
    ['sp-secondary', 'secondary@comexposium.com'],
    ['sp-agency', 'agent@promosalons.com'],
  ]);
  const idByEmail = new Map(
    [...emailById].map(([id, email]) => [email, id] as [string, string]),
  );

  function taskOwnerFor(
    ownerEmail: string,
    secondaryEmail: string | null,
  ): { taskOwner: string | null; managedByAgency: boolean } {
    const a = resolveExhibitorSalesAssignment({
      ownerEmail,
      ownerName: null,
      ownerSfUserId: null,
      secondaryEmail,
      salespersonIdByEmail: idByEmail,
    });
    const toRef = (id: string | null) =>
      id ? { email: emailById.get(id) as string } : null;
    return {
      managedByAgency: a.managedByAgency,
      taskOwner: resolveSalesforceTaskOwnerEmailFromExhibitor({
        opportunityOwnerEmail: a.opportunityOwnerEmail,
        salesRepEmail: ownerEmail,
        managedByAgency: a.managedByAgency,
        salesperson: toRef(a.salespersonId),
        secondarySalesperson: toRef(a.secondarySalespersonId),
      }),
    };
  }

  it('owner Comexposium + secondaire : la tâche va au propriétaire, pas de badge régie', () => {
    expect(
      taskOwnerFor('owner@comexposium.com', 'secondary@comexposium.com'),
    ).toEqual({ taskOwner: 'owner@comexposium.com', managedByAgency: false });
  });

  it('owner Comexposium + secondaire régie : la tâche va au propriétaire', () => {
    expect(
      taskOwnerFor('owner@comexposium.com', 'agent@promosalons.com'),
    ).toEqual({ taskOwner: 'owner@comexposium.com', managedByAgency: false });
  });

  it('owner régie + secondaire Comexposium : la tâche va au secondaire (règle #30)', () => {
    expect(
      taskOwnerFor('agent@promosalons.com', 'secondary@comexposium.com'),
    ).toEqual({
      taskOwner: 'secondary@comexposium.com',
      managedByAgency: true,
    });
  });

  it('owner régie sans secondaire : la tâche reste à la régie (inchangé)', () => {
    expect(taskOwnerFor('agent@promosalons.com', null)).toEqual({
      taskOwner: 'agent@promosalons.com',
      managedByAgency: true,
    });
  });
});
