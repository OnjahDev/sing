import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, Product } from '@prisma/client';
import { getLatestProductScoreGenerationId } from '../recommendations/product-score-generation.repository';
import { PrismaService } from '../prisma/prisma.service';

type ProductCatalogSettingRow = {
  productId: string;
  sessionId: string;
  availableForAnalysis: boolean;
  availableForSalonPriorities: boolean;
};

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

export type ProductCatalogAdminPayload = {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  sousFamille: string | null;
  sousSousFamille: string | null;
  availableForAnalysis: boolean;
  availableForSalonPriorities: boolean;
  stockDisponible: number | null;
};

type ProductCategoryLabels = {
  sousFamille: string | null;
  sousSousFamille: string | null;
};

type ProductWithGroupCategory = Product & {
  productGroup: ProductCategoryLabels | null;
};

export type ProductCatalogAdminEdge = {
  cursor: string;
  node: ProductCatalogAdminPayload;
};

const productGroupCategoryInclude = {
  productGroup: { select: { sousFamille: true, sousSousFamille: true } },
} satisfies Prisma.ProductInclude;

/**
 * La sous-famille/sous-sous-famille vient normalement de la dernière génération de
 * scores (jointure côté moteur sur le code marketing). Quand cette jointure échoue
 * (code marketing absent du catalogue de l'édition en cours), on retombe sur la
 * classification du groupe catalogue du produit.
 */
export function mapProductToAdmin(
  product: ProductWithGroupCategory,
  setting: ProductCatalogSettingRow | undefined,
  category: ProductCategoryLabels | undefined,
): ProductCatalogAdminPayload {
  const sousFamille =
    category?.sousFamille?.trim() ||
    product.productGroup?.sousFamille?.trim() ||
    null;
  const sousSousFamille =
    category?.sousSousFamille?.trim() ||
    product.productGroup?.sousSousFamille?.trim() ||
    null;
  return {
    id: product.id,
    code: product.code,
    nameFr: product.nameFr,
    nameEn: product.nameEn,
    sousFamille,
    sousSousFamille,
    availableForAnalysis: setting?.availableForAnalysis ?? false,
    availableForSalonPriorities: setting?.availableForSalonPriorities ?? false,
    stockDisponible: product.stockDisponible,
  };
}

function adminSearchFilter(searchTrimmed: string): Prisma.ProductWhereInput {
  if (searchTrimmed.length === 0) {
    return {};
  }
  return {
    OR: [
      { code: { contains: searchTrimmed, mode: 'insensitive' } },
      { nameFr: { contains: searchTrimmed, mode: 'insensitive' } },
      { nameEn: { contains: searchTrimmed, mode: 'insensitive' } },
    ],
  };
}

type CatalogSettingsDelegate = {
  findMany: (args: {
    where: { productId: { in: string[] } };
  }) => Promise<ProductCatalogSettingRow[]>;
  findUnique: (args: {
    where: { productId: string };
  }) => Promise<ProductCatalogSettingRow | null>;
  upsert: (args: {
    where: { productId: string };
    create: ProductCatalogSettingRow;
    update: Pick<
      ProductCatalogSettingRow,
      'availableForAnalysis' | 'availableForSalonPriorities'
    >;
  }) => Promise<ProductCatalogSettingRow>;
};

@Injectable()
export class ProductCatalogAdminService {
  constructor(private readonly prisma: PrismaService) {}

  private catalogSettings(): CatalogSettingsDelegate {
    return (
      this.prisma as unknown as {
        productCatalogSetting: CatalogSettingsDelegate;
      }
    ).productCatalogSetting;
  }

