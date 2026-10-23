import type { CommercialActionPlanContentFieldsFragment } from "@comexposium_vas/graphql";
import type { CommercialActionPlanSheetData } from "./parse-commercial-action-plan-markdown";
import {
  isLegacyCommercialActionPlanMarkdown,
  parseCommercialActionPlanMarkdown,
} from "./parse-commercial-action-plan-markdown";

/** Référence produit Klipso utilisée pour enrichir `productPitches`. */
export type PlanProductReference = {
  productId: string;
  code: string;
};

function buildCodeByProductId(
  products: PlanProductReference[] | null | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!products) {
    return map;
  }
  for (const p of products) {
    if (p.productId && p.code) {
      map.set(p.productId, p.code);
    }
  }
  return map;
}

export function structuredContentToSheetData(
  content: CommercialActionPlanContentFieldsFragment,
  locale: string,
  products?: PlanProductReference[] | null,
): CommercialActionPlanSheetData {
  const dateLabel = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
  }).format(new Date(content.generatedAt));

  const codeByProductId = buildCodeByProductId(products);

  return {
    date: dateLabel,
    salesperson: content.salesperson.name,
    exhibitor: content.exhibitor.name,
    brief1: content.brief1,
    brief2: content.brief2,
    brief3: {
      contact: content.brief3.contact,
      callAngle: content.brief3.callAngle,
      productPitches: content.brief3.productPitches.map((p) => ({
        productId: p.productId,
        name: p.name,
        argument: p.argument,
        code: (p.productId && codeByProductId.get(p.productId)) || "",
      })),
    },
  };
}

/** Accepte le contenu GraphQL structuré ou legacy `{ markdown }`. */
export function planContentToSheetData(
  content: unknown,
  locale: string,
  products?: PlanProductReference[] | null,
): CommercialActionPlanSheetData | null {
  if (content == null) {
    return null;
  }

  if (typeof content === "object" && content !== null && "brief1" in content) {
    return structuredContentToSheetData(
      content as CommercialActionPlanContentFieldsFragment,
      locale,
      products,
    );
  }

  let markdown = "";
  if (typeof content === "string") {
    markdown = content;
  } else if (
    typeof content === "object" &&
    content !== null &&
    "markdown" in content
  ) {
    const md = (content as { markdown?: unknown }).markdown;
    markdown = typeof md === "string" ? md : "";
  }

  if (!markdown.trim()) {
    return null;
  }

  if (isLegacyCommercialActionPlanMarkdown(markdown)) {
    return null;
  }

  return parseCommercialActionPlanMarkdown(markdown);
}

export function exhibitorPlanPath(
  exhibitorId: string,
  planId: string,
): string {
  return `/exhibitors/${exhibitorId}/plans/${planId}`;
}
