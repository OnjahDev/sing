import { Prisma, type Exhibitor, type ExhibitorPrio } from '@prisma/client';

/** Sentinelle de tri : supérieur à tout `rank` attendu dans le CSV prio. */
export const PRIO_SORT_MISSING_RANK = 2_000_000;

export type ExhibitorWithPrioBatch = Exhibitor & {
  _prioRow: ExhibitorPrio | null;
};

export async function batchAttachExhibitorPrioRows(
  prisma: {
    exhibitorPrio: {
      findMany: (args: {
        where: { sessionId: string; companyName: { in: string[] } };
      }) => Promise<ExhibitorPrio[]>;
    };
  },
  sessionId: string,
  exhibitors: Exhibitor[],
): Promise<ExhibitorWithPrioBatch[]> {
  const names = [...new Set(exhibitors.map((e) => e.companyName.trim()))];
  if (names.length === 0) {
    return [];
  }
  const prios = await prisma.exhibitorPrio.findMany({
    where: { sessionId, companyName: { in: names } },
  });
  const byCompany = new Map(
    prios.map((p) => [p.companyName.trim(), p] as const),
  );
  return exhibitors.map((e) => ({
    ...e,
    _prioRow: byCompany.get(e.companyName.trim()) ?? null,
  }));
}

/** Écart surface stand nu (édition courante − dernière participation). */
export function computeSurfaceDelta(
  surfaceStandNu: Prisma.Decimal,
  surfaceStandNuPrec: Prisma.Decimal,
): Prisma.Decimal {
  return surfaceStandNu.minus(surfaceStandNuPrec);
}

export function decimalToGraphqlString(
  value: { toString(): string } | null | undefined,
): string | null {
  if (value == null) {
    return null;
  }
  return value.toString();
}
