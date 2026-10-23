/** Code taxonomy opaque dérivé d'un libellé prospection (ex. « Montures 8 - Luxe » → `MONTURES_8_LUXE`). */
export function taxonomyCodeFromLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_')
    .slice(0, 80);
}
