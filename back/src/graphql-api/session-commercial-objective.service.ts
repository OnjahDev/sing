import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, SessionCommercialObjective } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_REVENUE_TARGET_HT = '250000';
const CURRENCY_EUR = 'EUR';

export type SessionCommercialObjectivePayload = {
  sessionId: string;
  session: string;
  revenueTargetHt: string;
  currency: string;
  updatedAt: Date;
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
  if (!Number.isFinite(n) || n <= 0) {
    throw new BadRequestException(
      'Objectif HT invalide : doit être un nombre positif',
    );
  }
  return n.toFixed(4);
}

function mapToPayload(
  row: SessionCommercialObjective | null,
  sessionId: string,
  sessionLabel: string,
): SessionCommercialObjectivePayload {
  if (!row) {
    return {
      sessionId,
      session: sessionLabel,
      revenueTargetHt: formatDecimalHt(DEFAULT_REVENUE_TARGET_HT),
      currency: CURRENCY_EUR,
      updatedAt: new Date(0),
    };
  }
  return {
    sessionId: row.sessionId,
    session: sessionLabel,
    revenueTargetHt: formatDecimalHt(row.revenueTargetHt),
    currency: CURRENCY_EUR,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class SessionCommercialObjectiveService {
  constructor(private readonly prisma: PrismaService) {}

  private async sessionLabel(sessionId: string): Promise<string> {
    const row = await this.prisma.expoSession.findUnique({
      where: { id: sessionId },
      select: { dataLakeSessionLabel: true },
    });
    if (!row) {
      throw new NotFoundException(`Session inconnue : ${sessionId}`);
    }
    return row.dataLakeSessionLabel;
  }

  async findBySessionId(
    sessionId: string,
  ): Promise<SessionCommercialObjectivePayload> {
    const trimmed = sessionId.trim();
    const [row, label] = await Promise.all([
      this.prisma.sessionCommercialObjective.findUnique({
        where: { sessionId: trimmed },
      }),
      this.sessionLabel(trimmed),
    ]);
    return mapToPayload(row, trimmed, label);
  }

  async upsert(params: {
    sessionId: string;
    revenueTargetHt: string;
  }): Promise<SessionCommercialObjectivePayload> {
    const sessionId = params.sessionId.trim();
    if (sessionId.length === 0) {
      throw new BadRequestException('Session requise');
    }
    const target = parseTargetHt(params.revenueTargetHt);
    const [row, label] = await Promise.all([
      this.prisma.sessionCommercialObjective.upsert({
        where: { sessionId },
        create: { sessionId, revenueTargetHt: target },
        update: { revenueTargetHt: target },
      }),
      this.sessionLabel(sessionId),
    ]);
    return mapToPayload(row, sessionId, label);
  }
}
