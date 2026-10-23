import type { Exhibitor, ExhibitorPrio } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';

const inflightPrio = Symbol('exhibitorPrioInflight');

export type ExhibitorGraphqlParent = Exhibitor & {
  _prioRow?: ExhibitorPrio | null;
  [inflightPrio]?: Promise<ExhibitorPrio | null>;
};

/**
 * Une requête prio par exposant et par exécution GraphQL (promesse partagée entre champs).
 */
export async function loadExhibitorPrioRow(
  prisma: PrismaService,
  parent: ExhibitorGraphqlParent,
): Promise<ExhibitorPrio | null> {
  if (parent._prioRow !== undefined) {
    return parent._prioRow;
  }
  if (!parent[inflightPrio]) {
    const sessionId = parent.sessionId?.trim() || defaultSessionIdFromEnv();
    parent[inflightPrio] = prisma.exhibitorPrio.findFirst({
      where: {
        sessionId,
        companyName: parent.companyName.trim(),
      },
    });
  }
  const row = await parent[inflightPrio];
  parent._prioRow = row;
  return row;
}
