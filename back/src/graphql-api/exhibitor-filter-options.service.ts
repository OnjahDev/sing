import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { salespersonPortfolioScopeSql } from '../lib/exhibitor-sales-portfolio';
import { exhibitorCountryCodeSql } from './exhibitor-prio-sql-list';

export type ExhibitorFilterOptionsGql = {
  countries: string[];
};

@Injectable()
export class ExhibitorFilterOptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listCountries(
    sessionId: string,
    salespersonId: string | null,
  ): Promise<ExhibitorFilterOptionsGql> {
    const sessionKey = sessionId.trim();
    const scopeSql = salespersonId
      ? salespersonPortfolioScopeSql(salespersonId)
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<{ code: string }[]>`
      SELECT DISTINCT ${exhibitorCountryCodeSql()} AS code
      FROM expo_exhibitor e
      WHERE e."session_id" = ${sessionKey}
        AND e.deleted = false
        ${scopeSql}
        AND ${exhibitorCountryCodeSql()} <> ''
      ORDER BY code ASC
    `;

    return {
      countries: rows.map((r) => r.code),
    };
  }
}
