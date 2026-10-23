import { Injectable } from '@nestjs/common';
import {
  ExhibitorScoredProductService,
  SALON_PRIORITIES_LOGIC,
  type ProductWithGroup,
  type ScoredProductEdgeWithGroup,
} from './exhibitor-scored-product.service';

export type ExhibitorRecommendedProductItem = {
  __typename: 'ExhibitorRecommendedProductItem';
  rank: number;
  score: number;
  logic: string;
  familyShort: string | null;
  sousFamille: string | null;
  sousSousFamille: string | null;
  product: ScoredProductEdgeWithGroup['product'];
};

export type ExhibitorRecommendedGroupItem = {
  __typename: 'ExhibitorRecommendedGroupItem';
  rank: number;
  score: number;
  logic: string;
  familyShort: string | null;
  sousFamille: string | null;
  sousSousFamille: string | null;
  group: NonNullable<ScoredProductEdgeWithGroup['product']['productGroup']>;
  scoredProductIds: string[];
};

export type ExhibitorRecommendedItem =
  | ExhibitorRecommendedProductItem
  | ExhibitorRecommendedGroupItem;

export type ExhibitorRecommendedItemsResult = {
  maxScore: number;
  items: ExhibitorRecommendedItem[];
};

function groupKey(productGroupId: string, score: number): string {
  return `${productGroupId}__${score}`;
}

function familyShortFromProduct(
  product: ScoredProductEdgeWithGroup['product'],
): string | null {
  const fromGroup = product.productGroup?.familyShort?.trim() ?? '';
  if (fromGroup) {
    return fromGroup;
  }
  const fromProduct = product.familyShort?.trim() ?? '';
  return fromProduct || null;
}

type ProductCategory = {
  sousFamille: string | null;
  sousSousFamille: string | null;
};

/**
 * La sous-famille/sous-sous-famille vient normalement de la génération de scores
 * (jointure côté moteur sur le code marketing). Quand cette jointure échoue (code
 * marketing absent du catalogue de l'édition en cours), on retombe sur la
 * classification du groupe catalogue du produit — déjà fiable pour `familyShort`
 * via `familyShortFromProduct` ci-dessus.
 */
function categoryFromEdge(
  edgeSousFamille: string | null,
  edgeSousSousFamille: string | null,
  product: ScoredProductEdgeWithGroup['product'],
): ProductCategory {
  if (edgeSousFamille?.trim() || edgeSousSousFamille?.trim()) {
    return { sousFamille: edgeSousFamille, sousSousFamille: edgeSousSousFamille };
  }
  return {
    sousFamille: product.productGroup?.sousFamille?.trim() || null,
    sousSousFamille: product.productGroup?.sousSousFamille?.trim() || null,
  };
}

/** Regroupe les edges d'une section (`logic`) en items produit ou groupe. */
export function buildRecommendedItemsForSection(
  edges: ScoredProductEdgeWithGroup[],
): ExhibitorRecommendedItem[] {
  const consumed = new Set<string>();
  const buckets = new Map<string, ScoredProductEdgeWithGroup[]>();

  for (const edge of edges) {
    const groupId = edge.product.productGroup?.id ?? null;
    if (groupId == null) {
      continue;
    }
    const key = groupKey(groupId, edge.score);
    const list = buckets.get(key) ?? [];
    list.push(edge);
    buckets.set(key, list);
  }

  const items: ExhibitorRecommendedItem[] = [];

  for (const bucket of buckets.values()) {
    if (bucket.length < 2) {
      continue;
    }
    const first = bucket[0];
    const group = first.product.productGroup;
    if (group == null) {
      continue;
    }
    for (const edge of bucket) {
      consumed.add(edge.product.id);
    }
    const category = categoryFromEdge(
      first.sousFamille,
      first.sousSousFamille,
      first.product,
    );
    items.push({
      __typename: 'ExhibitorRecommendedGroupItem',
      rank: 0,
      score: first.score,
      logic: first.logic,
      familyShort: familyShortFromProduct(first.product),
      sousFamille: category.sousFamille,
      sousSousFamille: category.sousSousFamille,
      group,
      scoredProductIds: bucket.map((edge) => edge.product.id),
    });
  }

  for (const edge of edges) {
    if (consumed.has(edge.product.id)) {
      continue;
    }
    const category = categoryFromEdge(
      edge.sousFamille,
      edge.sousSousFamille,
      edge.product,
    );
    items.push({
      __typename: 'ExhibitorRecommendedProductItem',
      rank: 0,
      score: edge.score,
      logic: edge.logic,
      familyShort: familyShortFromProduct(edge.product),
      sousFamille: category.sousFamille,
      sousSousFamille: category.sousSousFamille,
      product: edge.product,
    });
  }

  items.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const aId =
      a.__typename === 'ExhibitorRecommendedProductItem'
        ? a.product.id
        : a.group.id;
    const bId =
      b.__typename === 'ExhibitorRecommendedProductItem'
        ? b.product.id
        : b.group.id;
    return aId.localeCompare(bId);
  });

  return items.map((item, index) => ({ ...item, rank: index + 1 }));
}

