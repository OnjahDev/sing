import type { PrismaClient } from '@prisma/client';
import {
  buildExhibitorSearchPlainText,
  loadSessionTaxonomy,
} from './exhibitor-taxonomy';

/** Recalcule `search_document` à partir des champs exposant en base (carte d'identité). */
export async function refreshExhibitorSearchDocument(
  prisma: PrismaClient,
  exhibitorId: string,
): Promise<void> {
  const e = await prisma.exhibitor.findUnique({
    where: { id: exhibitorId },
    select: {
      sessionId: true,
      companyName: true,
      salesRepName: true,
      salesRepEmail: true,
      fidelity: true,
      implantationSectors: true,
      activityCategory: true,
      activityDomain: true,
      country: true,
      affiliatedCountry: true,
      contactFirstName: true,
      contactLastName: true,
      contactEmail: true,
      contactJobTitle: true,
    },
  });
  if (!e) {
    return;
  }
  const tax = await loadSessionTaxonomy(prisma, e.sessionId);
  const plain = buildExhibitorSearchPlainText(tax, {
    companyName: e.companyName,
    salesRepName: e.salesRepName,
    salesRepEmail: e.salesRepEmail,
    fidelity: e.fidelity,
    implantationSectors: e.implantationSectors,
    activityCategory: e.activityCategory,
    activityDomain: e.activityDomain,
    country: e.country,
    affiliatedCountry: e.affiliatedCountry,
    contactFirstName: e.contactFirstName,
    contactLastName: e.contactLastName,
    contactEmail: e.contactEmail,
    contactJobTitle: e.contactJobTitle,
  });
  await prisma.$executeRaw`
    UPDATE "expo_exhibitor"
    SET "search_document" = to_tsvector('simple', ${plain})
    WHERE "id" = ${exhibitorId}
  `;
}

/** Recalcule tous les `search_document` exposants. */
export async function refreshAllExhibitorSearchDocuments(
  prisma: PrismaClient,
): Promise<number> {
  const ids = await prisma.exhibitor.findMany({ select: { id: true } });
  for (const { id } of ids) {
    await refreshExhibitorSearchDocument(prisma, id);
  }
  return ids.length;
}
