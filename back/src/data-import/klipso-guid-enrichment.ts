import type { PrismaClient } from '@prisma/client';
import type { DatalakeQueryRunner } from '../datalake-sql/create-datalake-query-runner';
import { fetchKlipsoProductLimits } from '../klipso/klipso-product-limits.query';

type SessionKlipsoContextRow = {
  gaiaEventId: string;
  klipsoInstance: string;
  /** `klipso.evenement.DevisesFact` — non renseigné sur 207 des 308 évènements. */
  devisesFact: string | null;
};

type DossierExpRow = {
  Id: string;
  IdSociete?: string | null;
  IdContactParticipation?: string | null;
};

/** Mappe un code analytique (ex. ASILMO26) vers le code évènement Klipso (SILMO26). */
export function eventCodeFromAnalytique(codeAnalytique: string): string {
  const trimmed = codeAnalytique.trim();
  if (/^A/i.test(trimmed)) {
    return trimmed.slice(1);
  }
  return trimmed;
}

const SESSION_KLIPSO_CONTEXT_QUERY = `
SELECT TOP 1
  e.Id AS gaiaEventId,
  LTRIM(RTRIM(s.x_INSTANCE)) AS klipsoInstance,
  NULLIF(LTRIM(RTRIM(e.DevisesFact)), N'') AS devisesFact
FROM klipso.evenement e
INNER JOIN klipso.x_sites_bo_V4 s ON s.x_GUIDEVT = e.Id
WHERE e.Code = @code
  AND NULLIF(LTRIM(RTRIM(s.x_INSTANCE)), N'') IS NOT NULL
ORDER BY s.x_Actif DESC, s.x_Annee DESC, s.ModifieLe DESC
`;

/**
 * Résout instance Gaia + GUID évènement + devise de facturation depuis le datalake
 * (`klipso.evenement` + `klipso.x_sites_bo_V4`), à partir du code analytique session.
 */
export async function fetchSessionKlipsoContextFromDatalake(
  datalake: DatalakeQueryRunner,
  codeAnalytique: string,
): Promise<SessionKlipsoContextRow | null> {
  const eventCode = eventCodeFromAnalytique(codeAnalytique);
  if (!eventCode) {
    return null;
  }
  const rows = await datalake.runQuery<SessionKlipsoContextRow>(
    SESSION_KLIPSO_CONTEXT_QUERY,
    (req) => req.input('code', eventCode),
  );
  const row = rows[0];
  const gaiaEventId = row?.gaiaEventId?.trim();
  const klipsoInstance = row?.klipsoInstance?.trim();
  if (!gaiaEventId || !klipsoInstance) {
    return null;
  }
  return {
    gaiaEventId,
    klipsoInstance,
    devisesFact: row?.devisesFact?.trim() || null,
  };
}

/**
 * Met à jour `klipsoInstance` + `gaiaEventId` + `klipsoDevise` sur la session depuis le
 * datalake. Chaque champ n'est écrit que s'il est vide : une valeur saisie à la main
 * dans la popup « Configurer » (typiquement l'instance de test en staging) n'est jamais
 * écrasée par le recalcul reco.
 *
 * `klipsoInstance` a une condition de plus : elle n'est jamais posée sur une session
 * qui porte déjà un jeton Gaia. Le datalake ne connaît que les instances de
 * **production**, et un jeton est émis pour une instance précise ; remplir le trou
 * automatiquement dirigerait ce jeton vers une instance pour laquelle il n'a pas été
 * délivré. Une session à jeton sans instance reste donc bloquée à l'export, avec le
 * message « Session non configurée pour Klipso », jusqu'à ce qu'un admin renseigne
 * les deux ensemble dans la popup.
 */
export async function enrichSessionKlipsoContext(
  prisma: PrismaClient,
  datalake: DatalakeQueryRunner,
  sessionId: string,
): Promise<boolean> {
  const session = await prisma.expoSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      codeAnalytique: true,
      klipsoInstance: true,
      gaiaEventId: true,
      klipsoDevise: true,
      klipsoBasicToken: true,
    },
  });
  if (!session) {
    return false;
  }

  const context = await fetchSessionKlipsoContextFromDatalake(
    datalake,
    session.codeAnalytique,
  );
  if (!context) {
    return false;
  }

  const data: {
    klipsoInstance?: string;
    gaiaEventId?: string;
    klipsoDevise?: string;
  } = {};
  if (!session.klipsoInstance?.trim() && !session.klipsoBasicToken?.trim()) {
    data.klipsoInstance = context.klipsoInstance;
  }
  if (!session.gaiaEventId?.trim()) {
    data.gaiaEventId = context.gaiaEventId;
  }
  // `DevisesFact` vide côté Klipso → on ne stocke rien : la lecture replie sur EUR,
  // comme Gaia le fait de son côté (confirmé par LENI, ticket #50738).
  if (!session.klipsoDevise?.trim() && context.devisesFact) {
    data.klipsoDevise = context.devisesFact;
  }
  if (Object.keys(data).length === 0) {
    return false;
  }

  await prisma.expoSession.update({
    where: { id: session.id },
    data,
  });
  return true;
}