  /** Libellés catégorie alignés sur la fiche exposant (dernière génération de scores). */
  private async categoriesByProductId(
    sessionId: string,
    productIds: string[],
  ): Promise<Map<string, ProductCategoryLabels>> {
    if (productIds.length === 0) {
      return new Map();
    }
    const generationId = await getLatestProductScoreGenerationId(
      this.prisma,
      sessionId,
    );
    if (!generationId) {
      return new Map();
    }

    const rows = await this.prisma.exhibitorProductScore.findMany({
      where: {
        productScoreGenerationId: generationId,
        productId: { in: productIds },
      },
      select: {
        productId: true,
        sousFamille: true,
        sousSousFamille: true,
      },
    });

    const map = new Map<string, ProductCategoryLabels>();
    for (const row of rows) {
      const prev = map.get(row.productId);
      if (!prev) {
        map.set(row.productId, {
          sousFamille: row.sousFamille,
          sousSousFamille: row.sousSousFamille,
        });
        continue;
      }
      if (!prev.sousFamille?.trim() && row.sousFamille?.trim()) {
        prev.sousFamille = row.sousFamille;
      }
      if (!prev.sousSousFamille?.trim() && row.sousSousFamille?.trim()) {
        prev.sousSousFamille = row.sousSousFamille;
      }
    }
    return map;
  }

  private async settingsByProductId(
    productIds: string[],
  ): Promise<Map<string, ProductCatalogSettingRow>> {
    if (productIds.length === 0) {
      return new Map();
    }
    const rows = await this.catalogSettings().findMany({
      where: { productId: { in: productIds } },
    });
    return new Map(rows.map((r) => [r.productId, r]));
  }

  async listPaged(params: {
    sessionId: string;
    first?: number | null;
    after?: string | null;
    search?: string | null;
  }): Promise<{ edges: ProductCatalogAdminEdge[]; hasNextPage: boolean }> {
    const sessionId = params.sessionId.trim();
    const take = Math.min(params.first ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE) + 1;
    const after = params.after?.trim() || null;
    const searchTrimmed = params.search?.trim() ?? '';

    const cursorArgs: Pick<Prisma.ProductFindManyArgs, 'cursor' | 'skip'> =
      after != null ? { cursor: { id: after }, skip: 1 } : {};

    const rows = await this.prisma.product.findMany({
      where: {
        sessionId,
        ...adminSearchFilter(searchTrimmed),
      },
      include: productGroupCategoryInclude,
      ...cursorArgs,
      take,
      orderBy: { id: 'asc' },
    });

    const hasNextPage = rows.length === take;
    const pageRows = hasNextPage ? rows.slice(0, take - 1) : rows;
    const productIds = pageRows.map((p) => p.id);
    const [settings, categories] = await Promise.all([
      this.settingsByProductId(productIds),
      this.categoriesByProductId(sessionId, productIds),
    ]);

    const edges: ProductCatalogAdminEdge[] = pageRows.map((product) => ({
      cursor: product.id,
      node: mapProductToAdmin(
        product,
        settings.get(product.id),
        categories.get(product.id),
      ),
    }));

    return { edges, hasNextPage };
  }

  async updateSetting(params: {
    sessionId: string;
    productId: string;
    availableForAnalysis?: boolean | null;
    availableForSalonPriorities?: boolean | null;
  }): Promise<ProductCatalogAdminPayload> {
    const sessionId = params.sessionId.trim();
    const productId = params.productId.trim();
    const product = await this.prisma.product.findFirst({
      where: { id: productId, sessionId },
      include: productGroupCategoryInclude,
    });
    if (!product) {
      throw new NotFoundException(`Produit introuvable : ${productId}`);
    }

    const current = await this.catalogSettings().findUnique({
      where: { productId },
    });
    const availableForAnalysis =
      params.availableForAnalysis ?? current?.availableForAnalysis ?? false;
    const availableForSalonPriorities =
      params.availableForSalonPriorities ??
      current?.availableForSalonPriorities ??
      false;

    if (availableForSalonPriorities === true && product.stockDisponible === 0) {
      throw new BadRequestException(
        'Impossible d’activer les priorités salon : stock disponible nul.',
      );
    }

    const setting = await this.catalogSettings().upsert({
      where: { productId },
      create: {
        productId,
        sessionId,
        availableForAnalysis,
        availableForSalonPriorities,
      },
      update: {
        availableForAnalysis,
        availableForSalonPriorities,
      },
    });

    const categories = await this.categoriesByProductId(sessionId, [productId]);
    return mapProductToAdmin(product, setting, categories.get(productId));
  }
}
