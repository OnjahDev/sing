import { createElement, type ReactElement, type SVGProps } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3Icon,
  LayersIcon,
  MessageCircleCheckIcon,
  NewspaperIcon,
  PackageIcon,
  ShoppingCartIcon,
  SparklesIcon,
  StarIcon,
  TargetIcon,
  TrendingUpIcon,
  UserRoundIcon,
} from "lucide-react";
import { normalizeRecommendationLogicKey } from "@/lib/recommendation-reason";

export const PARTICIPATION_OBJECTIVE_SECTION_KEY = "participation_objective";
export const VAS_BASKET_COMPOSER_SECTION_KEY = "vas_basket_composer";
/** Sous-section « Composer le panier VAS » qui reprend le catalogue produits complet. */
export const ALL_PRODUCTS_SECTION_KEY = "all_products";
export const EXHIBITOR_ABOUT_SECTION_KEY = "exhibitor_about";
export const EXHIBITOR_PERFORMANCE_SECTION_KEY = "exhibitor_performance";
export const SALES_AID_SECTION_KEY = "sales_aid";
export const SALES_AID_PRIORITY_SECTION_KEY = "sales_aid_priority";
export const SALES_AID_NEWS_SECTION_KEY = "sales_aid_news";
export const SALES_AID_SILMO_SECTION_KEY = "sales_aid_silmo";

export function recommendationSectionDomId(sectionKey: string): string {
  if (sectionKey === PARTICIPATION_OBJECTIVE_SECTION_KEY) {
    return "participation-objective-section";
  }
  if (sectionKey === VAS_BASKET_COMPOSER_SECTION_KEY) {
    return "vas-basket-composer-section";
  }
  if (sectionKey === EXHIBITOR_ABOUT_SECTION_KEY) {
    return "exhibitor-about-section";
  }
  if (sectionKey === EXHIBITOR_PERFORMANCE_SECTION_KEY) {
    return "exhibitor-performance-section";
  }
  if (sectionKey === SALES_AID_SECTION_KEY) {
    return "sales-aid-section";
  }
  return `recommendation-section-${normalizeRecommendationLogicKey(sectionKey)}`;
}

export function recommendationSectionIcon(sectionKey: string): LucideIcon {
  if (sectionKey === PARTICIPATION_OBJECTIVE_SECTION_KEY) {
    return MessageCircleCheckIcon;
  }
  if (sectionKey === VAS_BASKET_COMPOSER_SECTION_KEY) {
    return ShoppingCartIcon;
  }
  if (sectionKey === EXHIBITOR_ABOUT_SECTION_KEY) {
    return UserRoundIcon;
  }
  if (sectionKey === EXHIBITOR_PERFORMANCE_SECTION_KEY) {
    return BarChart3Icon;
  }
  if (sectionKey === SALES_AID_SECTION_KEY) {
    return SparklesIcon;
  }
  if (sectionKey === SALES_AID_PRIORITY_SECTION_KEY) {
    return TargetIcon;
  }
  if (sectionKey === SALES_AID_NEWS_SECTION_KEY) {
    return NewspaperIcon;
  }
  if (sectionKey === SALES_AID_SILMO_SECTION_KEY) {
    return BarChart3Icon;
  }
  const key = normalizeRecommendationLogicKey(sectionKey);
  switch (key) {
    case "achat_historique":
      return TargetIcon;
    case "top_5_best_seller":
      return TrendingUpIcon;
    case "priorites_salon":
      return StarIcon;
    case "hors_salon":
      return LayersIcon;
    case "all_products":
      return PackageIcon;
    default:
      return PackageIcon;
  }
}

/**
 * Renders the section icon as an element. Resolving the component inside this
 * (non-component) helper keeps call sites from holding a render-derived
 * component variable, which `react-hooks/static-components` forbids.
 */
export function recommendationSectionIconElement(
  sectionKey: string,
  props?: SVGProps<SVGSVGElement>,
): ReactElement {
  return createElement(recommendationSectionIcon(sectionKey), props ?? {});
}

