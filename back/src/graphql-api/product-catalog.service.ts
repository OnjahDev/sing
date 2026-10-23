import { Injectable } from '@nestjs/common';
import type { Image, Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { buildPrefixTsQuery } from './product-catalog.search-query';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

/** Produit éligible au catalogue VAS / analyse (opt-in admin) pour une session. */
export function productAvailableForAnalysisWhere(
  sessionId: string,
): Prisma.ProductWhereInput {
  return {
    sessionId,
    catalogSetting: { is: { availableForAnalysis: true } },
  };
}

export type ProductWithImage = Product & { image: Image | null };

const productInclude = { image: true } as const;

@Injectable()
export class ProductCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    sessionId: string,
    id: string,
  ): Promise<ProductWithImage | null> {
    return this.prisma.product.findFirst({
      where: {
        id,
        sessionId: sessionId.trim(),
        isActive: true,
        hiddenInBackOffice: false,
        ...productAvailableForAnalysisWhere(sessionId.trim()),
      },
      include: productInclude,
    });
  }

  async listPaged(params: {
    sessionId: string;
    first?: number | null;
    after?: string | null;
    search?: string | null;
  }): Promise<{ nodes: ProductWithImage[]; hasNextPage: boolean }> {
    const sessionId = params.sessionId.trim();
    const take = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) + 1;
    const after = params.after?.trim() || null;
    const searchTrimmed = params.search?.trim() ?? '';

    if (searchTrimmed.length === 0) {
      return this.listPagedWithoutSearch(sessionId, take, after);
    }
    const tsQuery = buildPrefixTsQuery(searchTrimmed);
    if (tsQuery == null) {
      return { nodes: [], hasNextPage: false };
    }
    return this.listPagedWithSearch(sessionId, take, after, tsQuery);
  }

  async listAllVisible(sessionId: string): Promise<ProductWithImage[]> {
    const sessionKey = sessionId.trim();
    return this.prisma.product.findMany({
      where: {
        sessionId: sessionKey,
        isActive: true,
        hiddenInBackOffice: false,
        ...productAvailableForAnalysisWhere(sessionKey),
      },
      include: {
        image: true,
        productGroup: { include: { image: true } },
      },
      orderBy: [{ familyShort: 'asc' }, { code: 'asc' }],
    });
  }

  private async listPagedWithoutSearch(
    sessionId: string,
    take: number,
    after: string | null,
  ): Promise<{ nodes: ProductWithImage[]; hasNextPage: boolean }> {
    const cursorArgs: Pick<Prisma.ProductFindManyArgs, 'cursor' | 'skip'> =
      after != null ? { cursor: { id: after }, skip: 1 } : {};

    const rows = await this.prisma.product.findMany({
      where: {
        sessionId,
        isActive: true,
        hiddenInBackOffice: false,
        ...productAvailableForAnalysisWhere(sessionId),
      },
      ...cursorArgs,
      take,
      orderBy: { id: 'asc' },
      include: productInclude,
    });

    const hasNextPage = rows.length === take;
    const nodes = hasNextPage ? rows.slice(0, take - 1) : rows;
    return { nodes, hasNextPage };
  }

  private async listPagedWithSearch(
    sessionId: string,
    take: number,
    after: string | null,
    tsQuery: string,
  ): Promise<{ nodes: ProductWithImage[]; hasNextPage: boolean }> {
    const idRows =
      after == null
        ? await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id
      FROM expo_product p
      WHERE p."session_id" = ${sessionId}
        AND p."isActive" = true
        AND p."hiddenInBackOffice" = false
        AND EXISTS (
          SELECT 1 FROM expo_product_catalog_setting s
          WHERE s."productId" = p.id AND s."availableForAnalysis" = true
        )
        AND p.search_document @@ to_tsquery('simple', ${tsQuery})
      ORDER BY p.id ASC
      LIMIT ${take}
    `
        : await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id
      FROM expo_product p
      WHERE p."session_id" = ${sessionId}
        AND p."isActive" = true
        AND p."hiddenInBackOffice" = false
        AND EXISTS (
          SELECT 1 FROM expo_product_catalog_setting s
          WHERE s."productId" = p.id AND s."availableForAnalysis" = true
        )
        AND p.search_document @@ to_tsquery('simple', ${tsQuery})
        AND p.id > ${after}
      ORDER BY p.id ASC
      LIMIT ${take}
    `;

    const ids = idRows.map((r) => r.id);
    if (ids.length === 0) {
      return { nodes: [], hasNextPage: false };
    }

    const hasNextPage = ids.length === take;
    const pageIds = hasNextPage ? ids.slice(0, take - 1) : ids;

    const products = await this.prisma.product.findMany({
      where: { id: { in: pageIds }, sessionId },
      include: productInclude,
    });

    const byId = new Map(products.map((p) => [p.id, p] as const));
    const nodes = pageIds
      .map((id) => byId.get(id))
      .filter((p): p is ProductWithImage => p != null);

    return { nodes, hasNextPage };
  }
}
