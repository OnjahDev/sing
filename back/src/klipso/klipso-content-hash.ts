import { createHash } from 'node:crypto';

export function computeKlipsoContentHash(params: {
  products: Array<{ productId: string; quantity: number }>;
  idDossierExp: string;
  idSocieteFact: string;
  idIndividu: string;
}): string {
  const payload = {
    products: params.products
      .map((p) => ({
        id: p.productId,
        qty: Math.max(1, Math.floor(p.quantity)),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    idDossierExp: params.idDossierExp,
    idSocieteFact: params.idSocieteFact,
    idIndividu: params.idIndividu,
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
