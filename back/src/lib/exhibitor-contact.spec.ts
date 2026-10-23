import {
  exhibitorContactDisplayName,
  exhibitorContactPrincipalForPrompt,
} from './exhibitor-contact';

describe('exhibitorContactPrincipalForPrompt', () => {
  it('formate nom et fonction', () => {
    expect(
      exhibitorContactPrincipalForPrompt({
        contactFirstName: 'Marie',
        contactLastName: 'Dupont',
        contactEmail: null,
        contactJobTitle: 'Directrice',
      }),
    ).toBe('Marie Dupont (Directrice)');
  });

  it('retourne le nom seul sans fonction', () => {
    expect(
      exhibitorContactDisplayName({
        contactFirstName: 'Marie',
        contactLastName: 'Dupont',
        contactEmail: null,
        contactJobTitle: null,
      }),
    ).toBe('Marie Dupont');
  });
});
