/**
 * Validation du secret de signature des sessions Better Auth.
 *
 * Ce secret signe les cookies de session : quiconque le connaît peut forger une
 * session valide pour n'importe quel compte, y compris ADMIN. Un fallback en dur
 * dans le code (ou une valeur d'exemple recopiée depuis `.env.example`) revient
 * donc à publier les clés de l'application dans le dépôt. Better Auth se contente
 * d'un avertissement dans ce cas et démarre quand même : on préfère refuser.
 */

/** Longueur minimale, alignée sur la recommandation de Better Auth. */
export const MIN_BETTER_AUTH_SECRET_LENGTH = 32;

/** Valeurs publiques ayant circulé dans le dépôt : elles n'ont aucune valeur de secret. */
const PLACEHOLDER_SECRETS = [
  'dev-secret-change-me',
  'change-me-use-at-least-32-random-characters-ok!!',
];

const GENERATE_HINT =
  'Générez-en un avec `openssl rand -base64 32` et placez-le dans BETTER_AUTH_SECRET.';

/**
 * Renvoie le secret à utiliser, ou lève si l'application signerait ses sessions
 * avec une valeur devinable. Aucun repli : un secret absent est une erreur de
 * configuration, y compris en développement.
 */
export function resolveBetterAuthSecret(env: {
  BETTER_AUTH_SECRET?: string;
}): string {
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? '';

  if (!secret) {
    throw new Error(
      `BETTER_AUTH_SECRET manquant : les sessions seraient signées avec une valeur connue et forgeables par n'importe qui. ${GENERATE_HINT}`,
    );
  }
  if (PLACEHOLDER_SECRETS.includes(secret.toLowerCase())) {
    throw new Error(
      `BETTER_AUTH_SECRET vaut une valeur d'exemple publiée dans le dépôt : elle ne protège rien. ${GENERATE_HINT}`,
    );
  }
  if (secret.length < MIN_BETTER_AUTH_SECRET_LENGTH) {
    throw new Error(
      `BETTER_AUTH_SECRET fait ${secret.length} caractères, il en faut au moins ${MIN_BETTER_AUTH_SECRET_LENGTH}. ${GENERATE_HINT}`,
    );
  }
  return secret;
}
