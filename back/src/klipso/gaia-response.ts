/**
 * Lecture défensive d'une réponse Gaia.
 *
 * Gaia répond `401` avec un corps **vide**, et un proxy en amont peut renvoyer une page
 * HTML. Appeler `res.json()` avant d'avoir testé `res.ok` lève alors « Unexpected end of
 * JSON input », ce qui efface le code HTTP : l'appelant ne sait plus s'il a pris un 401,
 * un 502 ou une réponse malformée. On lit donc le corps en texte, puis on le parse.
 */
import type { GaiaApiResponse } from './klipso.types';

/** Corps de réponse Gaia, ou `null` s'il est vide ou n'est pas du JSON. */
export function parseGaiaBody<T>(raw: string): GaiaApiResponse<T> | null {
  if (!raw.trim()) {
    return null;
  }
  try {
    return JSON.parse(raw) as GaiaApiResponse<T>;
  } catch {
    return null;
  }
}

/** Décrit un corps illisible sans déverser une page HTML entière dans le message. */
export function describeUnparsableBody(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'corps vide';
  }
  const excerpt = trimmed.slice(0, 200).replace(/\s+/g, ' ');
  return `corps non JSON (${trimmed.length} octets) : ${excerpt}${
    trimmed.length > 200 ? '…' : ''
  }`;
}
