# Analyses Brief 2 — diagnostic Rétromobile 2027 (2026-06-30)

Rapports détaillés produits lors du chantier « sources sectorielles + robustesse » du Brief 2.
Ils tracent, **article par article**, ce que le système a trouvé et **pourquoi chaque article
est accepté ou écarté** (à chaque étape : recherche → vérification → pertinence).

Contexte et synthèse non technique : [`../brief2-guide-pertinence-pm.md`](../brief2-guide-pertinence-pm.md).
Documentation technique du pipeline : [`../brief2-news-pipeline.md`](../brief2-news-pipeline.md) (§13).

> Ce sont des **instantanés de run** (Tavily + Mistral, non déterministes). Ils sont versionnés
> ici comme référence d'audit ; on peut les régénérer via les scripts `back/scripts/diagnose-brief2-funnel.ts`,
> `run-sector-discovery.ts`, `probe-sector-recall.ts`, `compare-brief2-tiers.ts`.

## Fichiers

| Fichier | Ce qu'il contient |
|---|---|
| [`funnel-retromobile-baseline.md`](funnel-retromobile-baseline.md) | Entonnoir **sans presse spécialisée** (config de départ). Contient une section **« Lecture : pourquoi le système est si restrictif »** + le détail par compte (raison de rejet de chaque article). C'est le meilleur point d'entrée pour comprendre la sélectivité. |
| [`funnel-retromobile-final.md`](funnel-retromobile-final.md) | Entonnoir **avec les 7 sources sectorielles + tous les correctifs** (chunking, filtre PDF, dates durcies). Montre l'apport des sources (ex. TOYOTA FRANCE passe de 0 à 3). |
| [`comparaison-modele-medium-vs-large.md`](comparaison-modele-medium-vs-large.md) | A/B du jugement de pertinence **MEDIUM vs LARGE** sur les mêmes articles vérifiés (pourquoi LARGE n'est pas un gain net). |
| [`retromobile-sector-domains.json`](retromobile-sector-domains.json) | Les 7 domaines de presse spécialisée découverts automatiquement pour Rétromobile. |

## Comment lire un rapport d'entonnoir

Chaque compte affiche : `bruts → uniques → vérifiés → pertinents → retenus`, puis la liste des
articles. Pour chacun :
- `✅ verify OK` = a passé la vérification (joignable + date réelle < 365 j + nom présent) ;
- `❌ REJET verify — …` = écarté en vérification, avec la cause (pas de date, page injoignable, trop vieux, nom absent, PDF…) ;
- `⭐ RETENU` / `❌ REJET relevance — …` = décision finale de l'IA (parle vraiment de l'exposant ? signal actionnable ?), avec le verdict (`about` / `actionable` / `confiance`).
