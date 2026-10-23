import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ExpoSession, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { slugifySession } from '../lib/data-paths';
import { seedPromptsForSession } from '../app-settings/session-prompt-seed.service';
import type { RequestScope } from '../auth-scope/auth-scope.service';
import { resolveKlipsoBasicTokenFromInput } from '../klipso/gaia-basic-token';
import { encryptKlipsoToken } from '../klipso/klipso-token-cipher';
import { isValidKlipsoInstance } from '../klipso/klipso.config';
import type { ExpoSessionRecord, ResolvedSession } from './session.types';

/** Trims the instance and rejects anything that is not a single DNS label. */
function normalizeKlipsoInstance(
  value: string | null | undefined,
): string | null {
  const instance = value?.trim() || null;
  if (instance && !isValidKlipsoInstance(instance)) {
    throw new BadRequestException(
      `Instance Klipso invalide : « ${instance} » (lettres, chiffres et tirets uniquement).`,
    );
  }
  return instance;
}

export type CreateExpoSessionInput = {
  id?: string | null;
  dataLakeSessionLabel: string;
  codeAnalytique: string;
  salonName: string;
  year: number;
  displayName: string;
  isActive?: boolean | null;
  previousSessionId?: string | null;
  sector?: string | null;
  newsSearchDomains?: string[] | null;
  newsMaxAgeDays?: number | null;
  newsMaxArticles?: number | null;
  newsNameStopwords?: string[] | null;
  newsMinConfidence?: number | null;
  salonWebsiteUrl?: string | null;
  calypsoDossierBaseUrl?: string | null;
  klipsoInstance?: string | null;
  gaiaEventId?: string | null;
  /** Palier de modèle Brief 2 (SMALL/MEDIUM/LARGE, validé par l'enum GraphQL). */
  newsModelTier?: string | null;
};

export type UpdateExpoSessionInput = {
  dataLakeSessionLabel?: string | null;
  codeAnalytique?: string | null;
  salonName?: string | null;
  year?: number | null;
  displayName?: string | null;
  isActive?: boolean | null;
  previousSessionId?: string | null;
  sector?: string | null;
  newsSearchDomains?: string[] | null;
  newsMaxAgeDays?: number | null;
  newsMaxArticles?: number | null;
  newsNameStopwords?: string[] | null;
  newsMinConfidence?: number | null;
  salonWebsiteUrl?: string | null;
  calypsoDossierBaseUrl?: string | null;
  klipsoInstance?: string | null;
  gaiaEventId?: string | null;
  /** Jeton HTTP Basic Gaia (base64 login:password). Écriture seule. */
  klipsoBasicToken?: string | null;
  /** Login Gaia en clair. Écriture seule — encodé avec le mot de passe. */
  klipsoBasicLogin?: string | null;
  /** Mot de passe Gaia en clair. Écriture seule. */
  klipsoBasicPassword?: string | null;
  /** Palier de modèle Brief 2 (SMALL/MEDIUM/LARGE, validé par l'enum GraphQL). */
  newsModelTier?: string | null;
};

