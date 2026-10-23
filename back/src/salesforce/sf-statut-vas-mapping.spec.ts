import {
  mapStatutVasToExhibitorSfStatus,
  isSfTaskVasStatusEditable,
} from './sf-statut-vas-mapping';

describe('mapStatutVasToExhibitorSfStatus', () => {
  it('mappe les valeurs du picklist FR vers l’enum', () => {
    expect(mapStatutVasToExhibitorSfStatus('Non contacté')).toBe(
      'NOT_CONTACTED',
    );
    expect(mapStatutVasToExhibitorSfStatus('Contacté sans réponse')).toBe(
      'CONTACTED_NO_RESPONSE',
    );
    expect(mapStatutVasToExhibitorSfStatus('Contacté sans décision')).toBe(
      'CONTACTED_NO_DECISION',
    );
    expect(mapStatutVasToExhibitorSfStatus('Intérêt')).toBe('INTEREST');
    expect(mapStatutVasToExhibitorSfStatus('Intention')).toBe('INTENTION');
    expect(mapStatutVasToExhibitorSfStatus('Option')).toBe('OPTION');
    expect(mapStatutVasToExhibitorSfStatus("Liste d'attente")).toBe('WAITLIST');
    expect(mapStatutVasToExhibitorSfStatus('VAS acheté')).toBe('VAS_PURCHASED');
    expect(mapStatutVasToExhibitorSfStatus('Refus')).toBe('REFUSED');
    expect(mapStatutVasToExhibitorSfStatus('Désisté')).toBe('WITHDRAWN');
  });

  it('tolère casse, espaces et apostrophe typographique', () => {
    expect(mapStatutVasToExhibitorSfStatus('  non  contacté ')).toBe(
      'NOT_CONTACTED',
    );
    expect(mapStatutVasToExhibitorSfStatus('liste d’attente')).toBe('WAITLIST');
    expect(mapStatutVasToExhibitorSfStatus('NON CONTACTÉ')).toBe(
      'NOT_CONTACTED',
    );
  });

  it('retourne null pour une valeur inconnue', () => {
    expect(mapStatutVasToExhibitorSfStatus('Statut inconnu')).toBeNull();
    expect(mapStatutVasToExhibitorSfStatus('Gagné')).toBeNull();
  });

  it('retourne null pour une valeur vide ou absente', () => {
    expect(mapStatutVasToExhibitorSfStatus('')).toBeNull();
    expect(mapStatutVasToExhibitorSfStatus('   ')).toBeNull();
    expect(mapStatutVasToExhibitorSfStatus(null)).toBeNull();
    expect(mapStatutVasToExhibitorSfStatus(undefined)).toBeNull();
  });
});

describe('isSfTaskVasStatusEditable', () => {
  it('autorise les statuts VAS non terminaux', () => {
    expect(isSfTaskVasStatusEditable('Non contacté')).toBe(true);
    expect(isSfTaskVasStatusEditable('Intérêt')).toBe(true);
    expect(isSfTaskVasStatusEditable('VAS acheté')).toBe(true);
  });

  it('refuse Refus et Désisté', () => {
    expect(isSfTaskVasStatusEditable('Refus')).toBe(false);
    expect(isSfTaskVasStatusEditable('Désisté')).toBe(false);
  });

  it('considère absent ou inconnu comme modifiable', () => {
    expect(isSfTaskVasStatusEditable(null)).toBe(true);
    expect(isSfTaskVasStatusEditable(undefined)).toBe(true);
    expect(isSfTaskVasStatusEditable('Not Started')).toBe(true);
    expect(isSfTaskVasStatusEditable('Statut inconnu')).toBe(true);
  });
});
