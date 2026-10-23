import { Injectable } from '@nestjs/common';
import { Prisma, type Image, type ProductGroup } from '@prisma/client';
import { getLatestProductScoreGenerationId } from '../recommendations/product-score-generation.repository';
import { PrismaService } from '../prisma/prisma.service';
import {
  productAvailableForAnalysisWhere,
  type ProductWithImage,
} from './product-catalog.service';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

const productInclude = { image: true };

function productWithGroupInclude(sessionId: string): Prisma.ProductInclude {
  return {
    image: true,
    productGroup: {
      include: {
        image: true,
        products: {
          where: {
            sessionId,
            isActive: true,
            hiddenInBackOffice: false,
            ...productAvailableForAnalysisWhere(sessionId),
          },
          include: productInclude,
          orderBy: [{ basePrice: 'asc' }, { code: 'asc' }],
        },
      },
    },
  };
}

export type ProductGroupWithProducts = ProductGroup & {
  image: Image | null;
  products: ProductWithImage[];
};

export type ProductWithGroup = ProductWithImage & {
  productGroup: ProductGroupWithProducts | null;
};

export const SALON_PRIORITIES_LOGIC = 'priorites_salon';

/**
 * Stock non nul OU non renseigné compte comme disponible ; seul `stockDisponible: 0`
 * explicite exclut. `NOT: { stockDisponible: 0 }` ne suffit pas : en SQL,
 * `NOT (stockDisponible = 0)` vaut NULL (donc exclu) quand la colonne est NULL.
 */
const productNotOutOfStockWhere: Prisma.ProductWhereInput = {
  OR: [{ stockDisponible: null }, { stockDisponible: { not: 0 } }],
};

/** Scores « priorités salon » uniquement si le produit est activé en admin. */
const salonPrioritiesScoreVisibilityWhere = {
  OR: [
    { logic: { not: SALON_PRIORITIES_LOGIC } },
    {
      logic: SALON_PRIORITIES_LOGIC,
      product: {
        catalogSetting: { is: { availableForSalonPriorities: true } },
        ...productNotOutOfStockWhere,
      },
    },
  ],
} as Prisma.ExhibitorProductScoreWhereInput;

export type ScoredProductEdge = {
  cursor: string;
  score: number;
  codeMarketingEnriched: string;
  frequency: number | null;
  recency: number | null;
  logic: string;
  sousFamille: string | null;
  sousSousFamille: string | null;
  product: ProductWithImage;
};

export type ScoredProductEdgeWithGroup = Omit<ScoredProductEdge, 'product'> & {
  product: ProductWithGroup;
};