export async function enrichExhibitorsKlipsoGuids(
  prisma: PrismaClient,
  datalake: DatalakeQueryRunner,
  sessionId: string,
): Promise<number> {
  const exhibitors = await prisma.exhibitor.findMany({
    where: {
      sessionId,
      calypsoDossierId: { not: null },
    },
    select: {
      id: true,
      calypsoDossierId: true,
      klipsoSocieteId: true,
      klipsoIndividuId: true,
    },
  });

  let updated = 0;
  for (const exhibitor of exhibitors) {
    const dossierId = exhibitor.calypsoDossierId?.trim();
    if (!dossierId) {
      continue;
    }
    if (exhibitor.klipsoSocieteId && exhibitor.klipsoIndividuId) {
      continue;
    }

    const rows = await datalake.runQuery<DossierExpRow>(
      `SELECT TOP 1 Id, IdSociete, IdContactParticipation
       FROM klipso.dossier_exp
       WHERE Id = @id`,
      (req) => req.input('id', dossierId),
    );
    const row = rows[0];
    if (!row) {
      continue;
    }

    await prisma.exhibitor.update({
      where: { id: exhibitor.id },
      data: {
        klipsoSocieteId: exhibitor.klipsoSocieteId ?? row.IdSociete ?? null,
        klipsoIndividuId:
          exhibitor.klipsoIndividuId ?? row.IdContactParticipation ?? null,
      },
    });
    updated += 1;
  }

  return updated;
}

/**
 * Remonte `klipso.produit.QteMaxi` sur les produits de la session (`Product.qteMaxi`).
 *
 * Plafond de commande par ligne, déclaré sur une minorité de produits — il sert à borner
 * la saisie côté panier, le contrôle bloquant restant une lecture live du datalake au
 * moment de l'export (le plafond peut avoir changé depuis le dernier import).
 *
 * Volontairement séparé de `stockDisponible`, qui reste alimenté par le CSV du
 * recommender : cette colonne-là pilote déjà les recommandations, le catalogue V2 et les
 * prompts, et n'a pas à bouger dans le cadre des garde-fous Klipso.
 *
 * @returns nombre de produits dont la valeur a changé.
 */
export async function enrichProductsKlipsoQteMaxi(
  prisma: PrismaClient,
  datalake: DatalakeQueryRunner,
  sessionId: string,
): Promise<number> {
  const products = await prisma.product.findMany({
    where: { sessionId, klipsoProduitId: { not: null } },
    select: { id: true, klipsoProduitId: true, qteMaxi: true },
  });
  if (products.length === 0) {
    return 0;
  }

  const limitsById = await fetchKlipsoProductLimits(
    datalake,
    products
      .map((product) => product.klipsoProduitId)
      .filter((id): id is string => !!id),
  );

  // Les produits sont regroupés par plafond, puis écrits en un `updateMany` par valeur
  // distincte. Un update par produit ferait plus de mille requêtes séquentielles sur un
  // salon comme SILMO, à chaque recalcul, pour une poignée de valeurs différentes.
  const idsByQteMaxi = new Map<number | null, string[]>();
  for (const product of products) {
    const klipsoProduitId = product.klipsoProduitId?.trim();
    if (!klipsoProduitId) {
      continue;
    }
    // Produit absent du datalake → on garde la valeur connue plutôt que de l'effacer.
    const limits = limitsById.get(klipsoProduitId);
    if (!limits) {
      continue;
    }
    // Un plafond retiré côté Klipso doit l'être aussi côté VAS : on écrit aussi `null`.
    if (limits.qteMaxi === product.qteMaxi) {
      continue;
    }
    const ids = idsByQteMaxi.get(limits.qteMaxi);
    if (ids) {
      ids.push(product.id);
    } else {
      idsByQteMaxi.set(limits.qteMaxi, [product.id]);
    }
  }

  let updated = 0;
  for (const [qteMaxi, ids] of idsByQteMaxi) {
    const result = await prisma.product.updateMany({
      where: { id: { in: ids } },
      data: { qteMaxi },
    });
    updated += result.count;
  }

  return updated;
}
