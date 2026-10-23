import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { getDataInputDir } from './data-paths';

/** `code_marketing` → generic label of the catalogue card (VAS nomenclature). */
export type CodeMarketingLabels = Map<string, string>;

/**
 * Card labels shared with vas_recommender (`data/input/code_marketing_labels.csv`).
 * Generated from the VAS nomenclature by `python -m vas_recommender.group_labels`;
 * the derivation rule lives there only (issue #47).
 */
export function getCodeMarketingLabelsFile(): string {
  return path.join(getDataInputDir(), 'code_marketing_labels.csv');
}

/**
 * Loads the label file. A missing or unreadable file yields an empty map: cards
 * then show their code marketing, never the name of one of their formats.
 */
export function loadCodeMarketingLabels(
  file: string = getCodeMarketingLabelsFile(),
  onLog?: (message: string) => void,
): CodeMarketingLabels {
  const labels: CodeMarketingLabels = new Map();
  if (!fs.existsSync(file)) {
    onLog?.(
      `${path.basename(file)} absent : les cartes afficheront le code marketing.`,
    );
    return labels;
  }
  try {
    const rows = parse<Record<string, string | undefined>>(
      fs.readFileSync(file, 'utf-8'),
      { columns: true, skip_empty_lines: true, trim: true, bom: true },
    );
    for (const row of rows) {
      const code = row.code_marketing?.trim().toUpperCase();
      const label = row.label?.trim();
      if (code && label) labels.set(code, label);
    }
  } catch (err) {
    onLog?.(
      `${path.basename(file)} illisible (${(err as Error).message}), cartes nommées par code marketing.`,
    );
    labels.clear();
  }
  return labels;
}

/** Card name: curated `nomGroupeMap` > nomenclature label > the code itself. */
export function resolveGroupName(
  codeMarketing: string,
  nomGroupeMap: Record<string, string>,
  labels: CodeMarketingLabels,
): string {
  const code = codeMarketing.trim();
  return nomGroupeMap[code]?.trim() || labels.get(code.toUpperCase()) || code;
}
