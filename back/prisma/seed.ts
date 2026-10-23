import 'dotenv/config';
import { PrismaClient, type AppRole } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from 'better-auth/crypto';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { seedPromptsForSession } from '../src/app-settings/session-prompt-seed.service';

type SeedUser = {
  email: string;
  /** Optionnel : absent pour les comptes SSO-only (pas de compte credential). */
  password?: string;
  name: string;
  role: AppRole;
};
type SeedFile = { users: SeedUser[] };

const SEED_PATH = resolve(__dirname, '../../data/seed.json');

const SETTING_KEYS = {
  llmMode: 'llmMode',
} as const;

type DefaultExpoSession = {
  id: string;
  dataLakeSessionLabel: string;
  codeAnalytique: string;
  salonName: string;
  year: number;
  displayName: string;
  isActive: boolean;
  previousSessionId: string | null;
};

// Aucune session salon n'est hardcodée : les sessions (ex. SILMO Paris 2026)
// sont créées via `npm run data:create-session`, qui provisionne aussi
// taxonomy + groupes. Le seed ne pose donc plus de session pilote.
const DEFAULT_EXPO_SESSIONS: DefaultExpoSession[] = [];

const DEFAULT_COMMERCIAL_OBJECTIVES: Array<{
  sessionId: string;
  revenueTargetHt: string;
}> = [];

async function seedExpoSessions(prisma: PrismaClient): Promise<void> {
  for (const s of DEFAULT_EXPO_SESSIONS) {
    await prisma.expoSession.upsert({
      where: { id: s.id },
      create: {
        id: s.id,
        dataLakeSessionLabel: s.dataLakeSessionLabel,
        codeAnalytique: s.codeAnalytique,
        salonName: s.salonName,
        year: s.year,
        displayName: s.displayName,
        isActive: s.isActive,
        previousSessionId: s.previousSessionId,
      },
      update: {
        dataLakeSessionLabel: s.dataLakeSessionLabel,
        codeAnalytique: s.codeAnalytique,
        salonName: s.salonName,
        year: s.year,
        displayName: s.displayName,
        isActive: s.isActive,
        previousSessionId: s.previousSessionId,
      },
    });
  }
  console.log(
    `seeded expo sessions (idempotent) for ${DEFAULT_EXPO_SESSIONS.length} session(s)`,
  );
}

async function seedSessionCommercialObjectives(
  prisma: PrismaClient,
): Promise<void> {
  for (const obj of DEFAULT_COMMERCIAL_OBJECTIVES) {
    await prisma.sessionCommercialObjective.upsert({
      where: { sessionId: obj.sessionId },
      create: {
        sessionId: obj.sessionId,
        revenueTargetHt: obj.revenueTargetHt,
      },
      update: {},
    });
  }
  console.log(
    `seeded commercial objectives (idempotent) for ${DEFAULT_COMMERCIAL_OBJECTIVES.length} session(s)`,
  );
}

async function seedPromptsAndSettings(prisma: PrismaClient): Promise<void> {
  const settingDelegate = (
    prisma as unknown as {
      setting: {
        findUnique: (args: {
          where: { key: string };
        }) => Promise<{ key: string; value: string } | null>;
        create: (args: {
          data: { key: string; value: string };
        }) => Promise<{ key: string; value: string }>;
        deleteMany: (args: {
          where: { key: string };
        }) => Promise<{ count: number }>;
      };
    }
  ).setting;

  const seedSetting = async (key: string, value: string): Promise<void> => {
    const existing = await settingDelegate.findUnique({ where: { key } });
    if (existing) {
      return;
    }
    await settingDelegate.create({ data: { key, value } });
  };

  await seedSetting(SETTING_KEYS.llmMode, 'LIVE');

  const sessions = await prisma.expoSession.findMany({ select: { id: true } });
  for (const session of sessions) {
    await seedPromptsForSession(prisma, session.id);
  }

  await settingDelegate.deleteMany({ where: { key: 'activeUserPromptId' } });
  await settingDelegate.deleteMany({
    where: { key: 'activeUserContextPromptId' },
  });

  console.log(
    `seeded prompts per session (${sessions.length} session(s)) and global llmMode (idempotent)`,
  );
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function main() {
  const seed = JSON.parse(readFileSync(SEED_PATH, 'utf-8')) as SeedFile;
  const prisma = new PrismaClient({
    adapter: new PrismaPg(process.env.DATABASE_URL ?? ''),
  });
  try {
    await seedExpoSessions(prisma);
    await seedPromptsAndSettings(prisma);
    await seedSessionCommercialObjectives(prisma);
    // Pas de seed taxonomie depuis les artefacts disque : aucune session pilote
    // n'est posée par le seed (DEFAULT_EXPO_SESSIONS vide), donc upserter des
    // taxonomy_term référencerait des sessions absentes (violation FK). La taxonomie
    // est provisionnée par session à sa création (data:create-session) puis
    // rafraîchie à chaque import reco.

    for (const u of seed.users) {
      const emailNorm = normalizeEmail(u.email);
      const linkedSalesperson = await prisma.salesperson.findUnique({
        where: { email: emailNorm },
      });

      // Comptes SSO-only (sans password) : on ne crée pas de compte credential,
      // on pose uniquement le grant de rôle. userId est backfillé par
      // AuthScopeService à la première connexion SSO.
      let userId: string | null = null;
      if (u.password) {
        await prisma.user.deleteMany({ where: { email: u.email } });
        userId = randomUUID();
        const passwordHash = await hashPassword(u.password);
        await prisma.user.create({
          data: {
            id: userId,
            email: u.email,
            name: u.name,
            emailVerified: true,
            accounts: {
              create: {
                id: randomUUID(),
                accountId: userId,
                providerId: 'credential',
                password: passwordHash,
              },
            },
          },
        });
      }

      await prisma.emailRoleGrant.upsert({
        where: { email: emailNorm },
        create: {
          email: emailNorm,
          role: u.role,
          userId,
          salespersonId: linkedSalesperson?.id ?? null,
        },
        update: {
          role: u.role,
          // SSO-only : ne pas écraser le userId déjà backfillé.
          ...(userId ? { userId } : {}),
          salespersonId: linkedSalesperson?.id ?? null,
        },
      });

      if (userId && linkedSalesperson && linkedSalesperson.userId !== userId) {
        await prisma.salesperson.update({
          where: { id: linkedSalesperson.id },
          data: { userId },
        });
      }

      console.log(
        `seeded ${u.email} (${userId ? `id=${userId}` : 'SSO-only'}, role=${u.role}` +
          (linkedSalesperson
            ? `, salespersonId=${linkedSalesperson.id})`
            : ')'),
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
