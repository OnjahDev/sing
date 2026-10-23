import type { KlipsoUpdateStrategy } from '../klipso/klipso.types';

export function parseKlipsoBasketExportStrategy(
  raw: string | null | undefined,
): KlipsoUpdateStrategy | undefined {
  switch (raw) {
    case 'RECREATE':
      return 'recreate';
    case 'UPDATE':
      return 'update';
    default:
      return undefined;
  }
}
