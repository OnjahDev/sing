import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Chiffrement au repos du jeton Gaia (`ExpoSession.klipsoBasicToken`).
 *
 * Pourquoi : cette colonne est, depuis `621afe4`, la **seule** source d'identifiants
 * Gaia. Or `deploy/cron-db-backup.sh` dépose un `pg_dump` de la production dans
 * `/srv/vas-dumps` chaque nuit avec 15 jours de rétention, et le wizard
 * `admin → db → restore` recopie un dump PROD vers STAGING ou LOCAL sans aucune
 * anonymisation. Les identifiants de production se retrouvaient donc en clair dans
 * quinze fichiers, puis dans la base de staging, qui sort du dry-run dès qu'un jeton
 * est présent.
 *
 * Ce que ça apporte, et ce que ça n'apporte pas : les dumps ne contiennent pas le
 * `.env`, donc le chiffrement neutralise exactement ce vecteur. Il ne protège pas de
 * qui a déjà accès au serveur, qui lit la clé avec le reste des secrets.
 *
 * **La clé doit différer entre environnements.** C'est ce qui fait qu'un dump de
 * production restauré sur staging produit des jetons que staging ne sait pas
 * déchiffrer : la protection échoue fermée, sans que personne ait à y penser.
 *
 * Format stocké : `v1:<iv>:<tag>:<chiffré>`, chaque partie en base64. Le préfixe de
 * version laisse la place à une rotation d'algorithme sans deviner la forme.
 */
const FORMAT_VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
export const KLIPSO_TOKEN_KEY_ENV = 'KLIPSO_TOKEN_KEY';

/** Un jeton stocké est chiffré, ou c'est un reliquat en clair d'avant ce commit. */
export function isEncryptedKlipsoToken(stored: string): boolean {
  return stored.startsWith(`${FORMAT_VERSION}:`);
}

function readKey(env: NodeJS.ProcessEnv): Buffer {
  const raw = env[KLIPSO_TOKEN_KEY_ENV]?.trim();
  if (!raw) {
    throw new Error(
      `${KLIPSO_TOKEN_KEY_ENV} absente : impossible de manipuler un jeton Gaia. ` +
        `Générez-la avec « openssl rand -base64 32 » et posez-la dans le .env de ` +
        `l'environnement (une clé différente par environnement).`,
    );
  }
  const key = Buffer.from(raw, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `${KLIPSO_TOKEN_KEY_ENV} invalide : ${key.length} octets décodés au lieu de ` +
        `${KEY_BYTES}. Attendu : « openssl rand -base64 32 ».`,
    );
  }
  return key;
}

/**
 * `sessionId` sert de données authentifiées : un jeton chiffré recopié d'un salon
 * vers un autre en base ne se déchiffre pas. Sans ça, un accès en écriture à la base
 * suffirait à détourner le compte Gaia de production vers un salon de test.
 */
export function encryptKlipsoToken(
  plainToken: string,
  sessionId: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const key = readKey(env);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(sessionId, 'utf8'));
  const encrypted = Buffer.concat([
    cipher.update(plainToken, 'utf8'),
    cipher.final(),
  ]);
  return [
    FORMAT_VERSION,
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

/**
 * Lève plutôt que de se replier sur la valeur brute : accepter un jeton en clair
 * maintiendrait la faille en silence, exactement le repli implicite que `621afe4` a
 * supprimé côté environnement. Le message dit quoi faire, la popup « Configurer »
 * étant à trente secondes.
 */
export function decryptKlipsoToken(
  storedToken: string,
  sessionId: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!isEncryptedKlipsoToken(storedToken)) {
    throw new Error(
      'Jeton Gaia enregistré en clair (format antérieur au chiffrement) : ' +
        'ressaisissez-le dans la popup « Configurer » du salon pour qu’il soit chiffré.',
    );
  }
  const [, ivPart, tagPart, payloadPart] = storedToken.split(':');
  if (!ivPart || !tagPart || !payloadPart) {
    throw new Error(
      'Jeton Gaia illisible : format attendu « v1:iv:tag:chiffré ».',
    );
  }
  const key = readKey(env);
  try {
    const decipher = createDecipheriv(
      ALGORITHM,
      key,
      Buffer.from(ivPart, 'base64'),
    );
    decipher.setAAD(Buffer.from(sessionId, 'utf8'));
    decipher.setAuthTag(Buffer.from(tagPart, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(payloadPart, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    // Volontairement muet sur la cause : mauvaise clé, jeton d'un autre salon ou
    // altération donnent la même réponse, et le détail n'aiderait qu'un attaquant.
    throw new Error(
      'Jeton Gaia indéchiffrable pour ce salon. Cas le plus courant : une base ' +
        'restaurée depuis un autre environnement, dont la clé diffère. ' +
        'Ressaisissez le jeton dans la popup « Configurer ».',
    );
  }
}
