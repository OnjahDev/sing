import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SessionSalespeopleService } from './session-salespeople.service';
import { SessionService } from '../session/session.service';
import type { SalespersonGql } from './salesperson-catalog.service';

const CURRENCY_EUR = 'EUR';

export type SalespersonCommercialObjectivePayload = {
  salesperson: SalespersonGql;
  sessionId: string;
  session: string;
  revenueTargetHt: string;
  revenueAchievedHt: string;
  currency: string;
  updatedAt: Date;
};

type SalespersonRow = {
  id: string;
  email: string;
  name: string;
  _count: { exhibitors: number; secondaryExhibitors: number };
};

function formatDecimalHt(value: unknown): string {
  if (value === null || value === undefined) {
    return '0';
  }
  // A `typeof 'object'` value is a Prisma Decimal whose `toString()` yields the
  // numeric string; primitives go straight through `Number`.
  let n: number;
  if (typeof value === 'object') {
    const decimal = value as Prisma.Decimal;
    n = Number(decimal.toString());
  } else {
    n = Number(value);
  }
  if (!Number.isFinite(n)) {
    return '0';
  }
  return n.toFixed(2);
}

function parseTargetHt(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new BadRequestException('Objectif HT requis');
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) {
    throw new BadRequestException(
      'Objectif HT invalide : doit être un nombre positif ou zéro',
    );
  }
  return n.toFixed(4);
}

function mapSalespersonRow(row: SalespersonRow): SalespersonGql {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    assignedExhibitorCount:
      row._count.exhibitors + row._count.secondaryExhibitors,
  };
}

@Injectable()
export class SalespersonCommercialObjectiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionSalespeople: SessionSalespeopleService,
    private readonly sessions: SessionService,
  ) {}

  private async assertObjectiveEligible(
    sessionId: string,
    salesperson: { id: string },
  ): Promise<void> {
    const secondaries = await this.sessionSalespeople.listSessionSalespeople(
      sessionId,
      {
        comexposiumOnly: true,
      },
    );
    if (secondaries.some((row) => row.id === salesperson.id)) {
      return;
    }

    throw new BadRequestException(
      'Objectif commercial non configurable pour ce commercial',
    );
  }

  private async achievedBySalesperson(
    sessionId: string,
    salespersonIds: string[],
  ): Promise<Map<string, string>> {
    if (salespersonIds.length === 0) {
      return new Map();
    }

    const rows = await this.prisma.$queryRaw<
      { salesperson_id: string; achieved: unknown }[]
    >`
      SELECT owner.salesperson_id AS salesperson_id,
        COALESCE(SUM(p."caVas"), 0) AS achieved
      FROM (
        SELECT s.id AS salesperson_id, ex."companyName" AS company_name
        FROM expo_salesperson s
        INNER JOIN expo_exhibitor ex
          ON (ex."salespersonId" = s.id OR ex."secondarySalespersonId" = s.id)
          AND ex."session_id" = ${sessionId}
          AND ex.deleted = false
        WHERE s.id IN (${Prisma.join(
          salespersonIds.map((id) => Prisma.sql`${id}`),
        )})
      ) owner
      LEFT JOIN expo_exhibitor_prio p
        ON p."session_id" = ${sessionId}
        AND TRIM(p."companyName") = TRIM(owner.company_name)
      GROUP BY owner.salesperson_id
    `;

    return new Map(
      rows.map(
        (row) => [row.salesperson_id, formatDecimalHt(row.achieved)] as const,
      ),
    );
  }

  async listForSession(
    sessionId: string,
  ): Promise<SalespersonCommercialObjectivePayload[]> {
    const sessionKey = sessionId.trim();
    if (sessionKey.length === 0) {
      throw new BadRequestException('Session requise');
    }

    const resolved = await this.sessions.resolve(sessionKey);
    const sessionLabel = resolved.dataLakeSessionLabel;

    const salespeople = await this.sessionSalespeople.listSessionSalespeople(
      sessionKey,
      {
        comexposiumOnly: true,
      },
    );
    if (salespeople.length === 0) {
      return [];
    }

    const storedRows =
      await this.prisma.salespersonCommercialObjective.findMany({
        where: {
          sessionId: sessionKey,
          salespersonId: { in: salespeople.map((row) => row.id) },
        },
      });
    const storedBySalespersonId = new Map(
      storedRows.map((row) => [row.salespersonId, row] as const),
    );

    const achievedById = await this.achievedBySalesperson(
      sessionKey,
      salespeople.map((row) => row.id),
    );

    return salespeople.map((salesperson) => {
      const stored = storedBySalespersonId.get(salesperson.id);
      return {
        salesperson,
        sessionId: sessionKey,
        session: sessionLabel,
        // Pas d'objectif par défaut : il se saisit en admin, salon par salon.
        revenueTargetHt: formatDecimalHt(stored?.revenueTargetHt ?? 0),
        revenueAchievedHt:
          achievedById.get(salesperson.id) ?? formatDecimalHt(0),
        currency: CURRENCY_EUR,
        updatedAt: stored?.updatedAt ?? new Date(0),
      };
    });
  }

  async upsert(params: {
    sessionId: string;
    salespersonId: string;
    revenueTargetHt: string;
  }): Promise<SalespersonCommercialObjectivePayload> {
    const sessionId = params.sessionId.trim();
    if (sessionId.length === 0) {
      throw new BadRequestException('Session requise');
    }

    const resolved = await this.sessions.resolve(sessionId);
    const sessionLabel = resolved.dataLakeSessionLabel;

    const salespersonId = params.salespersonId.trim();
    const salesperson = await this.prisma.salesperson.findUnique({
      where: { id: salespersonId },
      include: {
        _count: {
          select: {
            exhibitors: { where: { deleted: false } },
            secondaryExhibitors: { where: { deleted: false } },
          },
        },
      },
    });
    if (!salesperson) {
      throw new NotFoundException('Commercial introuvable');
    }

    await this.assertObjectiveEligible(sessionId, salesperson);

    const target = parseTargetHt(params.revenueTargetHt);
    const row = await this.prisma.salespersonCommercialObjective.upsert({
      where: { sessionId_salespersonId: { sessionId, salespersonId } },
      create: { sessionId, salespersonId, revenueTargetHt: target },
      update: { revenueTargetHt: target },
    });

    const achievedById = await this.achievedBySalesperson(sessionId, [
      salespersonId,
    ]);

    return {
      salesperson: mapSalespersonRow(salesperson),
      sessionId,
      session: sessionLabel,
      revenueTargetHt: formatDecimalHt(row.revenueTargetHt),
      revenueAchievedHt: achievedById.get(salespersonId) ?? formatDecimalHt(0),
      currency: CURRENCY_EUR,
      updatedAt: row.updatedAt,
    };
  }
}