export type ScoredProductConnection = {
  edges: ScoredProductEdge[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  maxScore: number;
};

function encodeCursor(score: number, productId: string): string {
  const payload = JSON.stringify({ score, productId });
  return Buffer.from(payload, 'utf-8').toString('base64url');
}

function decodeCursor(after: string): { score: number; productId: string } {
  const json = Buffer.from(after, 'base64url').toString('utf-8');
  const parsed = JSON.parse(json) as { score?: unknown; productId?: unknown };
  if (
    typeof parsed.score !== 'number' ||
    typeof parsed.productId !== 'string' ||
    !Number.isFinite(parsed.score) ||
    parsed.productId.length === 0
  ) {
    throw new Error('Curseur invalide');
  }
  return { score: parsed.score, productId: parsed.productId };
}

function productSearchFilter(
  sessionId: string,
  searchTrimmed: string,
): Prisma.ProductWhereInput {
  return {
    sessionId,
    isActive: true,
    hiddenInBackOffice: false,
    ...productAvailableForAnalysisWhere(sessionId),
    ...(searchTrimmed.length > 0
      ? {
          OR: [
            { code: { contains: searchTrimmed, mode: 'insensitive' } },
            { nameFr: { contains: searchTrimmed, mode: 'insensitive' } },
            { nameEn: { contains: searchTrimmed, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

function salonPriorityProductFilter(
  sessionId: string,
  searchTrimmed: string,
): Prisma.ProductWhereInput {
  return {
    sessionId,
    isActive: true,
    hiddenInBackOffice: false,
    catalogSetting: { is: { availableForSalonPriorities: true } },
    ...productNotOutOfStockWhere,
    ...(searchTrimmed.length > 0
      ? {
          AND: [
            {
              OR: [
                { code: { contains: searchTrimmed, mode: 'insensitive' } },
                { nameFr: { contains: searchTrimmed, mode: 'insensitive' } },
                { nameEn: { contains: searchTrimmed, mode: 'insensitive' } },
              ],
            },
          ],
        }
      : {}),
  };
}

function scoreRowToEdge(row: {
  productId: string;
  score: number;
  codeMarketingEnriched: string;
  frequency: number | null;
  recency: number | null;
  logic: string;
  sousFamille: string | null;
  sousSousFamille: string | null;
  product: ProductWithImage;
}): ScoredProductEdge {
  return {
    cursor: encodeCursor(row.score, row.productId),
    score: row.score,
    codeMarketingEnriched: row.codeMarketingEnriched,
    frequency: row.frequency,
    recency: row.recency,
    logic: row.logic,
    sousFamille: row.sousFamille,
    sousSousFamille: row.sousSousFamille,
    product: row.product,
  };
}

@Injectable()
export class ExhibitorScoredProductService {
  constructor(private readonly prisma: PrismaService) {}

  private async resolveLatestGenerationFilter(
    sessionId: string,
  ): Promise<
    { productScoreGenerationId: string } | { productScoreGenerationId: null }
  > {
    const latestId = await getLatestProductScoreGenerationId(
      this.prisma,
      sessionId,
    );
    if (!latestId) {
      return { productScoreGenerationId: null };
    }
    return { productScoreGenerationId: latestId };
  }

  private async maxScoreForExhibitor(
    exhibitorId: string,
    productFilter: Prisma.ProductWhereInput,
    generationFilter:
      | { productScoreGenerationId: string }
      | { productScoreGenerationId: null },
  ): Promise<number> {
    if (generationFilter.productScoreGenerationId === null) {
      return 0;
    }
    const agg = await this.prisma.exhibitorProductScore.aggregate({
      where: {
        exhibitorId,
        productScoreGenerationId: generationFilter.productScoreGenerationId,
        product: productFilter,
        ...salonPrioritiesScoreVisibilityWhere,
      },
      _max: { score: true },
    });
    return agg._max.score ?? 0;
  }

  private async resolveGenerationFilter(
    sessionId: string,
    productScoreGenerationId?: string | null,
  ): Promise<
    { productScoreGenerationId: string } | { productScoreGenerationId: null }
  > {
    const explicit = productScoreGenerationId?.trim();
    if (explicit) {
      return { productScoreGenerationId: explicit };
    }
    return this.resolveLatestGenerationFilter(sessionId);
  }

  async listPaged(params: {
    sessionId: string;
    exhibitorId: string;
    productScoreGenerationId?: string | null;
    first?: number | null;
    after?: string | null;
    search?: string | null;
  }): Promise<ScoredProductConnection> {
    const sessionId = params.sessionId.trim();
    const exhibitorId = params.exhibitorId.trim();
    const take = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) + 1;
    const searchTrimmed = params.search?.trim() ?? '';
    const productFilter = productSearchFilter(sessionId, searchTrimmed);

    let cursorScore: number | null = null;
    let cursorProductId: string | null = null;
    const afterRaw = params.after?.trim() || null;
    if (afterRaw) {
      try {
        const c = decodeCursor(afterRaw);
        cursorScore = c.score;
        cursorProductId = c.productId;
      } catch {
        /* curseur illisible : repartir du début */
      }
    }

    const generationFilter = await this.resolveGenerationFilter(
      sessionId,
      params.productScoreGenerationId,
    );
    const maxScore = await this.maxScoreForExhibitor(
      exhibitorId,
      productFilter,
      generationFilter,
    );

    if (generationFilter.productScoreGenerationId === null) {
      return {
        edges: [],
        pageInfo: { hasNextPage: false, endCursor: null },
        maxScore: 0,
      };
    }

    const cursorWhere: Prisma.ExhibitorProductScoreWhereInput =
      cursorScore != null && cursorProductId != null
        ? {
            OR: [
              { score: { lt: cursorScore } },
              { score: cursorScore, productId: { gt: cursorProductId } },
            ],
          }
        : {};

    const rows = await this.prisma.exhibitorProductScore.findMany({
      where: {
        exhibitorId,
        productScoreGenerationId: generationFilter.productScoreGenerationId,
        product: productFilter,
        ...salonPrioritiesScoreVisibilityWhere,
        ...cursorWhere,
      },
      orderBy: [{ score: 'desc' }, { productId: 'asc' }],
      take,
      include: {
        product: {
          include: {
            image: true,
          },
        },
      },
    });

    const hasNextPage = rows.length === take;
    const pageRows = hasNextPage ? rows.slice(0, take - 1) : rows;

    const edges = pageRows.map((r) =>
      scoreRowToEdge({
        productId: r.productId,
        score: r.score,
        codeMarketingEnriched: r.codeMarketingEnriched,
        frequency: r.frequency,
        recency: r.recency,
        logic: r.logic,
        sousFamille: r.sousFamille,
        sousSousFamille: r.sousSousFamille,
        product: r.product,
      }),
    );

    const endCursor = edges.length > 0 ? edges[edges.length - 1].cursor : null;

    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor,
      },
      maxScore,
    };
  }

  async listAllForExhibitor(params: {
    sessionId: string;
    exhibitorId: string;
    search?: string | null;
    productScoreGenerationId?: string;
  }): Promise<{ edges: ScoredProductEdge[]; maxScore: number }> {
    const sessionId = params.sessionId.trim();
    const exhibitorId = params.exhibitorId.trim();
    const searchTrimmed = params.search?.trim() ?? '';
    const productFilter = productSearchFilter(sessionId, searchTrimmed);
    const explicitGenerationId = params.productScoreGenerationId?.trim();
    const generationId =
      explicitGenerationId ||
      (await getLatestProductScoreGenerationId(this.prisma, sessionId));
    if (!generationId) {
      return { edges: [], maxScore: 0 };
    }
    const generationFilter = { productScoreGenerationId: generationId };
    const maxScore = await this.maxScoreForExhibitor(
      exhibitorId,
      productFilter,
      generationFilter,
    );

    const rows = await this.prisma.exhibitorProductScore.findMany({
      where: {
        exhibitorId,
        productScoreGenerationId: generationId,
        product: productFilter,
        ...salonPrioritiesScoreVisibilityWhere,
      },
      orderBy: [{ score: 'desc' }, { productId: 'asc' }],
      include: {
        product: {
          include: {
            image: true,
          },
        },
      },
    });

    const edges = rows.map((r) =>
      scoreRowToEdge({
        productId: r.productId,
        score: r.score,
        codeMarketingEnriched: r.codeMarketingEnriched,
        frequency: r.frequency,
        recency: r.recency,
        logic: r.logic,
        sousFamille: r.sousFamille,
        sousSousFamille: r.sousSousFamille,
        product: r.product,
      }),
    );

    return { edges, maxScore };
  }

  async listAllForExhibitorWithGroups(params: {
    sessionId: string;
    exhibitorId: string;
    search?: string | null;
    productScoreGenerationId?: string;
  }): Promise<{ edges: ScoredProductEdgeWithGroup[]; maxScore: number }> {
    const sessionId = params.sessionId.trim();
    const exhibitorId = params.exhibitorId.trim();
    const searchTrimmed = params.search?.trim() ?? '';
    const productFilter = productSearchFilter(sessionId, searchTrimmed);
    const explicitGenerationId = params.productScoreGenerationId?.trim();
    const generationId =
      explicitGenerationId ||
      (await getLatestProductScoreGenerationId(this.prisma, sessionId));
    if (!generationId) {
      return { edges: [], maxScore: 0 };
    }
    const generationFilter = { productScoreGenerationId: generationId };
    const maxScore = await this.maxScoreForExhibitor(
      exhibitorId,
      productFilter,
      generationFilter,
    );

    const rows = await this.prisma.exhibitorProductScore.findMany({
      where: {
        exhibitorId,
        productScoreGenerationId: generationId,
        product: productFilter,
        ...salonPrioritiesScoreVisibilityWhere,
      },
      orderBy: [{ score: 'desc' }, { productId: 'asc' }],
      include: {
        product: {
          include: productWithGroupInclude(sessionId),
        },
      },
    });

    const edges = rows.map((r) =>
      scoreRowToEdge({
        productId: r.productId,
        score: r.score,
        codeMarketingEnriched: r.codeMarketingEnriched,
        frequency: r.frequency,
        recency: r.recency,
        logic: r.logic,
        sousFamille: r.sousFamille,
        sousSousFamille: r.sousSousFamille,
        product: r.product,
      }),
    ) as ScoredProductEdgeWithGroup[];

    return { edges, maxScore };
  }

  async listSalonPriorityProductsWithGroups(params: {
    sessionId: string;
    search?: string | null;
  }): Promise<ProductWithGroup[]> {
    const sessionId = params.sessionId.trim();
    const searchTrimmed = params.search?.trim() ?? '';

    return this.prisma.product.findMany({
      where: salonPriorityProductFilter(sessionId, searchTrimmed),
      include: productWithGroupInclude(sessionId),
      orderBy: [{ code: 'asc' }],
    }) as Promise<ProductWithGroup[]>;
  }
}
