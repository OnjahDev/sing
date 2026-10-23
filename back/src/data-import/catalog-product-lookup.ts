import type { PrismaClient } from '@prisma/client';

import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';

/** Produit catalogue pour scripts offline (extract / enrich groupes). */
export type CatalogProductForScripts = {
  code: string;
  nameFr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
  familyShort: string | null;
  categoryPath: string | null;
  imageId: string | null;
};

export type CatalogProductMapResult = {
  map: Map<string, CatalogProductForScripts>;
  source: 'prisma';
};

export type LoadCatalogProductMapOptions = {
  /** Si vrai, retourne une map vide au lieu d'échouer (nouvelle session sans import catalogue). */
  allowEmpty?: boolean;
};

export async function loadCatalogProductMap(
  prisma: PrismaClient,
  sessionId?: string,
  options?: LoadCatalogProductMapOptions,
): Promise<CatalogProductMapResult> {
  const sid = sessionId?.trim() || defaultSessionIdFromEnv();
  const fromDb = await prisma.product.findMany({
    where: { sessionId: sid },
    select: {
      code: true,
      nameFr: true,
      nameEn: true,
      descriptionFr: true,
      descriptionEn: true,
      familyShort: true,
      categoryPath: true,
      imageId: true,
    },
  });

  if (fromDb.length === 0) {
    if (options?.allowEmpty) {
      return { map: new Map(), source: 'prisma' };
    }
    throw new Error(
      'Catalogue produit vide en base — importer le catalogue généré avant les groupes ' +
        '(npm run data:import -- --catalog ou import reco).',
    );
  }

  const map = new Map(
    fromDb.map((p) => [
      p.code.trim(),
      {
        code: p.code.trim(),
        nameFr: p.nameFr,
        nameEn: p.nameEn,
        descriptionFr: p.descriptionFr,
        descriptionEn: p.descriptionEn,
        familyShort: p.familyShort,
        categoryPath: p.categoryPath,
        imageId: p.imageId,
      },
    ]),
  );
  return { map, source: 'prisma' };
}
