import { Prisma, type Exhibitor } from '@prisma/client';

/** Exposant visible dans le portefeuille d’un commercial (principal ou secondaire). */
export function exhibitorInSalespersonPortfolio(
  exhibitor: Pick<Exhibitor, 'salespersonId' | 'secondarySalespersonId'>,
  salespersonId: string,
): boolean {
  return (
    exhibitor.salespersonId === salespersonId ||
    exhibitor.secondarySalespersonId === salespersonId
  );
}

/** Filtre SQL portefeuille commercial (liste priorisée, filtres pays, scores, etc.). */
export function salespersonPortfolioScopeSql(
  salespersonId: string,
): Prisma.Sql {
  return Prisma.sql`AND (e."salespersonId" = ${salespersonId} OR e."secondarySalespersonId" = ${salespersonId})`;
}
