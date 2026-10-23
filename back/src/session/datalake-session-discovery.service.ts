import { Injectable } from '@nestjs/common';
import sql from 'mssql';
import { PrismaService } from '../prisma/prisma.service';
import { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import {
  DISTINCT_DATALAKE_SESSIONS_SQL,
  SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL,
  type DistinctDatalakeSessionRow,
  type SessionCodeAnalytiqueRow,
} from '../datalake-sql/available-datalake-sessions.query';
import {
  extractSessionYear,
  isSessionYearCurrentOrFuture,
  parseSalonNameFromSessionLabel,
} from '../lib/session-label.util';

export type DatalakeSessionOptionGql = {
  dataLakeSessionLabel: string;
  displayName: string;
  salonName: string;
  year: number;
  suggestedCodeAnalytique: string | null;
  isManaged: boolean;
  managedSessionId: string | null;
};

@Injectable()
export class DatalakeSessionDiscoveryService {
  constructor(
    private readonly datalake: DatalakeSqlService,
    private readonly prisma: PrismaService,
  ) {}

  async listAvailableSessions(): Promise<DatalakeSessionOptionGql[]> {
    const rows = await this.datalake.runQuery<DistinctDatalakeSessionRow>(
      DISTINCT_DATALAKE_SESSIONS_SQL,
    );

    const managed = await this.prisma.expoSession.findMany({
      select: {
        id: true,
        dataLakeSessionLabel: true,
        isActive: true,
      },
    });
    const managedByLabel = new Map(
      managed.map((s) => [s.dataLakeSessionLabel, s]),
    );

    const currentOrFuture = rows
      .map((row) => row.session_label?.trim())
      .filter(
        (label): label is string =>
          Boolean(label) && isSessionYearCurrentOrFuture(label),
      );

    const options: DatalakeSessionOptionGql[] = [];
    for (const label of currentOrFuture) {
      const year = extractSessionYear(label);
      if (year == null) {
        continue;
      }
      const managedRow = managedByLabel.get(label);
      let suggestedCodeAnalytique: string | null = null;
      try {
        const codeRows = await this.datalake.runQuery<SessionCodeAnalytiqueRow>(
          SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL,
          (req) => req.input('session', sql.NVarChar(400), label),
        );
        suggestedCodeAnalytique = codeRows[0]?.code_analytique?.trim() || null;
      } catch {
        suggestedCodeAnalytique = null;
      }

      options.push({
        dataLakeSessionLabel: label,
        displayName: label,
        salonName: parseSalonNameFromSessionLabel(label),
        year,
        suggestedCodeAnalytique,
        isManaged: managedRow?.isActive === true,
        managedSessionId: managedRow?.id ?? null,
      });
    }

    return options.sort((a, b) => {
      if (a.year !== b.year) {
        return b.year - a.year;
      }
      return a.displayName.localeCompare(b.displayName, 'fr');
    });
  }
}
