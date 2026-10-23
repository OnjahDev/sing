import { Prisma, type ExhibitorPrio, type TacheSF } from '@prisma/client';
import type { SalesforceTaskUpdateInput } from './salesforce.service';

/** Valeur par défaut du picklist `Statut_VAS__c` à la création de tâche. */
export const SF_TASK_STATUT_VAS_DEFAULT = 'Non contacté';

/** Statut Task standard (`Status`) à la création. */
export const SF_TASK_STATUS_DEFAULT = 'Not Started';

/** Variante FR renvoyée par certaines orgs à la lecture. */
const SF_TASK_STATUS_EDITABLE_FR = 'Non démarré';

/** Indique si le cycle de vie VAS peut modifier le contenu de la tâche. */
export function isSfTaskStatusEditable(status: string): boolean {
  const trimmed = status.trim();
  return (
    trimmed === SF_TASK_STATUS_DEFAULT || trimmed === SF_TASK_STATUS_EDITABLE_FR
  );
}

export type SalesforceTaskVasNumericFields = {
  score?: number;
  potentielVas?: number;
  caVasY?: number;
  caVasYMinus1?: number;
};

type DecimalLike = { toNumber(): number };

function decimalToNumber(
  value: DecimalLike | null | undefined,
): number | undefined {
  if (value == null) {
    return undefined;
  }
  const n = value.toNumber();
  return Number.isFinite(n) ? n : undefined;
}

/** Champs VAS numériques dérivés de la priorisation exposant. */
export function buildVasNumericFieldsFromExhibitorPrio(
  prio: ExhibitorPrio | null | undefined,
): SalesforceTaskVasNumericFields {
  if (!prio) {
    return {};
  }
  return {
    score: prio.rank + 1,
    potentielVas: decimalToNumber(prio.potentielVas),
    caVasY: decimalToNumber(prio.caVas),
    caVasYMinus1: decimalToNumber(prio.caVasPrec),
  };
}

function appendNumericVasFields(
  payload: Record<string, unknown>,
  fields: SalesforceTaskVasNumericFields,
): void {
  if (fields.score != null) {
    payload.Score__c = fields.score;
  }
  if (fields.potentielVas != null) {
    payload.Potentiel_VAS__c = fields.potentielVas;
  }
  if (fields.caVasY != null) {
    payload.CA_VAS_Y__c = fields.caVasY;
  }
  if (fields.caVasYMinus1 != null) {
    payload.CA_VAS_Y_1__c = fields.caVasYMinus1;
  }
}

/** Payload REST pour la création d'une Task VAS (champs custom). */
export function buildSalesforceTaskVasCreatePayload(
  prio: ExhibitorPrio | null | undefined,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    Statut_VAS__c: SF_TASK_STATUT_VAS_DEFAULT,
  };
  appendNumericVasFields(payload, buildVasNumericFieldsFromExhibitorPrio(prio));
  return payload;
}

/** Patch REST pour la mise à jour quotidienne (sans Statut_VAS__c). */
export function buildSalesforceTaskVasUpdatePatch(
  prio: ExhibitorPrio | null | undefined,
): SalesforceTaskUpdateInput {
  const payload: Record<string, unknown> = {};
  appendNumericVasFields(payload, buildVasNumericFieldsFromExhibitorPrio(prio));
  return payload;
}

function vasNumericFieldEqual(
  a: number | undefined,
  b: number | undefined,
): boolean {
  if (a == null && b == null) {
    return true;
  }
  if (a == null || b == null) {
    return false;
  }
  return a === b;
}

/** Compare les champs VAS numériques écrits sur une tâche Salesforce. */
export function areVasNumericFieldsEqual(
  a: SalesforceTaskVasNumericFields,
  b: SalesforceTaskVasNumericFields,
): boolean {
  return (
    vasNumericFieldEqual(a.score, b.score) &&
    vasNumericFieldEqual(a.potentielVas, b.potentielVas) &&
    vasNumericFieldEqual(a.caVasY, b.caVasY) &&
    vasNumericFieldEqual(a.caVasYMinus1, b.caVasYMinus1)
  );
}

/** Indique si les valeurs persistées sur TacheSF sont absentes (tâche legacy). */
export function hasPersistedVasFieldsOnTache(tache: TacheSF): boolean {
  return (
    tache.lastVasScore != null ||
    tache.lastVasPotentiel != null ||
    tache.lastVasCaY != null ||
    tache.lastVasCaYMinus1 != null
  );
}

/** Lit les dernières valeurs VAS persistées sur TacheSF. */
export function readVasNumericFieldsFromTache(
  tache: TacheSF,
): SalesforceTaskVasNumericFields {
  return {
    score: tache.lastVasScore ?? undefined,
    potentielVas: decimalToNumber(tache.lastVasPotentiel),
    caVasY: decimalToNumber(tache.lastVasCaY),
    caVasYMinus1: decimalToNumber(tache.lastVasCaYMinus1),
  };
}

function numberToDecimal(value: number | undefined): Prisma.Decimal | null {
  if (value == null || !Number.isFinite(value)) {
    return null;
  }
  return new Prisma.Decimal(value);
}

/** Colonnes `lastVas*` (scalaires, compatibles create et update Prisma). */
export type TacheSfVasColumns = {
  lastVasScore: number | null;
  lastVasPotentiel: Prisma.Decimal | null;
  lastVasCaY: Prisma.Decimal | null;
  lastVasCaYMinus1: Prisma.Decimal | null;
};

/** Colonnes Prisma à persister après écriture des champs VAS sur Salesforce. */
export function buildTacheSfVasColumns(
  fields: SalesforceTaskVasNumericFields,
): TacheSfVasColumns {
  return {
    lastVasScore: fields.score ?? null,
    lastVasPotentiel: numberToDecimal(fields.potentielVas),
    lastVasCaY: numberToDecimal(fields.caVasY),
    lastVasCaYMinus1: numberToDecimal(fields.caVasYMinus1),
  };
}

/**
 * True si les champs VAS courants diffèrent des valeurs persistées sur TacheSF.
 * Tâche legacy (aucune valeur persistée) ⇒ true (backfill).
 */
export function haveVasNumericFieldsChanged(
  current: SalesforceTaskVasNumericFields,
  tache: TacheSF,
): boolean {
  if (!hasPersistedVasFieldsOnTache(tache)) {
    return true;
  }
  return !areVasNumericFieldsEqual(
    current,
    readVasNumericFieldsFromTache(tache),
  );
}
