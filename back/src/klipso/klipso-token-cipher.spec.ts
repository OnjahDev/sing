import { randomBytes } from 'node:crypto';
import {
  decryptKlipsoToken,
  encryptKlipsoToken,
  isEncryptedKlipsoToken,
  KLIPSO_TOKEN_KEY_ENV,
} from './klipso-token-cipher';

const newKey = () => randomBytes(32).toString('base64');
const envWith = (key: string): NodeJS.ProcessEnv => ({
  [KLIPSO_TOKEN_KEY_ENV]: key,
});

const SESSION = 'session-silmo-2026';
// Ce qu'on stocke vraiment : base64 de « login:motdepasse ».
const TOKEN = Buffer.from('vas-silmo:s3cr3t', 'utf8').toString('base64');

describe('encryptKlipsoToken / decryptKlipsoToken', () => {
  it('rend le jeton d’origine après un aller-retour', () => {
    const env = envWith(newKey());

    const stored = encryptKlipsoToken(TOKEN, SESSION, env);

    expect(decryptKlipsoToken(stored, SESSION, env)).toBe(TOKEN);
  });

  it('ne laisse pas transparaître le jeton dans la valeur stockée', () => {
    const env = envWith(newKey());

    const stored = encryptKlipsoToken(TOKEN, SESSION, env);

    expect(stored).not.toContain(TOKEN);
    expect(stored).not.toContain('s3cr3t');
    expect(isEncryptedKlipsoToken(stored)).toBe(true);
  });

  it('produit un chiffré différent à chaque fois (IV aléatoire)', () => {
    const env = envWith(newKey());

    const first = encryptKlipsoToken(TOKEN, SESSION, env);
    const second = encryptKlipsoToken(TOKEN, SESSION, env);

    expect(first).not.toBe(second);
    expect(decryptKlipsoToken(second, SESSION, env)).toBe(TOKEN);
  });

  it('refuse de déchiffrer avec la clé d’un autre environnement', () => {
    // C'est la raison d'être du dispositif : un dump PROD restauré sur staging y
    // installait des identifiants de production utilisables. Avec une clé par
    // environnement, ils y sont inertes.
    const prod = envWith(newKey());
    const staging = envWith(newKey());

    const stored = encryptKlipsoToken(TOKEN, SESSION, prod);

    expect(() => decryptKlipsoToken(stored, SESSION, staging)).toThrow(
      /indéchiffrable/i,
    );
  });

  it('refuse un jeton recopié sur un autre salon', () => {
    // Sans données authentifiées, un accès en écriture à la base suffirait à
    // détourner le compte Gaia de production vers un salon de test.
    const env = envWith(newKey());

    const stored = encryptKlipsoToken(TOKEN, SESSION, env);

    expect(() =>
      decryptKlipsoToken(stored, 'session-autre-salon', env),
    ).toThrow(/indéchiffrable/i);
  });

  it('détecte une altération du chiffré', () => {
    const env = envWith(newKey());
    const stored = encryptKlipsoToken(TOKEN, SESSION, env);
    const [version, iv, tag, payload] = stored.split(':');
    const flipped = Buffer.from(payload, 'base64');
    flipped[0] ^= 0xff;
    const tampered = [version, iv, tag, flipped.toString('base64')].join(':');

    expect(() => decryptKlipsoToken(tampered, SESSION, env)).toThrow(
      /indéchiffrable/i,
    );
  });

  it('refuse un jeton resté en clair plutôt que de s’y replier', () => {
    // Le repli silencieux supprimé par 621afe4, côté base cette fois : accepter le
    // clair maintiendrait la faille sans que personne le voie.
    const env = envWith(newKey());

    expect(() => decryptKlipsoToken(TOKEN, SESSION, env)).toThrow(
      /ressaisissez-le dans la popup/i,
    );
  });

  it('exige la clé, et le dit avec la commande pour la générer', () => {
    expect(() => encryptKlipsoToken(TOKEN, SESSION, {})).toThrow(
      /openssl rand -base64 32/,
    );
    expect(() => decryptKlipsoToken('v1:a:b:c', SESSION, {})).toThrow(
      /openssl rand -base64 32/,
    );
  });

  it('refuse une clé qui ne fait pas 32 octets', () => {
    const tooShort = envWith(randomBytes(16).toString('base64'));

    expect(() => encryptKlipsoToken(TOKEN, SESSION, tooShort)).toThrow(
      /16 octets décodés au lieu de 32/,
    );
  });

  it('signale un format tronqué', () => {
    const env = envWith(newKey());

    expect(() =>
      decryptKlipsoToken('v1:seulement-un-champ', SESSION, env),
    ).toThrow(/format attendu/i);
  });
});

describe('isEncryptedKlipsoToken', () => {
  it('distingue un jeton chiffré d’un reliquat en clair', () => {
    expect(isEncryptedKlipsoToken('v1:iv:tag:payload')).toBe(true);
    expect(isEncryptedKlipsoToken(TOKEN)).toBe(false);
    expect(isEncryptedKlipsoToken('')).toBe(false);
  });
});