@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  /** Préfixe analytique pour requêtes dim_article (ex. ASILMO26 → ASILMO%). */
  static analytiquePrefix(codeAnalytique: string): string {
    const trimmed = codeAnalytique.trim();
    if (!trimmed) return '%';
    const withoutYear = trimmed.replace(/\d+$/, '');
    return `${withoutYear || trimmed}%`;
  }

  toResolved(
    session: ExpoSession & { previousSession?: ExpoSession | null },
  ): ResolvedSession {
    return {
      sessionId: session.id,
      dataLakeSessionLabel: session.dataLakeSessionLabel,
      codeAnalytique: session.codeAnalytique,
      salonName: session.salonName,
      previousDataLakeSessionLabel:
        session.previousSession?.dataLakeSessionLabel ?? null,
      sessionAnalytiquePrefix: SessionService.analytiquePrefix(
        session.codeAnalytique,
      ),
    };
  }

  async list(activeOnly = false): Promise<ExpoSessionRecord[]> {
    return this.prisma.expoSession.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      include: { previousSession: true },
      orderBy: [{ year: 'desc' }, { salonName: 'asc' }],
    });
  }

  /**
   * Salons visibles par un commercial : uniquement ceux où il a au moins un
   * compte affecté (principal ou secondaire). Borne le sélecteur de salon côté
   * SALES, alors que managers/admins voient tous les salons via `list`.
   */
  async listForSalesperson(
    salespersonId: string,
    activeOnly = false,
  ): Promise<ExpoSessionRecord[]> {
    const id = salespersonId.trim();
    if (!id) {
      return [];
    }
    return this.prisma.expoSession.findMany({
      where: {
        ...(activeOnly ? { isActive: true } : {}),
        exhibitors: {
          some: {
            OR: [{ salespersonId: id }, { secondarySalespersonId: id }],
            deleted: false,
          },
        },
      },
      include: { previousSession: true },
      orderBy: [{ year: 'desc' }, { salonName: 'asc' }],
    });
  }

  async listActive(): Promise<ExpoSessionRecord[]> {
    return this.list(true);
  }

  async getById(sessionId: string): Promise<ExpoSessionRecord> {
    const row = await this.prisma.expoSession.findUnique({
      where: { id: sessionId.trim() },
      include: { previousSession: true },
    });
    if (!row) {
      throw new NotFoundException(`Session inconnue : ${sessionId}`);
    }
    return row;
  }

  async resolve(
    sessionId: string,
    opts?: { requireActive?: boolean },
  ): Promise<ResolvedSession> {
    const row = await this.getById(sessionId);
    if (opts?.requireActive && !row.isActive) {
      throw new BadRequestException(`Session inactive : ${sessionId}`);
    }
    return this.toResolved(row);
  }

  /**
   * Résout une session ET vérifie que le scope courant a le droit d'y accéder.
   * À utiliser dans tout resolver scopé session à la place de `resolve`.
   *
   * MANAGER / ADMIN : accès global (modèle « admins globaux » documenté). SALES :
   * accès uniquement aux salons où le commercial a au moins un compte affecté
   * (principal ou secondaire) — même prédicat que `listForSalesperson`. Ce contrôle
   * doit vivre côté serveur : borner le sélecteur de salon front ne suffit pas, car
   * l'API GraphQL accepte n'importe quel `sessionId` fourni par le client.
   */
  async resolveForScope(
    scope: RequestScope,
    sessionId: string,
    opts?: { requireActive?: boolean },
  ): Promise<ResolvedSession> {
    const resolved = await this.resolve(sessionId, opts);
    await this.assertScopeCanAccess(scope, resolved.sessionId);
    return resolved;
  }

  /**
   * Refuse l'accès (403) si le scope n'est pas autorisé sur ce salon. Sans effet
   * pour MANAGER / ADMIN. Pour un SALES : exige au moins un compte affecté dans la
   * session. `sessionId` doit être l'identifiant canonique (`ExpoSession.id`).
   */
  async assertScopeCanAccess(
    scope: RequestScope,
    sessionId: string,
  ): Promise<void> {
    if (scope.role !== 'SALES') {
      return;
    }
    if (!scope.salespersonId) {
      throw new ForbiddenException(
        "Aucun commercial n'est associé à votre compte",
      );
    }
    const assignedCount = await this.prisma.exhibitor.count({
      where: {
        sessionId,
        deleted: false,
        OR: [
          { salespersonId: scope.salespersonId },
          { secondarySalespersonId: scope.salespersonId },
        ],
      },
    });
    if (assignedCount === 0) {
      throw new ForbiddenException("Vous n'êtes pas assigné à ce salon");
    }
  }

  /** Session par défaut : env COMEXPOSIUM_CURRENT_SESSION (label) ou première session active. */
  async getDefault(): Promise<ResolvedSession> {
    const label = process.env.COMEXPOSIUM_CURRENT_SESSION?.trim();
    if (label) {
      const byLabel = await this.prisma.expoSession.findUnique({
        where: { dataLakeSessionLabel: label },
        include: { previousSession: true },
      });
      if (byLabel) {
        return this.toResolved(byLabel);
      }
      const slug = slugifySession(label);
      const bySlug = await this.prisma.expoSession.findUnique({
        where: { id: slug },
        include: { previousSession: true },
      });
      if (bySlug) {
        return this.toResolved(bySlug);
      }
    }
    const first = await this.prisma.expoSession.findFirst({
      where: { isActive: true },
      include: { previousSession: true },
      orderBy: { year: 'desc' },
    });
    if (!first) {
      throw new NotFoundException(
        'Aucune session active en base (table expo_session).',
      );
    }
    return this.toResolved(first);
  }

  async create(input: CreateExpoSessionInput): Promise<ExpoSessionRecord> {
    const id =
      input.id?.trim() || slugifySession(input.dataLakeSessionLabel.trim());
    if (!id) {
      throw new BadRequestException('Identifiant de session invalide.');
    }
    if (input.previousSessionId) {
      await this.getById(input.previousSessionId);
    }
    const row = await this.prisma.expoSession.create({
      data: {
        id,
        dataLakeSessionLabel: input.dataLakeSessionLabel.trim(),
        codeAnalytique: input.codeAnalytique.trim(),
        salonName: input.salonName.trim(),
        year: input.year,
        displayName: input.displayName.trim(),
        isActive: input.isActive ?? true,
        previousSessionId: input.previousSessionId?.trim() || null,
        sector: input.sector?.trim() || null,
        // Scalar lists / scalars optionnels : `undefined` laisse jouer le défaut DB
        // (presse pro vide, mots-clés vides, 365 j, 3 articles).
        newsSearchDomains: input.newsSearchDomains ?? undefined,
        newsMaxAgeDays: input.newsMaxAgeDays ?? undefined,
        newsMaxArticles: input.newsMaxArticles ?? undefined,
        newsNameStopwords: input.newsNameStopwords ?? undefined,
        newsMinConfidence: input.newsMinConfidence ?? undefined,
        salonWebsiteUrl: input.salonWebsiteUrl?.trim() || null,
        calypsoDossierBaseUrl: input.calypsoDossierBaseUrl?.trim() || null,
        klipsoInstance: normalizeKlipsoInstance(input.klipsoInstance),
        gaiaEventId: input.gaiaEventId?.trim() || null,
        newsModelTier: input.newsModelTier?.trim() || null,
      },
      include: { previousSession: true },
    });
    await seedPromptsForSession(this.prisma, row.id);
    return row;
  }

  /**
   * @param actorEmail e-mail de l'utilisateur à l'origine du changement, tracé quand la
   *   mise à jour révoque l'autorisation de synchro Salesforce (désactivation du salon).
   */
  async update(
    sessionId: string,
    input: UpdateExpoSessionInput,
    actorEmail?: string | null,
  ): Promise<ExpoSessionRecord> {
    const existing = await this.getById(sessionId);
    if (input.previousSessionId) {
      await this.getById(input.previousSessionId);
    }
    const data: Prisma.ExpoSessionUpdateInput = {};
    if (input.dataLakeSessionLabel != null) {
      data.dataLakeSessionLabel = input.dataLakeSessionLabel.trim();
    }
    if (input.codeAnalytique != null) {
      data.codeAnalytique = input.codeAnalytique.trim();
    }
    if (input.salonName != null) {
      data.salonName = input.salonName.trim();
    }
    if (input.year != null) {
      data.year = input.year;
    }
    if (input.displayName != null) {
      data.displayName = input.displayName.trim();
    }
    if (input.isActive != null) {
      data.isActive = input.isActive;
      // Retirer un salon révoque son autorisation de pousser vers Salesforce. Sans ça, un
      // salon réactivé plus tard repartirait avec l'autorisation d'un choix pris dans un
      // autre contexte : réactiver redevient un geste anodin, et rallumer la synchro exige
      // un clic délibéré. Ne supprime aucune tâche existante — c'est une action à part.
      if (!input.isActive) {
        data.sfTaskSyncEnabled = false;
        data.sfTaskSyncEnabledAt = new Date();
        data.sfTaskSyncEnabledBy = actorEmail?.trim() || null;
      }
    }
    if (input.previousSessionId !== undefined) {
      data.previousSession =
        input.previousSessionId == null || input.previousSessionId === ''
          ? { disconnect: true }
          : { connect: { id: input.previousSessionId.trim() } };
    }
    if (input.newsSearchDomains != null) {
      data.newsSearchDomains = input.newsSearchDomains;
    }
    if (input.newsMaxAgeDays != null) {
      data.newsMaxAgeDays = input.newsMaxAgeDays;
    }
    if (input.newsMaxArticles != null) {
      data.newsMaxArticles = input.newsMaxArticles;
    }
    if (input.newsNameStopwords != null) {
      data.newsNameStopwords = input.newsNameStopwords;
    }
    if (input.newsMinConfidence != null) {
      data.newsMinConfidence = input.newsMinConfidence;
    }
    if (input.sector !== undefined) {
      data.sector = input.sector?.trim() || null;
    }
    if (input.salonWebsiteUrl !== undefined) {
      data.salonWebsiteUrl = input.salonWebsiteUrl?.trim() || null;
    }
    if (input.calypsoDossierBaseUrl !== undefined) {
      data.calypsoDossierBaseUrl = input.calypsoDossierBaseUrl?.trim() || null;
    }
    const instanceChanged =
      input.klipsoInstance !== undefined &&
      normalizeKlipsoInstance(input.klipsoInstance) !==
        (existing.klipsoInstance?.trim() || null);
    if (input.klipsoInstance !== undefined) {
      data.klipsoInstance = normalizeKlipsoInstance(input.klipsoInstance);
    }
    if (input.gaiaEventId !== undefined) {
      data.gaiaEventId = input.gaiaEventId?.trim() || null;
    }
    const resolvedToken = resolveKlipsoBasicTokenFromInput(input);
    if (resolvedToken !== undefined) {
      // Chiffré au repos : cette colonne est la seule source d'identifiants Gaia et
      // part en clair dans chaque dump de production sans ça (cf. klipso-token-cipher).
      data.klipsoBasicToken =
        resolvedToken === null
          ? null
          : encryptKlipsoToken(resolvedToken, sessionId);
    } else if (instanceChanged) {
      // Gaia credentials are issued per instance: the stored token belongs to the old
      // one. Keeping it would send it to whichever instance was just typed in.
      data.klipsoBasicToken = null;
    }
    if (input.newsModelTier !== undefined) {
      data.newsModelTier = input.newsModelTier?.trim() || null;
    }
    return this.prisma.expoSession.update({
      where: { id: sessionId },
      data,
      include: { previousSession: true },
    });
  }

  /**
   * Active / retire un salon. Retirer révoque au passage l'autorisation de synchro
   * Salesforce (cf. `update`), sans toucher aux tâches déjà créées.
   */
  async setActive(
    sessionId: string,
    isActive: boolean,
    actorEmail?: string | null,
  ): Promise<ExpoSessionRecord> {
    return this.update(sessionId, { isActive }, actorEmail);
  }

  /**
   * Bascule l'autorisation de pousser des tâches Salesforce pour ce salon.
   *
   * PURE PERMISSION : ne crée et ne supprime aucune tâche. Activer ouvre la synchro du
   * prochain recalcul (cron 5h UTC ou « Recalculer ») ; désactiver la referme et laisse
   * les tâches déjà créées en place.
   */
  async setSfTaskSyncEnabled(
    sessionId: string,
    enabled: boolean,
    actorEmail?: string | null,
  ): Promise<ExpoSessionRecord> {
    await this.getById(sessionId);
    return this.prisma.expoSession.update({
      where: { id: sessionId },
      data: {
        sfTaskSyncEnabled: enabled,
        sfTaskSyncEnabledAt: new Date(),
        sfTaskSyncEnabledBy: actorEmail?.trim() || null,
      },
      include: { previousSession: true },
    });
  }

  async delete(sessionId: string): Promise<boolean> {
    await this.getById(sessionId);
    await this.prisma.expoSession.delete({ where: { id: sessionId } });
    return true;
  }
}
