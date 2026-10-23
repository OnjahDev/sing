import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../session/session.service';
import { COMEXPOSIUM_EMAIL_SUFFIX } from '../lib/salesperson-upsert';

export type SessionSalespersonGql = {
  id: string;
  email: string;
  name: string;
  assignedExhibitorCount: number;
};

/**
 * Commerciaux d'une session : tout commercial affecté (principal OU secondaire) à au moins
 * un exposant non supprimé de la session. Ne garder que les secondaires était un héritage
 * SILMO (référent Comexposium derrière une régie) : sur les autres salons, les commerciaux
 * sont presque tous principaux et la liste restait vide (issue #31, SOLUTRANS 2027).
 */
@Injectable()
export class SessionSalespeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  /**
   * `comexposiumOnly` écarte les régies (Promosalons, Salonifrancesi, IEC…) : seuls les
   * commerciaux Comexposium portent un objectif VAS (issue #33).
   */
  async listSessionSalespeople(
    sessionId: string,
    options: { comexposiumOnly?: boolean } = {},
  ): Promise<SessionSalespersonGql[]> {
    const sessionKey = sessionId.trim();
    await this.sessions.getById(sessionKey);

    const sessionExhibitors = { sessionId: sessionKey, deleted: false };
    const rows = await this.prisma.salesperson.findMany({
      where: {
        ...(options.comexposiumOnly
          ? { email: { endsWith: COMEXPOSIUM_EMAIL_SUFFIX } }
          : {}),
        OR: [
          { exhibitors: { some: sessionExhibitors } },
          { secondaryExhibitors: { some: sessionExhibitors } },
        ],
      },
      include: {
        _count: {
          select: {
            exhibitors: { where: sessionExhibitors },
            secondaryExhibitors: { where: sessionExhibitors },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      assignedExhibitorCount:
        row._count.exhibitors + row._count.secondaryExhibitors,
    }));
  }
}
