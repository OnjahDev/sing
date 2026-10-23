import fs from 'node:fs';
import path from 'node:path';

/**
 * Primitives partagées pour les backups JSON horodatés de /srv/vas-staging/backups
 * (prompts, pièces jointes LLM, …). Chaque type de backup a son préfixe ; rotation
 * et lookup sont scopés par préfixe pour que les types ne s'interfèrent jamais.
 */

export const DEFAULT_BACKUP_DIR = '/srv/vas-staging/backups';
export const BACKUP_MAX_KEEP = 5;
const SUFFIX = '.json';

/**
 * Répertoire des backups : `BACKUP_OUTPUT_DIR` (déploiement, ex. /srv/vas-dumps monté
 * dans le container) > `VAS_BACKUP_DIR` (override tests) > défaut.
 */
export function getBackupDir(): string {
  return (
    process.env.BACKUP_OUTPUT_DIR ??
    process.env.VAS_BACKUP_DIR ??
    DEFAULT_BACKUP_DIR
  );
}

/** Nom horodaté UTC : `<prefix>2026-05-23-143000.json`. */
export function buildBackupFilename(
  prefix: string,
  date: Date = new Date(),
): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  const ts =
    `${date.getUTCFullYear()}-${p(date.getUTCMonth() + 1)}-${p(date.getUTCDate())}` +
    `-${p(date.getUTCHours())}${p(date.getUTCMinutes())}${p(date.getUTCSeconds())}`;
  return `${prefix}${ts}${SUFFIX}`;
}

function listByPrefix(
  dir: string,
  prefix: string,
): { name: string; mtime: number }[] {
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith(SUFFIX))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
}

/** Supprime les backups du préfixe au-delà des `keep` plus récents. Retourne le nb supprimé. */
export function rotate(
  dir: string,
  prefix: string,
  keep: number = BACKUP_MAX_KEEP,
): number {
  if (!fs.existsSync(dir)) return 0;
  const files = listByPrefix(dir, prefix);
  if (files.length <= keep) return 0;
  const toDelete = files.slice(keep);
  for (const f of toDelete) fs.unlinkSync(path.join(dir, f.name));
  return toDelete.length;
}

/** Chemin absolu du backup le plus récent pour ce préfixe, ou null si aucun. */
export function findLatest(dir: string, prefix: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = listByPrefix(dir, prefix);
  return files.length > 0 ? path.join(dir, files[0].name) : null;
}
