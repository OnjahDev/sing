export type ExhibitorContactFields = {
  contactFirstName?: string | null;
  contactLastName?: string | null;
  contactJobTitle?: string | null;
  contactEmail?: string | null;
};

export function exhibitorContactDisplayName(
  contact: ExhibitorContactFields,
): string {
  return [contact.contactFirstName, contact.contactLastName]
    .map((p) => p?.trim())
    .filter((p): p is string => Boolean(p))
    .join(" ");
}

/** Une ligne pour les méta du brief (nom, fonction, ou e-mail si seul). */
export function formatExhibitorContactSummary(
  contact: ExhibitorContactFields,
): string {
  const name = exhibitorContactDisplayName(contact);
  const jobTitle = contact.contactJobTitle?.trim() ?? "";
  const email = contact.contactEmail?.trim() ?? "";

  if (name && jobTitle) {
    return `${name} · ${jobTitle}`;
  }
  if (name) {
    return name;
  }
  if (jobTitle) {
    return jobTitle;
  }
  if (email) {
    return email;
  }
  return "";
}
