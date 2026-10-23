import type { Exhibitor } from '@prisma/client';
import { isAgencyCommercialEmail } from './salesperson-upsert';

function normalizeSalesRepEmail(
  email: string | null | undefined,
): string | null {
  if (email == null) {
    return null;
  }
  const normalized = email.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

/** Email du propriétaire opportunité SF (owner réel), pas le commercial applicatif fusionné. */
export function exhibitorOpportunityOwnerEmail(
  exhibitor: Pick<Exhibitor, 'opportunityOwnerEmail' | 'salesRepEmail'>,
): string | null {
  const fromLake = exhibitor.opportunityOwnerEmail?.trim();
  if (fromLake) {
    return fromLake;
  }
  const legacy = exhibitor.salesRepEmail?.trim();
  return legacy && legacy.length > 0 ? legacy : null;
}

export type SalesforceTaskOwnerEmailInput = {
  opportunityOwnerEmail?: string | null;
  salesRepEmail?: string | null;
  primarySalespersonEmail?: string | null;
  secondarySalespersonEmail?: string | null;
  /**
   * Account managed by an agency (`Exhibitor.managedByAgency`). Set at import time
   * to `isAgencyCommercialEmail(owner)`: true only when the opportunity owner is an
   * agency (any address outside `@comexposium.com`: Promosalons, Saloni Francesi,
   * IEC…). A secondary salesperson alone never sets it (issue #60). No agency with
   * a `@comexposium.com` owner address exists (production audit, 2026-10-20).
   */
  managedByAgency?: boolean | null;
};

/**
 * Email used as the `OwnerId` of the VAS Salesforce Task:
 * - agency owner (address outside `@comexposium.com`, or `managedByAgency`) →
 *   Comexposium referent (SF secondary salesperson, else the app primary
 *   salesperson, which is the agency itself when there is no referent);
 * - otherwise → the SF opportunity owner, even when a secondary is set (issue #60).
 */
export function resolveSalesforceTaskOwnerEmail(
  params: SalesforceTaskOwnerEmailInput,
): string | null {
  const ownerEmail =
    normalizeSalesRepEmail(params.opportunityOwnerEmail) ??
    normalizeSalesRepEmail(params.salesRepEmail);

  if (params.managedByAgency === true || isAgencyCommercialEmail(ownerEmail)) {
    return (
      normalizeSalesRepEmail(params.secondarySalespersonEmail) ??
      normalizeSalesRepEmail(params.primarySalespersonEmail)
    );
  }

  return ownerEmail;
}

export type ExhibitorForSalesforceTaskOwner = Pick<
  Exhibitor,
  'opportunityOwnerEmail' | 'salesRepEmail' | 'managedByAgency'
> & {
  salesperson?: { email: string } | null;
  secondarySalesperson?: { email: string } | null;
};

export function resolveSalesforceTaskOwnerEmailFromExhibitor(
  exhibitor: ExhibitorForSalesforceTaskOwner,
): string | null {
  return resolveSalesforceTaskOwnerEmail({
    opportunityOwnerEmail: exhibitor.opportunityOwnerEmail,
    salesRepEmail: exhibitor.salesRepEmail,
    managedByAgency: exhibitor.managedByAgency,
    primarySalespersonEmail: exhibitor.salesperson?.email ?? null,
    secondarySalespersonEmail: exhibitor.secondarySalesperson?.email ?? null,
  });
}
