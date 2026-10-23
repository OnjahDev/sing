import type { Exhibitor } from '@prisma/client';

type ExhibitorContactFields = Pick<
  Exhibitor,
  'contactFirstName' | 'contactLastName' | 'contactEmail' | 'contactJobTitle'
>;

/** Nom affichable « prénom nom » (sans fonction). */
export function exhibitorContactDisplayName(
  exhibitor: ExhibitorContactFields,
): string {
  const parts = [
    exhibitor.contactFirstName?.trim(),
    exhibitor.contactLastName?.trim(),
  ].filter((p): p is string => Boolean(p));
  return parts.join(' ');
}

/** Email du contact principal, normalisé (chaîne vide si absent). */
export function exhibitorContactEmail(
  exhibitor: ExhibitorContactFields,
): string {
  return exhibitor.contactEmail?.trim() ?? '';
}

/** Variable prompt `{exposant.contact_principal}` : nom + fonction entre parenthèses. */
export function exhibitorContactPrincipalForPrompt(
  exhibitor: ExhibitorContactFields,
): string {
  const name = exhibitorContactDisplayName(exhibitor);
  const job = exhibitor.contactJobTitle?.trim();
  if (!name) {
    return job ?? '';
  }
  if (!job) {
    return name;
  }
  return `${name} (${job})`;
}
