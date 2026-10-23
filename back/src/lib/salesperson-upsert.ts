import type { PrismaClient } from '@prisma/client';

/** Email commercial normalisé (unicité en base). */
export function normalizeSalesRepEmail(
  email: string | null | undefined,
): string | null {
  if (email == null) {
    return null;
  }
  const n = email.trim().toLowerCase();
  return n.length > 0 ? n : null;
}

/** Suffixe des e-mails des commerciaux Comexposium (les autres sont des régies). */
export const COMEXPOSIUM_EMAIL_SUFFIX = '@comexposium.com';

export function isComexposiumCommercialEmail(email: string | null): boolean {
  return (
    email != null && email.toLowerCase().endsWith(COMEXPOSIUM_EMAIL_SUFFIX)
  );
}

/**
 * Owner opportunité SF géré par une régie — pas un commercial terrain VAS. Toute adresse
 * hors `@comexposium.com` est une régie (Promosalons, Salonifrancesi, IEC…) : elles suivent
 * toutes la même règle que Promosalons (issue #30).
 */
export function isAgencyCommercialEmail(email: string | null): boolean {
  return email != null && !isComexposiumCommercialEmail(email);
}

/** Ex. `fabrice.esso` → « Fabrice Esso » (repli si aucun nom catalogue). */
export function formatEmailLocalPartAsDisplayName(localPart: string): string {
  return localPart
    .split(/[._-]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function mergeRawSalespersonName(
  current: string | undefined,
  candidate: string | null | undefined,
): string {
  const next = (candidate ?? '').trim();
  if (next.length === 0) {
    return current ?? '';
  }
  if (!current || current.length === 0) {
    return next;
  }
  return next.length > current.length ? next : current;
}

/** Fusionne les libellés par email : un nom vide n’écrase jamais un nom déjà connu. */
export function buildSalespersonNamesByEmail(
  entries: SalespersonEmailEntry[],
): Map<string, string> {
  const rawByEmail = new Map<string, string>();
  for (const entry of entries) {
    const email = normalizeSalesRepEmail(entry.email);
    if (!email) {
      continue;
    }
    rawByEmail.set(
      email,
      mergeRawSalespersonName(rawByEmail.get(email), entry.name),
    );
  }

  const out = new Map<string, string>();
  for (const [email, raw] of rawByEmail) {
    out.set(email, salespersonDisplayNameFromEmail(email, raw));
  }
  return out;
}

export function salespersonDisplayNameFromEmail(
  email: string,
  name?: string | null,
): string {
  const trimmed = (name ?? '').trim();
  if (trimmed.length > 0) {
    return trimmed;
  }
  const local = (email.split('@')[0] ?? email).trim();
  if (local.length === 0) {
    return email;
  }
  const formatted = formatEmailLocalPartAsDisplayName(local);
  return formatted.length > 0 ? formatted : local;
}

export type SalespersonEmailEntry = {
  email: string;
  name: string;
};

/**
 * Crée ou met à jour les commerciaux distincts et retourne email → id.
 */
export async function upsertSalespeopleByEmail(
  prisma: PrismaClient,
  entries: SalespersonEmailEntry[],
): Promise<Map<string, string>> {
  const byEmail = buildSalespersonNamesByEmail(entries);

  const emails = [...byEmail.keys()];
  if (emails.length === 0) {
    return new Map();
  }

  const matchingUsers = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });
  const userIdByEmail = new Map(
    matchingUsers.map((u) => [u.email.trim().toLowerCase(), u.id] as const),
  );

  for (const [email, name] of byEmail) {
    const userId = userIdByEmail.get(email) ?? null;
    await prisma.salesperson.upsert({
      where: { email },
      create: { email, name, userId },
      update: { name, ...(userId ? { userId } : {}) },
    });
  }

  const salesRows = await prisma.salesperson.findMany({
    where: { email: { in: emails } },
    select: { id: true, email: true },
  });

  const salespersonIdByEmail = new Map(
    salesRows.map((s) => [s.email, s.id] as const),
  );

  for (const [email, salespersonId] of salespersonIdByEmail) {
    await prisma.emailRoleGrant.updateMany({
      where: { email, salespersonId: null },
      data: { salespersonId },
    });
  }

  return salespersonIdByEmail;
}

export type ResolvedExhibitorSalesAssignment = {
  opportunityOwnerEmail: string | null;
  opportunityOwnerName: string | null;
  opportunityOwnerSfUserId: string | null;
  /** True only when the opportunity owner is an agency (`isAgencyCommercialEmail`). */
  managedByAgency: boolean;
  /** Commercial principal du portefeuille app (owner terrain, Comexposium direct, ou référent si régie). */
  salespersonId: string | null;
  /** Autre commercial SF déclaré secondaire — visible aussi dans son portefeuille. */
  secondarySalespersonId: string | null;
};

/**
 * Affectation double (principal + secondaire) :
 * - principal : owner régie (toute adresse hors @comexposium.com) → commercial secondaire SF,
 *   la régie n'est alors pas rattachée au compte ; sans secondaire, la régie elle-même ;
 *   sinon owner Comexposium ;
 * - secondaire : l’autre commercial SF lorsqu’il est distinct du principal (ex. une régie
 *   renseignée en secondaire sur un compte d'un commercial Comexposium).
 */
export function resolveExhibitorSalesAssignment(params: {
  ownerEmail: string | null;
  ownerName: string | null;
  ownerSfUserId: string | null;
  secondaryEmail: string | null;
  salespersonIdByEmail: Map<string, string>;
}): ResolvedExhibitorSalesAssignment {
  const ownerEmail = normalizeSalesRepEmail(params.ownerEmail);
  const secondaryEmail = normalizeSalesRepEmail(params.secondaryEmail);
  const ownerName = params.ownerName?.trim() || null;
  const opportunityOwnerSfUserId = params.ownerSfUserId?.trim() || null;

  const secondaryFromEmail = secondaryEmail
    ? (params.salespersonIdByEmail.get(secondaryEmail) ?? null)
    : null;
  const ownerSalespersonId = ownerEmail
    ? (params.salespersonIdByEmail.get(ownerEmail) ?? null)
    : null;

  let salespersonId: string | null;
  if (isAgencyCommercialEmail(ownerEmail)) {
    // Sans référent Comexposium, la régie garde le compte : il remonte dans sa fiche
    // (Équipe commerciale) et sa tâche VAS lui est attribuée.
    salespersonId = secondaryFromEmail ?? ownerSalespersonId;
  } else if (ownerSalespersonId) {
    salespersonId = ownerSalespersonId;
  } else if (isComexposiumCommercialEmail(ownerEmail)) {
    salespersonId = ownerSalespersonId;
  } else {
    salespersonId = secondaryFromEmail;
  }

  const secondarySalespersonId =
    secondaryFromEmail && secondaryFromEmail !== salespersonId
      ? secondaryFromEmail
      : null;

  // Agency = the opportunity OWNER is an agency. A secondary salesperson alone does not
  // make the account an agency account (issue #60): a Comexposium owner keeps the task.
  const managedByAgency = isAgencyCommercialEmail(ownerEmail);

  return {
    opportunityOwnerEmail: ownerEmail,
    opportunityOwnerName: ownerName,
    opportunityOwnerSfUserId,
    managedByAgency,
    salespersonId,
    secondarySalespersonId,
  };
}