type VasSectionSurface = {
  containerClosed: string;
  containerOpen: string;
  itemHover: string;
  variantLinkHover: string;
  triggerHover: string;
  icon: string;
  iconContainer: string;
  /** Badge de rang (≤1 / 2–3 / 4–10), teinté comme la section. */
  rankBadgeTop: string;
  rankBadgeMid: string;
  rankBadgeHigh: string;
  /** Bouton « Afficher plus … » dans la grille de recommandations. */
  showMoreButton: string;
  /** En-tête de grande catégorie (regroupement Priorités du salon). */
  categoryBadge: string;
};

/** Surfaces teintées des sous-sections recommandations « Composer le panier VAS ». */
const VAS_BASKET_SUBSECTION_SURFACES: Record<string, VasSectionSurface> = {
  achat_historique: {
    containerClosed:
      "border-l-[3px] border-l-emerald-500/45 border-border bg-card dark:border-l-emerald-400/55",
    containerOpen: "border-border bg-card",
    itemHover: "hover:bg-emerald-500/[0.035] dark:hover:bg-emerald-500/[0.08]",
    variantLinkHover:
      "hover:bg-emerald-500/[0.06] dark:hover:bg-emerald-500/[0.12]",
    triggerHover: "hover:bg-emerald-500/[0.02] dark:hover:bg-emerald-500/[0.04]",
    icon: "text-emerald-600 dark:text-emerald-400",
    iconContainer:
      "border-emerald-500/25 bg-emerald-500/8 dark:border-emerald-400/35 dark:bg-emerald-500/15",
    rankBadgeTop:
      "border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:border-emerald-400/45 dark:bg-emerald-500/15 dark:text-emerald-400",
    rankBadgeMid:
      "border-emerald-500/30 bg-emerald-500/8 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/10 dark:text-emerald-300",
    rankBadgeHigh:
      "border-emerald-500/25 bg-emerald-500/6 text-foreground dark:border-emerald-400/30 dark:bg-emerald-500/8",
    showMoreButton:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/20",
    categoryBadge:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  top_5_best_seller: {
    containerClosed:
      "border-l-[3px] border-l-sky-500/45 border-border bg-card dark:border-l-sky-400/55",
    containerOpen: "border-border bg-card",
    itemHover: "hover:bg-sky-500/[0.035] dark:hover:bg-sky-500/[0.08]",
    variantLinkHover: "hover:bg-sky-500/[0.06] dark:hover:bg-sky-500/[0.12]",
    triggerHover: "hover:bg-sky-500/[0.02] dark:hover:bg-sky-500/[0.04]",
    icon: "text-sky-600 dark:text-sky-400",
    iconContainer:
      "border-sky-500/25 bg-sky-500/8 dark:border-sky-400/35 dark:bg-sky-500/15",
    rankBadgeTop:
      "border-sky-500/40 bg-sky-500/12 text-sky-600 dark:border-sky-400/45 dark:bg-sky-500/15 dark:text-sky-400",
    rankBadgeMid:
      "border-sky-500/30 bg-sky-500/8 text-sky-800 dark:border-sky-400/35 dark:bg-sky-500/10 dark:text-sky-300",
    rankBadgeHigh:
      "border-sky-500/25 bg-sky-500/6 text-foreground dark:border-sky-400/30 dark:bg-sky-500/8",
    showMoreButton:
      "border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/15 dark:border-sky-400/40 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/20",
    categoryBadge:
      "border-sky-500/35 bg-sky-500/10 text-sky-800 dark:border-sky-400/40 dark:bg-sky-500/15 dark:text-sky-300",
  },
  priorites_salon: {
    containerClosed:
      "border-l-[3px] border-l-violet-500/45 border-border bg-card dark:border-l-violet-400/55",
    containerOpen: "border-border bg-card",
    itemHover: "hover:bg-violet-500/[0.035] dark:hover:bg-violet-500/[0.08]",
    variantLinkHover:
      "hover:bg-violet-500/[0.06] dark:hover:bg-violet-500/[0.12]",
    triggerHover: "hover:bg-violet-500/[0.02] dark:hover:bg-violet-500/[0.04]",
    icon: "text-violet-600 dark:text-violet-400",
    iconContainer:
      "border-violet-500/25 bg-violet-500/8 dark:border-violet-400/35 dark:bg-violet-500/15",
    rankBadgeTop:
      "border-violet-500/40 bg-violet-500/12 text-violet-600 dark:border-violet-400/45 dark:bg-violet-500/15 dark:text-violet-400",
    rankBadgeMid:
      "border-violet-500/30 bg-violet-500/8 text-violet-800 dark:border-violet-400/35 dark:bg-violet-500/10 dark:text-violet-300",
    rankBadgeHigh:
      "border-violet-500/25 bg-violet-500/6 text-foreground dark:border-violet-400/30 dark:bg-violet-500/8",
    showMoreButton:
      "border-violet-500/35 bg-violet-500/10 text-violet-800 hover:bg-violet-500/15 dark:border-violet-400/40 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/20",
    categoryBadge:
      "border-violet-500/35 bg-violet-500/10 text-violet-800 dark:border-violet-400/40 dark:bg-violet-500/15 dark:text-violet-300",
  },
  hors_salon: {
    containerClosed:
      "border-l-[3px] border-l-primary/45 border-border bg-card dark:border-l-primary/55",
    containerOpen: "border-border bg-card",
    itemHover: "hover:bg-primary/[0.035] dark:hover:bg-primary/[0.08]",
    variantLinkHover: "hover:bg-primary/[0.06] dark:hover:bg-primary/[0.12]",
    triggerHover: "hover:bg-primary/[0.02] dark:hover:bg-primary/[0.04]",
    icon: "text-primary",
    iconContainer:
      "border-primary/25 bg-primary/8 dark:border-primary/35 dark:bg-primary/15",
    rankBadgeTop: "border-primary/40 bg-primary/12 text-primary",
    rankBadgeMid: "border-primary/30 bg-primary/8 text-foreground",
    rankBadgeHigh: "border-primary/25 bg-primary/6 text-foreground",
    showMoreButton:
      "border-primary/35 bg-primary/10 text-primary hover:bg-primary/15",
    categoryBadge: "border-primary/35 bg-primary/10 text-primary",
  },
  all_products: {
    containerClosed:
      "border-l-[3px] border-l-slate-500/45 border-border bg-card dark:border-l-slate-400/55",
    containerOpen: "border-border bg-card",
    itemHover: "hover:bg-slate-500/[0.035] dark:hover:bg-slate-500/[0.08]",
    variantLinkHover:
      "hover:bg-slate-500/[0.06] dark:hover:bg-slate-500/[0.12]",
    triggerHover: "hover:bg-slate-500/[0.02] dark:hover:bg-slate-500/[0.04]",
    icon: "text-slate-600 dark:text-slate-400",
    iconContainer:
      "border-slate-500/25 bg-slate-500/8 dark:border-slate-400/35 dark:bg-slate-500/15",
    rankBadgeTop:
      "border-slate-500/40 bg-slate-500/12 text-slate-600 dark:border-slate-400/45 dark:bg-slate-500/15 dark:text-slate-400",
    rankBadgeMid:
      "border-slate-500/30 bg-slate-500/8 text-slate-800 dark:border-slate-400/35 dark:bg-slate-500/10 dark:text-slate-300",
    rankBadgeHigh:
      "border-slate-500/25 bg-slate-500/6 text-foreground dark:border-slate-400/30 dark:bg-slate-500/8",
    showMoreButton:
      "border-slate-500/35 bg-slate-500/10 text-slate-800 hover:bg-slate-500/15 dark:border-slate-400/40 dark:bg-slate-500/15 dark:text-slate-300 dark:hover:bg-slate-500/20",
    categoryBadge:
      "border-slate-500/35 bg-slate-500/10 text-slate-800 dark:border-slate-400/40 dark:bg-slate-500/15 dark:text-slate-300",
  },
};

function vasBasketSubsectionSurfaceKey(sectionKey: string): string | null {
  const logicKey = normalizeRecommendationLogicKey(sectionKey);
  if (logicKey in VAS_BASKET_SUBSECTION_SURFACES) {
    return logicKey;
  }
  return null;
}

function vasBasketSubsectionSurface(sectionKey: string): VasSectionSurface | null {
  const key = vasBasketSubsectionSurfaceKey(sectionKey);
  if (!key) {
    return null;
  }
  return VAS_BASKET_SUBSECTION_SURFACES[key] ?? null;
}

export function recommendationSectionSurfaceClassName(
  sectionKey: string,
  options?: { open?: boolean },
): string | null {
  const surface = vasBasketSubsectionSurface(sectionKey);
  if (!surface) {
    return null;
  }
  return options?.open ? surface.containerOpen : surface.containerClosed;
}

export function recommendationSectionTriggerHoverClassName(
  sectionKey: string,
): string | null {
  return vasBasketSubsectionSurface(sectionKey)?.triggerHover ?? null;
}

export function recommendationSectionItemHoverClassName(
  sectionKey: string,
): string | null {
  return vasBasketSubsectionSurface(sectionKey)?.itemHover ?? null;
}

export function recommendationSectionVariantLinkHoverClassName(
  sectionKey: string,
): string | null {
  return vasBasketSubsectionSurface(sectionKey)?.variantLinkHover ?? null;
}

export function recommendationSectionRankBadgeClassName(
  sectionKey: string,
  rank: number,
): string | null {
  const surface = vasBasketSubsectionSurface(sectionKey);
  if (!surface) {
    return null;
  }
  if (rank <= 1) {
    return surface.rankBadgeTop;
  }
  if (rank <= 3) {
    return surface.rankBadgeMid;
  }
  if (rank <= 10) {
    return surface.rankBadgeHigh;
  }
  return null;
}

export function recommendationSectionShowMoreButtonClassName(
  sectionKey: string,
): string | null {
  return vasBasketSubsectionSurface(sectionKey)?.showMoreButton ?? null;
}

export function recommendationSectionCategoryBadgeClassName(
  sectionKey: string,
): string | null {
  return vasBasketSubsectionSurface(sectionKey)?.categoryBadge ?? null;
}

const VAS_BASKET_PILL_STYLES: Record<
  string,
  { active: string; idle: string }
> = {
  achat_historique: {
    active:
      "border-emerald-500/45 bg-emerald-500/15 text-emerald-800 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-300",
    idle:
      "border-emerald-500/30 bg-emerald-500/8 text-emerald-700 hover:border-emerald-500/40 hover:bg-emerald-500/12 dark:border-emerald-400/35 dark:bg-emerald-500/10 dark:text-emerald-400",
  },
  top_5_best_seller: {
    active:
      "border-sky-500/45 bg-sky-500/15 text-sky-800 dark:border-sky-400/50 dark:bg-sky-500/20 dark:text-sky-300",
    idle:
      "border-sky-500/30 bg-sky-500/8 text-sky-700 hover:border-sky-500/40 hover:bg-sky-500/12 dark:border-sky-400/35 dark:bg-sky-500/10 dark:text-sky-400",
  },
  priorites_salon: {
    active:
      "border-violet-500/45 bg-violet-500/15 text-violet-800 dark:border-violet-400/50 dark:bg-violet-500/20 dark:text-violet-300",
    idle:
      "border-violet-500/30 bg-violet-500/8 text-violet-700 hover:border-violet-500/40 hover:bg-violet-500/12 dark:border-violet-400/35 dark:bg-violet-500/10 dark:text-violet-400",
  },
  hors_salon: {
    active: "border-primary/45 bg-primary/15 text-primary",
    idle:
      "border-primary/30 bg-primary/8 text-primary/90 hover:border-primary/40 hover:bg-primary/12",
  },
  all_products: {
    active:
      "border-slate-500/45 bg-slate-500/15 text-slate-800 dark:border-slate-400/50 dark:bg-slate-500/20 dark:text-slate-300",
    idle:
      "border-slate-500/30 bg-slate-500/8 text-slate-700 hover:border-slate-500/40 hover:bg-slate-500/12 dark:border-slate-400/35 dark:bg-slate-500/10 dark:text-slate-400",
  },
};

/** Styles des pills d’ancrage « Composer le panier VAS » (vert / bleu / violet / rose). */
export function recommendationSectionPillClassName(
  sectionKey: string,
  active: boolean,
): string {
  const key = vasBasketSubsectionSurfaceKey(sectionKey);
  const styles = key ? VAS_BASKET_PILL_STYLES[key] : null;
  if (!styles) {
    return active
      ? "border-primary/45 bg-primary/15 text-primary"
      : "border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-primary/5 hover:text-foreground";
  }
  return active ? styles.active : styles.idle;
}

/** Trait d’accent sous les titres de section principaux (sans fond d’icône). */
export function recommendationSectionAccentBorderClassName(
  sectionKey: string,
): string {
  switch (sectionKey) {
    case EXHIBITOR_ABOUT_SECTION_KEY:
      return "border-primary";
    case EXHIBITOR_PERFORMANCE_SECTION_KEY:
      return "border-teal-600 dark:border-teal-400";
    case VAS_BASKET_COMPOSER_SECTION_KEY:
      return "border-violet-600 dark:border-violet-400";
    default:
      return "border-primary";
  }
}

/** Couleur d’icône alignée sur le trait d’accent de la section. */
export function recommendationSectionAccentIconClassName(
  sectionKey: string,
): string {
  switch (sectionKey) {
    case EXHIBITOR_ABOUT_SECTION_KEY:
      return "text-primary";
    case EXHIBITOR_PERFORMANCE_SECTION_KEY:
      return "text-teal-600 dark:text-teal-400";
    case VAS_BASKET_COMPOSER_SECTION_KEY:
      return "text-violet-600 dark:text-violet-400";
    default:
      return recommendationSectionIconClassName(sectionKey);
  }
}

export function recommendationSectionIconClassName(sectionKey: string): string {
  const surface = vasBasketSubsectionSurface(sectionKey);
  if (surface) {
    return surface.icon;
  }
  if (
    sectionKey === PARTICIPATION_OBJECTIVE_SECTION_KEY ||
    sectionKey === VAS_BASKET_COMPOSER_SECTION_KEY ||
    sectionKey === EXHIBITOR_ABOUT_SECTION_KEY ||
    sectionKey === EXHIBITOR_PERFORMANCE_SECTION_KEY
  ) {
    return "text-primary";
  }
  if (
    sectionKey === SALES_AID_SECTION_KEY ||
    sectionKey === SALES_AID_PRIORITY_SECTION_KEY ||
    sectionKey === SALES_AID_NEWS_SECTION_KEY ||
    sectionKey === SALES_AID_SILMO_SECTION_KEY
  ) {
    return "text-primary";
  }
  return "text-muted-foreground";
}

export function recommendationSectionIconContainerClassName(
  sectionKey: string,
): string {
  const surface = vasBasketSubsectionSurface(sectionKey);
  if (surface) {
    return surface.iconContainer;
  }
  if (sectionKey === PARTICIPATION_OBJECTIVE_SECTION_KEY) {
    return "border-transparent bg-transparent shadow-none";
  }
  if (
    sectionKey === VAS_BASKET_COMPOSER_SECTION_KEY ||
    sectionKey === EXHIBITOR_ABOUT_SECTION_KEY ||
    sectionKey === EXHIBITOR_PERFORMANCE_SECTION_KEY ||
    sectionKey === SALES_AID_SECTION_KEY ||
    sectionKey === SALES_AID_PRIORITY_SECTION_KEY ||
    sectionKey === SALES_AID_NEWS_SECTION_KEY ||
    sectionKey === SALES_AID_SILMO_SECTION_KEY
  ) {
    return "border-primary/25 bg-primary/10";
  }
  return "border-border bg-muted/50";
}
