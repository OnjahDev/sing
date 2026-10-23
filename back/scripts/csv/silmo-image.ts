import path from 'node:path';

/**
 * Normalise `x_Image/foo.jpg` ou chemin vide → clé fichier (`foo.jpg`) pour `data/input/images`.
 */
export function silmoCsvImageToStorageKey(
  cell: string | undefined | null,
): string | null {
  if (cell == null) return null;
  const t = String(cell).trim();
  if (t.length === 0) return null;
  const normalized = t.replace(/^x_Image\//i, '').replace(/\\/g, '/');
  const base = path.posix.basename(normalized);
  return base.length > 0 ? base : null;
}
