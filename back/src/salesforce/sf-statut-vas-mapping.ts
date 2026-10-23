import type { ExhibitorSfStatus } from '@prisma/client';

/**
 * Normalise un libellé de picklist Salesforce pour le rendre comparable :
 * minuscules, sans accents, apostrophes typographiques unifiées, espaces compactés.
 */
function normalizeLabel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’`´]/g, "'")
    .replace(/\s+/g, ' ');
}

/**
 * Picklist `Statut_VAS__c` (FR) → enum local `ExhibitorSfStatus`.
 * Couvre les 10 valeurs du référentiel Salesforce. Toute valeur inconnue ou
 * vide retourne `null` (affiché « — »).
 */
const LABEL_TO_STATUS: Record<string, ExhibitorSfStatus> = {
  'non contacte': 'NOT_CONTACTED',
  'contacte sans reponse': 'CONTACTED_NO_RESPONSE',
  'contacte sans decision': 'CONTACTED_NO_DECISION',
  interet: 'INTEREST',
  intention: 'INTENTION',
  option: 'OPTION',
  "liste d'attente": 'WAITLIST',
  'vas achete': 'VAS_PURCHASED',
  refus: 'REFUSED',
  desiste: 'WITHDRAWN',
};

/**
 * Convertit la valeur du champ Salesforce `Statut_VAS__c` en `ExhibitorSfStatus`.
 * Retourne `null` si la valeur est absente, vide ou non représentée dans l'enum.
 */
export function mapStatutVasToExhibitorSfStatus(
  label: string | null | undefined,
): ExhibitorSfStatus | null {
  if (!label) {
    return null;
  }
  const normalized = normalizeLabel(label);
  if (!normalized) {
    return null;
  }
  return LABEL_TO_STATUS[normalized] ?? null;
}

/** Statuts VAS terminaux : plus de MAJ de contenu (champs numériques VAS). */
export const SF_TASK_VAS_TERMINAL_STATUSES = [
  'REFUSED',
  'WITHDRAWN',
] as const satisfies readonly ExhibitorSfStatus[];

/**
 * Indique si la tâche peut encore être enrichie côté VAS (reco / champs numériques).
 * Absent ou inconnu → modifiable (équivalent « Non contacté » en attente de sync).
 */
export function isSfTaskVasStatusEditable(
  label: string | null | undefined,
): boolean {
  const mapped = mapStatutVasToExhibitorSfStatus(label);
  if (mapped == null) {
    return true;
  }
  return !(
    SF_TASK_VAS_TERMINAL_STATUSES as readonly ExhibitorSfStatus[]
  ).includes(mapped);
}