export function buildRecommendedItemsFromEdges(
  edges: ScoredProductEdgeWithGroup[],
): ExhibitorRecommendedItem[] {
  const byLogic = new Map<string, ScoredProductEdgeWithGroup[]>();

  for (const edge of edges) {
    const logicKey = edge.logic.trim() || '__empty__';
    const list = byLogic.get(logicKey) ?? [];
    list.push(edge);
    byLogic.set(logicKey, list);
  }

  const items: ExhibitorRecommendedItem[] = [];
  for (const sectionEdges of byLogic.values()) {
    items.push(...buildRecommendedItemsForSection(sectionEdges));
  }

  return items;
}

type ProductScoreMeta = {
  score: number;
  codeMarketingEnriched: string;
  sousFamille: string | null;
  sousSousFamille: string | null;
};

function scoreMetaFromEdge(edge: ScoredProductEdgeWithGroup): ProductScoreMeta {
  return {
    score: edge.score,
    codeMarketingEnriched: edge.codeMarketingEnriched,
    sousFamille: edge.sousFamille,
    sousSousFamille: edge.sousSousFamille,
  };
}

function scoreMetaFromProduct(product: ProductWithGroup): ProductScoreMeta {
  return {
    score: 0,
    codeMarketingEnriched: product.code,
    sousFamille: product.productGroup?.sousFamille ?? null,
    sousSousFamille: product.productGroup?.sousSousFamille ?? null,
  };
}

/** Ajoute les produits flaggés « priorité salon » en section dédiée pour chaque exposant. */
export function mergeSalonPriorityEdges(
  scoredEdges: ScoredProductEdgeWithGroup[],
  salonProducts: ProductWithGroup[],
): ScoredProductEdgeWithGroup[] {
  const bestScoreByProductId = new Map<string, ProductScoreMeta>();
  for (const edge of scoredEdges) {
    const existing = bestScoreByProductId.get(edge.product.id);
    if (existing == null || edge.score > existing.score) {
      bestScoreByProductId.set(edge.product.id, scoreMetaFromEdge(edge));
    }
  }

  const existingSalonProductIds = new Set(
    scoredEdges
      .filter((edge) => edge.logic.trim() === SALON_PRIORITIES_LOGIC)
      .map((edge) => edge.product.id),
  );

  const syntheticEdges: ScoredProductEdgeWithGroup[] = [];
  for (const product of salonProducts) {
    if (existingSalonProductIds.has(product.id)) {
      continue;
    }
    const scoreMeta =
      bestScoreByProductId.get(product.id) ?? scoreMetaFromProduct(product);
    syntheticEdges.push({
      cursor: `salon-${product.id}`,
      score: scoreMeta.score,
      codeMarketingEnriched: scoreMeta.codeMarketingEnriched,
      frequency: null,
      recency: null,
      logic: SALON_PRIORITIES_LOGIC,
      sousFamille: scoreMeta.sousFamille,
      sousSousFamille: scoreMeta.sousSousFamille,
      product,
    });
  }

  return [...scoredEdges, ...syntheticEdges];
}

@Injectable()
export class ExhibitorRecommendedItemsService {
  constructor(private readonly scored: ExhibitorScoredProductService) {}

  async listForExhibitor(params: {
    sessionId: string;
    exhibitorId: string;
    search?: string | null;
    productScoreGenerationId?: string;
  }): Promise<ExhibitorRecommendedItemsResult> {
    const sessionId = params.sessionId.trim();
    const [{ edges, maxScore }, salonProducts] = await Promise.all([
      this.scored.listAllForExhibitorWithGroups(params),
      this.scored.listSalonPriorityProductsWithGroups({
        sessionId,
        search: params.search,
      }),
    ]);
    const mergedEdges = mergeSalonPriorityEdges(edges, salonProducts);
    const items = buildRecommendedItemsFromEdges(mergedEdges);
    return { maxScore, items };
  }
}
