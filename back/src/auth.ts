import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { resolveBetterAuthSecret } from './better-auth-secret';
import { resolveMicrosoftTenantId } from './microsoft-tenant';

const microsoftSsoLogger = new Logger('MicrosoftSSO');

/** Phase test : journalise le profil OIDC / userinfo renvoyé par Entra (claims). */
function shouldLogMicrosoftSsoProfile(): boolean {
  const v = process.env.MICROSOFT_SSO_DEBUG_PAYLOAD?.trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

// Ce module est importé avant NestFactory (main.ts) : sans dotenv, DATABASE_URL
// est vide et pg lève « client password must be a string » (SCRAM).
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL manquant ou vide : définissez-le dans back/.env (Better Auth charge Prisma à l’import de ce fichier).',
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg(databaseUrl),
});

const microsoftClientId = process.env.MICROSOFT_CLIENT_ID?.trim();
const microsoftClientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();
const hasMicrosoftSso = Boolean(microsoftClientId && microsoftClientSecret);

/** Scopes délégués Power BI (embed « user owns data ») — même App Registration que le SSO. */
const MICROSOFT_POWER_BI_SCOPES = [
  'openid',
  'profile',
  'email',
  'offline_access',
  'https://analysis.windows.net/powerbi/api/Report.Read.All',
] as const;

export const auth = betterAuth({
  secret: resolveBetterAuthSecret(process.env),
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  trustedOrigins: [
    process.env.FRONTEND_URL ?? 'http://localhost:5173',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    // Dev : tout port sur loopback (Vite sur 5173, 5174, etc.)
    ...(process.env.NODE_ENV === 'production'
      ? []
      : (['http://localhost:*', 'http://127.0.0.1:*'] as const)),
  ],
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  emailAndPassword: {
    enabled: true,
    // Pas de whitelist : on n'autorise pas l'auto-inscription par mot de passe
    // (sinon n'importe qui se créerait un compte et tomberait MANAGER par
    // défaut). Les comptes credential restent créés via le seed.
    disableSignUp: true,
  },
  account: {
    accountLinking: {
      // GHSA-g38m-r43w-p2q7 : tout provider social configuré est « trusted »,
      // donc microsoft l'est. Better Auth 1.6.9 rattache alors un compte SSO à
      // un utilisateur existant du même email sans vérifier que ce compte local
      // a un email vérifié — de quoi reprendre un compte credential du seed,
      // ADMIN compris. La 1.7.x corrige via requireLocalEmailVerified, qui
      // n'existe pas en 1.6.9 : on coupe donc le rattachement implicite.
      // Les comptes SSO déjà liés ne sont pas concernés, ils sont résolus par
      // (providerId, accountId) avant d'atteindre cette branche.
      disableImplicitLinking: true,
    },
  },
  ...(hasMicrosoftSso
    ? {
        socialProviders: {
          microsoft: {
            clientId: microsoftClientId!,
            clientSecret: microsoftClientSecret!,
            tenantId: resolveMicrosoftTenantId(process.env),
            authority:
              process.env.MICROSOFT_AUTHORITY?.trim() ||
              'https://login.microsoftonline.com',
            prompt: (process.env.MICROSOFT_PROMPT?.trim() ||
              'select_account') as
              | 'select_account'
              | 'login'
              | 'consent'
              | 'none'
              | 'select_account consent',
            scope: [...MICROSOFT_POWER_BI_SCOPES],
            ...(shouldLogMicrosoftSsoProfile()
              ? {
                  mapProfileToUser: (profile: Record<string, unknown>) => {
                    try {
                      microsoftSsoLogger.log(
                        `Payload profil Microsoft (SSO / OIDC) :\n${JSON.stringify(profile, null, 2)}`,
                      );
                    } catch (e) {
                      microsoftSsoLogger.warn(
                        `SSO Microsoft : impossible de sérialiser le profil (${String(e)})`,
                      );
                    }
                    return {};
                  },
                }
              : {}),
          },
        },
      }
    : {}),
});
