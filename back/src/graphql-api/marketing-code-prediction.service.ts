import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const CACHE_TTL_MS = 5 * 60 * 1000;

type Prediction = { productName: string; marketingCode: string };

/**
 * One prediction per product as the datalake compares names: case-insensitive and
 * ignoring trailing spaces (default lake collation). The table key is case-sensitive,
 * so it holds variants such as « 4 faces » / « 4 FACES »: sent as-is, each one would
 * match the same sales line in the `pred` join and count it several times (#19).
 * Keeps the most frequent code among the variants, ties broken alphabetically.
 */
export function dedupePredictionsForLake(rows: Prediction[]): Prediction[] {
  const groups = new Map<string, Prediction[]>();
  for (const row of rows) {
    const key = row.productName.trimEnd().toLowerCase();
    const group = groups.get(key);
    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  const result: Prediction[] = [];
  for (const group of groups.values()) {
    const votes = new Map<string, number>();
    for (const row of group) {
      votes.set(row.marketingCode, (votes.get(row.marketingCode) ?? 0) + 1);
    }
    const [marketingCode] = [...votes.entries()].sort(
      ([codeA, countA], [codeB, countB]) =>
        countB - countA || codeA.localeCompare(codeB),
    )[0];
    result.push({ productName: group[0].productName, marketingCode });
  }
  return result;
}

@Injectable()
export class MarketingCodePredictionService {
  private cacheJson: string | null = null;
  private cacheExpiresAt = 0;

  constructor(private readonly prisma: PrismaService) {}

  /** JSON array `{ productName, marketingCode }[]` pour OPENJSON côté datalake. */
  async loadPredictionsJson(): Promise<string> {
    const now = Date.now();
    if (this.cacheJson !== null && now < this.cacheExpiresAt) {
      return this.cacheJson;
    }

    const rows = await this.prisma.marketingCodePrediction.findMany({
      select: { productName: true, marketingCode: true },
      orderBy: { productName: 'asc' },
    });

    this.cacheJson = JSON.stringify(dedupePredictionsForLake(rows));
    this.cacheExpiresAt = now + CACHE_TTL_MS;
    return this.cacheJson;
  }

  /** Vide le cache (tests ou après réimport manuel). */
  clearCache(): void {
    this.cacheJson = null;
    this.cacheExpiresAt = 0;
  }
}
