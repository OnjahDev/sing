import { randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { KlipsoSessionService } from './klipso-session.service';
import {
  encryptKlipsoToken,
  KLIPSO_TOKEN_KEY_ENV,
} from './klipso-token-cipher';

const SESSION_ID = 'session-silmo-2026';
const TOKEN = Buffer.from('vas-silmo:s3cr3t', 'utf8').toString('base64');

type StoredSession = {
  klipsoInstance: string | null;
  gaiaEventId: string | null;
  klipsoBasicToken: string | null;
  klipsoDevise: string | null;
};

function serviceFor(session: StoredSession | null): KlipsoSessionService {
  const prisma = {
    expoSession: { findUnique: jest.fn(() => Promise.resolve(session)) },
  } as unknown as PrismaService;
  return new KlipsoSessionService(prisma);
}

const configured = (token: string | null): StoredSession => ({
  klipsoInstance: 'cmxpsilmotest',
  gaiaEventId: 'event-1',
  klipsoBasicToken: token,
  klipsoDevise: 'EUR',
});

describe('KlipsoSessionService — jeton Gaia', () => {
  const previousKey = process.env[KLIPSO_TOKEN_KEY_ENV];

  beforeEach(() => {
    process.env[KLIPSO_TOKEN_KEY_ENV] = randomBytes(32).toString('base64');
  });

  afterAll(() => {
    if (previousKey === undefined) {
      delete process.env[KLIPSO_TOKEN_KEY_ENV];
    } else {
      process.env[KLIPSO_TOKEN_KEY_ENV] = previousKey;
    }
  });

  it('déchiffre le jeton du salon', async () => {
    const stored = encryptKlipsoToken(TOKEN, SESSION_ID);
    const svc = serviceFor(configured(stored));

    const ctx = await svc.resolveContext(SESSION_ID);

    expect(ctx.basicToken).toBe(TOKEN);
  });

  it('rend null quand le salon n’a pas de jeton (dry-run inchangé)', async () => {
    const svc = serviceFor(configured(null));

    const ctx = await svc.resolveContext(SESSION_ID);

    expect(ctx.basicToken).toBeNull();
  });

  it('lève sur un jeton illisible au lieu de basculer en dry-run silencieux', async () => {
    // Un jeton indéchiffrable traité comme absent ferait croire au commercial qu'il
    // pousse un vrai devis alors que rien ne partirait.
    const autreSalon = encryptKlipsoToken(TOKEN, 'session-autre-salon');
    const svc = serviceFor(configured(autreSalon));

    await expect(svc.resolveContext(SESSION_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('lève sur un reliquat de jeton en clair', async () => {
    const svc = serviceFor(configured(TOKEN));

    await expect(svc.resolveContext(SESSION_ID)).rejects.toThrow(
      /popup « Configurer »/,
    );
  });
});
