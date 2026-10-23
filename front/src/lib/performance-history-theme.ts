/** Accent vert (emerald) pour la sous-section Historique de Performance. */

export const performanceCurrentEditionIconClassName =
  "text-teal-600 dark:text-teal-400";

export const performanceHistoryIconClassName =
  "text-emerald-600 dark:text-emerald-400";

export const performanceHistoryTabsListClassName =
  "bg-emerald-500/10 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300";

export const performanceHistoryTabTriggerClassName =
  "data-[state=active]:bg-emerald-600 data-[state=active]:text-white data-[state=active]:shadow-sm dark:data-[state=active]:bg-emerald-500 dark:data-[state=active]:text-emerald-950";

export const performanceHistoryTagClassName =
  "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300";

export const performanceHistoryChartColors = {
  // Ambre, volontairement à l'opposé du vert "CA non-VAS" sur le cercle chromatique :
  // un CA VAS marginal (segment de quelques px, cf. MIN_VAS_SEGMENT_PX) doit rester
  // repérable même quand il est visuellement écrasé par le CA non-VAS.
  vas: "#f59e0b",
  nonVas: "#059669",
  surface: "#6366f1",
} as const;
