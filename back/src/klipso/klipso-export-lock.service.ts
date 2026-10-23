import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Durée d'attente d'un verrou déjà pris avant d'abandonner. Un export réel enchaîne
 * deux appels Gaia : en patientant, la quasi-totalité des collisions redevient
 * invisible pour le commercial, sans jamais laisser une requête s'éterniser.
 */
const DEFAULT_WAIT_MS = 15_000;

/** Intervalle entre deux tentatives de prise. */
const RETRY_INTERVAL_MS = 250;

/**
 * Péremption du verrou. Elle ne borne pas un export lent, elle rattrape un processus
 * mort en plein vol : sans elle, un `docker restart` au mauvais moment bloquerait
 * définitivement tout export du salon. Deux minutes laissent largement le temps à un
 * export normal, qui se compte en secondes.
 */
const DEFAULT_TTL_SECONDS = 120;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Verrou d'exclusion mutuelle des exports Klipso, à la maille du salon.
 *
 * Il ferme deux fenêtres que le code ne pouvait pas fermer seul, toutes deux du type
 * « je lis, je décide, j'écris » :
 *
 * 1. le dédoublonnage par `contentHash` — deux clics simultanés sur « Exporter » lisent
 *    tous les deux « aucun devis pour ce panier » et créent deux devis chez Klipso ;
 * 2. le garde-fou des quantités — deux commerciaux qui poussent le même produit rare
 *    en même temps lisent tous les deux un stock encore libre et le vendent deux fois.
 *
 * La maille est le salon, et non la lignée commercial × exposant, parce que le décompte
 * des devis déjà engagés (`fetchPendingExportedQuantities`) balaie tout le salon : un
 * verrou plus fin sérialiserait les doublons sans rien garantir sur le stock. Le coût
 * est nul en pratique, un salon poussant quelques devis par jour.
 *
 * Il vit en base et non en mémoire : un verrou de processus serait juste aujourd'hui
 * (un seul conteneur back) mais deviendrait silencieusement faux le jour où l'on passe
 * à deux, sans que rien ne le signale.
 */
@Injectable()
export class KlipsoExportLockService {
  private readonly logger = new Logger(KlipsoExportLockService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Exécute `fn` en étant seul à exporter sur ce salon, et relâche le verrou quoi qu'il
   * arrive. Lève une `ConflictException` si le verrou n'a pas pu être pris à temps.
   *
   * `holder` décrit ce qui est exporté : il n'a aucun rôle fonctionnel, il sert à savoir
   * ce qui tournait quand on tombe sur un verrou figé.
   */
  async runExclusively<T>(
    params: {
      sessionId: string;
      holder: string;
      waitMs?: number;
      ttlSeconds?: number;
    },
    fn: () => Promise<T>,
  ): Promise<T> {
    const sessionId = params.sessionId.trim();
    const owner = randomUUID();
    const acquired = await this.acquire({
      sessionId,
      owner,
      holder: params.holder,
      waitMs: params.waitMs ?? DEFAULT_WAIT_MS,
      ttlSeconds: params.ttlSeconds ?? DEFAULT_TTL_SECONDS,
    });

    if (!acquired) {
      throw new ConflictException(
        "Un autre export Klipso est déjà en cours sur ce salon. Réessayez dans quelques instants ; si le message persiste, c'est qu'un export précédent ne s'est pas terminé.",
      );
    }

    try {
      return await fn();
    } finally {
      await this.release(sessionId, owner);
    }
  }

  /**
   * Pose la ligne de verrou, en réessayant jusqu'à `waitMs`.
   *
   * L'atomicité tient entièrement au `ON CONFLICT ... DO UPDATE ... WHERE` : Postgres
   * verrouille la ligne en conflit, et le concurrent ne réévalue la condition de
   * péremption qu'après le commit du premier. Une seule prise peut donc réussir, y
   * compris sur la reprise d'un verrou périmé.
   */
  private async acquire(params: {
    sessionId: string;
    owner: string;
    holder: string;
    waitMs: number;
    ttlSeconds: number;
  }): Promise<boolean> {
    const deadline = Date.now() + params.waitMs;
    for (;;) {
      const affected = await this.prisma.$executeRaw`
        INSERT INTO expo_klipso_export_lock (session_id, owner, holder, acquired_at, expires_at)
        VALUES (
          ${params.sessionId},
          ${params.owner},
          ${params.holder},
          now(),
          now() + make_interval(secs => ${params.ttlSeconds}::int)
        )
        ON CONFLICT (session_id) DO UPDATE
           SET owner = EXCLUDED.owner,
               holder = EXCLUDED.holder,
               acquired_at = EXCLUDED.acquired_at,
               expires_at = EXCLUDED.expires_at
         WHERE expo_klipso_export_lock.expires_at < now()`;

      if (affected === 1) {
        return true;
      }
      if (Date.now() >= deadline) {
        return false;
      }
      await sleep(RETRY_INTERVAL_MS);
    }
  }

  /**
   * Relâche le verrou. La clause sur `owner` évite qu'une requête revenue après sa
   * péremption ne libère le verrou repris entre-temps par quelqu'un d'autre.
   *
   * Un échec de libération ne doit pas masquer le résultat de l'export : il est
   * journalisé, et la péremption rattrapera le verrou orphelin.
   */
  private async release(sessionId: string, owner: string): Promise<void> {
    try {
      await this.prisma.$executeRaw`
        DELETE FROM expo_klipso_export_lock
         WHERE session_id = ${sessionId}
           AND owner = ${owner}`;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Libération du verrou d'export Klipso impossible pour le salon ${sessionId} : ${detail}. Il expirera de lui-même.`,
      );
    }
  }
}
