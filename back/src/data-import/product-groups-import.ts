import type { PrismaClient } from '@prisma/client';
import { defaultSessionIdFromEnv } from '../lib/current-datalake-session';
import type { ProductGroupCsvRow } from './product-group-csv';

function productCodeCount(row: ProductGroupCsvRow): number {
  return (row.productCodes ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter(Boolean).length;
}

/** Une seule ligne par groupKey — évite qu'une entrée reco obsolète efface les liaisons produit. */
export function dedupeGroupRows(
  rows: ProductGroupCsvRow[],
): ProductGroupCsvRow[] {
  const byKey = new Map<string, ProductGroupCsvRow[]>();
  for (const row of rows) {
    const key = row.groupKey?.trim();
    if (!key) continue;
    const list = byKey.get(key) ?? [];
    list.push(row);
    byKey.set(key, list);
  }

  const deduped: ProductGroupCsvRow[] = [];
  for (const [key, groupRows] of byKey) {
    if (groupRows.length === 1) {
      deduped.push(groupRows[0]);
      continue;
    }
    const best = [...groupRows].sort((a, b) => {
      const codeDiff = productCodeCount(b) - productCodeCount(a);
      if (codeDiff !== 0) return codeDiff;
      const reviewA = a.needsReview?.trim() === 'true';
      const reviewB = b.needsReview?.trim() === 'true';
      if (reviewA !== reviewB) return reviewA ? 1 : -1;
      return 0;
    })[0];
    console.warn(
      `[dedupe] ${key} : ${groupRows.length} lignes CSV — conservation de la ligne avec ${productCodeCount(best)} code(s)`,
    );
    deduped.push(best);
  }
  return deduped;
}

export async function deactivateAbsentGroups(
  prisma: PrismaClient,
  activeKeys: Set<string>,
  sessionId: string,
): Promise<number> {
  if (activeKeys.size === 0) {
    return 0;
  }

  const sid = sessionId.trim();
  const staleGroups = await prisma.productGroup.findMany({
    where: {
      sessionId: sid,
      key: { notIn: [...activeKeys] },
      isActive: true,
    },
    select: { id: true, key: true },
  });

  if (staleGroups.length === 0) {
    return 0;
  }

  const staleIds = staleGroups.map((g) => g.id);
  const detached = await prisma.product.updateMany({
    where: { sessionId: sid, productGroupId: { in: staleIds } },
    data: { productGroupId: null },
  });
  const deactivated = await prisma.productGroup.updateMany({
    where: { id: { in: staleIds } },
    data: { isActive: false },
  });

  console.log(
    `Groupes absents du CSV courant : ${deactivated.count} désactivé(s), ` +
      `${detached.count} produit(s) détaché(s) (${staleGroups.map((g) => g.key).join(', ')})`,
  );
  return deactivated.count;
}

export async function importProductGroupsFromCsv(
  prisma: PrismaClient,
  options: {
    dryRun?: boolean;
    acceptAll?: boolean;
    rows: ProductGroupCsvRow[];
    sessionId?: string;
  },
): Promise<number> {
  if (!options.rows || options.rows.length === 0) {
    throw new Error('Import groupes : aucune ligne fournie (rows requis).');
  }

  const rows = dedupeGroupRows(options.rows);
  const acceptAll = options.acceptAll ?? false;
  const dryRun = options.dryRun ?? false;
  const sessionId = options.sessionId?.trim() || defaultSessionIdFromEnv();
  const activeKeys = new Set<string>();

  let imported = 0;
  for (const row of rows) {
    const key = row.groupKey?.trim();
    if (!key) continue;
    if (row.needsReview?.trim() === 'true' && !acceptAll) {
      const hasDescriptions =
        Boolean(row.descriptionFr?.trim()) &&
        Boolean(row.descriptionEn?.trim());
      if (!hasDescriptions) {
        console.warn(
          `[skip] ${key} : needsReview=true sans descriptions enrichies`,
        );
        continue;
      }
      console.warn(
        `[import] ${key} : needsReview=true (import quand même — codes catalogue manquants ou à valider)`,
      );
    }

    const codes = (row.productCodes ?? '')
      .split(';')
      .map((c) => c.trim())
      .filter(Boolean);
    const primaryCode = row.primaryProductCode?.trim() || codes[0] || '';

    const primaryProduct = primaryCode
      ? await prisma.product.findUnique({
          where: { sessionId_code: { sessionId, code: primaryCode } },
          select: { imageId: true },
        })
      : null;

    const data = {
      key,
      nameFr: row.nameFr?.trim() || key,
      nameEn: row.nameEn?.trim() || null,
      descriptionFr: row.descriptionFr?.trim() || null,
      descriptionEn: row.descriptionEn?.trim() || null,
      descriptionSource: row.descriptionSource?.trim() || null,
      familyShort: row.familyShort?.trim() || null,
      sousFamille: row.sousFamille?.trim() || null,
      sousSousFamille: row.sousSousFamille?.trim() || null,
      sortOrder: Number.parseInt(row.sortOrder ?? '0', 10) || 0,
      isActive: true,
      imageId: primaryProduct?.imageId ?? null,
    };

    if (dryRun) {
      activeKeys.add(key);
      imported += 1;
      continue;
    }

    let groupImageId = primaryProduct?.imageId ?? null;
    if (!groupImageId && codes.length > 0) {
      const memberWithImage = await prisma.product.findFirst({
        where: {
          sessionId,
          code: { in: codes },
          imageId: { not: null },
        },
        select: { imageId: true },
      });
      groupImageId = memberWithImage?.imageId ?? null;
    }
    if (groupImageId) {
      data.imageId = groupImageId;
    }

    const group = await prisma.productGroup.upsert({
      where: { sessionId_key: { sessionId, key } },
      create: { sessionId, ...data },
      update: data,
    });

    activeKeys.add(key);

    if (codes.length > 0) {
      const memberData: { productGroupId: string; imageId?: string } = {
        productGroupId: group.id,
      };
      if (groupImageId) {
        memberData.imageId = groupImageId;
      }
      const linked = await prisma.product.updateMany({
        where: { sessionId, code: { in: codes } },
        data: memberData,
      });
      const unlinked = await prisma.product.updateMany({
        where: {
          productGroupId: group.id,
          code: { notIn: codes },
        },
        data: { productGroupId: null },
      });
      console.log(
        `[import] ${key} : ${linked.count}/${codes.length} produit(s) lié(s)` +
          (unlinked.count > 0 ? `, ${unlinked.count} retiré(s)` : ''),
      );
      if (linked.count === 0) {
        console.warn(
          `[import] ${key} : aucun produit trouvé pour les codes ${codes.join(', ')}`,
        );
      }
      if (groupImageId) {
        console.log(
          `[import] ${key} : image partagée sur ${linked.count} produit(s)`,
        );
      }
    }

    imported += 1;
  }

  if (!dryRun) {
    await deactivateAbsentGroups(prisma, activeKeys, sessionId);
  }

  console.log(
    `${dryRun ? '[dry-run] ' : ''}Import groupes : ${imported} groupe(s) (session ${sessionId})`,
  );
  return imported;
}
