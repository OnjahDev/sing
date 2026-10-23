import type { ActiveCatalogTrail } from "@/providers/exhibitor-detail-scroll-provider";

export type VasCatalogBreadcrumbSegment = {
  label: string;
  level: "category" | "subFamily" | "subSubFamily";
  anchorId: string;
};

export function vasCatalogAnchorId(
  level: VasCatalogBreadcrumbSegment["level"],
  category: string,
  subFamily?: string,
  subSubFamily?: string,
): string {
  const parts = ["vas-catalog", level, encodeURIComponent(category)];
  if (subFamily) {
    parts.push(encodeURIComponent(subFamily));
  }
  if (subSubFamily) {
    parts.push(encodeURIComponent(subSubFamily));
  }
  return parts.join("-");
}

export function buildVasCatalogBreadcrumbSegments(
  trail: ActiveCatalogTrail | null,
): VasCatalogBreadcrumbSegment[] {
  if (!trail?.category) {
    return [];
  }

  const segments: VasCatalogBreadcrumbSegment[] = [
    {
      label: trail.category,
      level: "category",
      anchorId: vasCatalogAnchorId("category", trail.category),
    },
  ];

  if (trail.subFamily) {
    segments.push({
      label: trail.subFamily,
      level: "subFamily",
      anchorId: vasCatalogAnchorId("subFamily", trail.category, trail.subFamily),
    });
  }

  if (trail.subSubFamily && trail.subFamily) {
    segments.push({
      label: trail.subSubFamily,
      level: "subSubFamily",
      anchorId: vasCatalogAnchorId(
        "subSubFamily",
        trail.category,
        trail.subFamily,
        trail.subSubFamily,
      ),
    });
  }

  return segments;
}
