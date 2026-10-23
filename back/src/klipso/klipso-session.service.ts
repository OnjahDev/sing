import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { parseKlipsoConfig } from './klipso.config';
import { resolveDevFact } from './klipso-devise';
import { decryptKlipsoToken } from './klipso-token-cipher';
import type { GaiaInstanceContext } from './klipso.types';

@Injectable()
export class KlipsoSessionService {
  private readonly config = parseKlipsoConfig();

  constructor(private readonly prisma: PrismaService) {}

  async resolveContext(sessionId: string): Promise<GaiaInstanceContext> {
    const session = await this.prisma.expoSession.findUnique({
      where: { id: sessionId.trim() },
      select: {
        klipsoInstance: true,
        gaiaEventId: true,
        klipsoBasicToken: true,
        klipsoDevise: true,
      },
    });
    if (!session) {
      throw new BadRequestException('Session introuvable');
    }
    const instance = session.klipsoInstance?.trim();
    const eventId = session.gaiaEventId?.trim();
    if (!instance || !eventId) {
      throw new BadRequestException(
        'Session non configurée pour Klipso (klipsoInstance / gaiaEventId manquants).',
      );
    }
    return {
      instance,
      eventId,
      baseDomain: this.config.baseDomain,
      basicToken: this.readBasicToken(
        session.klipsoBasicToken,
        sessionId.trim(),
      ),
      devFact: resolveDevFact(session.klipsoDevise),
    };
  }

  /**
   * Jeton déchiffré, ou `null` si le salon n'en porte pas (l'export bascule alors en
   * trace dry-run, comportement inchangé).
   *
   * Un jeton illisible, lui, n'est pas assimilé à une absence : il lèverait sinon un
   * dry-run silencieux là où le commercial croit pousser un vrai devis. L'erreur du
   * module de chiffrement dit déjà quoi faire, on ne fait que la porter jusqu'à l'UI.
   */
  private readBasicToken(
    stored: string | null,
    sessionId: string,
  ): string | null {
    const trimmed = stored?.trim();
    if (!trimmed) {
      return null;
    }
    try {
      return decryptKlipsoToken(trimmed, sessionId);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : String(error),
      );
    }
  }
}
