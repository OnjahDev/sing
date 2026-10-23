import { Injectable } from '@nestjs/common';
import type { Prisma, TacheSF } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  decodeDatetimeIdCursor,
  encodeDatetimeIdCursor,
  datetimeIdCursorWhere,
} from './datetime-id-cursor';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

export type SfTaskWithRelations = TacheSF & {
  exhibitor: {
    id: string;
    companyName: string;
    salesRepName: string | null;
    salesperson: { id: string; name: string; email: string } | null;
  };
  lastProductScoreGeneration: { createdAt: Date };
};

export type SfTaskEdge = {
  cursor: string;
  node: SfTaskWithRelations;
};

@Injectable()
export class SfTaskCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listPaged(params: {
    sessionId: string;
    first?: number | null;
    after?: string | null;
    search?: string | null;
    salespersonId?: string | null;
  }): Promise<{ edges: SfTaskEdge[]; hasNextPage: boolean }> {
    const sessionId = params.sessionId.trim();
    const take = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) + 1;
    const afterRaw = params.after?.trim() || null;
    const cursor = afterRaw ? decodeDatetimeIdCursor(afterRaw) : null;
    const searchTrimmed = params.search?.trim() ?? '';

    const andParts: Prisma.TacheSFWhereInput[] = [{ exhibitor: { sessionId } }];
    if (cursor) {
      andParts.push(datetimeIdCursorWhere(cursor));
    }
    if (params.salespersonId) {
      andParts.push({
        exhibitor: {
          OR: [
            { salespersonId: params.salespersonId },
            { secondarySalespersonId: params.salespersonId },
          ],
        },
      });
    }
    if (searchTrimmed.length > 0) {
      andParts.push({
        exhibitor: {
          OR: [
            {
              companyName: {
                contains: searchTrimmed,
                mode: 'insensitive',
              },
            },
            {
              salesRepName: {
                contains: searchTrimmed,
                mode: 'insensitive',
              },
            },
          ],
        },
      });
    }

    const where: Prisma.TacheSFWhereInput | undefined =
      andParts.length > 0 ? { AND: andParts } : undefined;

    const rows = await this.prisma.tacheSF.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take,
      include: {
        exhibitor: {
          include: {
            salesperson: true,
          },
        },
        lastProductScoreGeneration: {
          select: { createdAt: true },
        },
      },
    });

    const hasNextPage = rows.length === take;
    const pageRows = hasNextPage ? rows.slice(0, take - 1) : rows;

    const edges: SfTaskEdge[] = pageRows.map((node) => ({
      cursor: encodeDatetimeIdCursor(node.updatedAt, node.id),
      node,
    }));

    return { edges, hasNextPage };
  }
}
