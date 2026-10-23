# Prédictions code marketing (`prediction_codemarketing.csv`)

## Rôle

Avant SILMO 2024, la colonne `[Code marketing]` du datalake `[dwh].[mvp_ai_vas_ventes]` est souvent vide. Sans enrichissement, tout le CA historique est classé « hors VAS » dans le graphe **Performances passées** (fiche exposant).

Le fichier `data/input/prediction_codemarketing.csv` mappe `nom_produit` → `code_marketing` (prédiction ML, cross-salon). La logique est alignée sur l'enrichissement `code_marketing_enriched` du moteur `vas_recommender/` (issu du notebook de recherche `datascience/notebook.ipynb`, conservé).

## Priorité de classification (depuis 2026-07-03)

Python **et** backend appliquent désormais la même règle, en 3 niveaux :

1. **Code marketing brut** de la ligne de vente (`[Code marketing]` du lake), s'il est renseigné.
2. **Référentiel produit du salon** (`dwh.mvp_ai_vas_produit`, scopé aux sessions du salon selon `dwh.dim_salon_v2`, toutes éditions, cf. [historique-salon-dim-salon-v2.md](historique-salon-dim-salon-v2.md)). Fait autorité, y compris quand il classe explicitement un produit hors VAS via un code marketing vide.
3. **Prédiction cross-salon** (ce CSV), en dernier recours, **uniquement pour les produits absents du référentiel** du salon cible.

Ce garde-fou (niveau 2 avant le 3) a été introduit suite à une régression réelle : FISKENS / RETROMOBILE 2026 affichait un CA VAS N-1 négatif car le mapping cross-salon prédisait un code VAS (`VOPEM01`/`VCPPP01`) pour des libellés génériques (« Remise m² », « 3 faces ») que le référentiel produit de Rétromobile liste pourtant avec un code marketing vide. Sans le niveau 2, un même problème plus large affectait aussi le calcul du CA VAS N-1 de comptes n'ayant aucun rapport avec FISKENS (ex. CHRISTIE'S FRANCE SNC / RETROMOBILE, ~200 k€ de lignes logistiques — stand, électricité, connexion internet, rétrocession CA — classées à tort en VAS par la seule prédiction cross-salon).

- Implémentation Python : `vas_recommender/vas_recommender/extract.py::enrich_code_marketing()`.
- Implémentation backend : `back/src/graphql-api/marketing-code-prediction.sql.ts` (`enrichedMarketingCodeExpr()` + `MARKETING_CODE_PREDICTION_CTE`, paramètre `@salonSessionsJson` fourni par `SalonSessionLabelsService`, même référentiel que `vas_recommender.datalake.QUERY_SALON_SESSION_LABELS`).

## Import

```bash
npm run data:import -- --code-marketing-predictions
```

Inclus par défaut dans un run **complet sans flag de scope** (`npm run data:import` seul, ou `--all`). **Exclu de tout run ciblé** (ex. `--exhibitors --reco-produits`) sauf ajout explicite de `--code-marketing-predictions` — c'est ce qui a laissé la table Postgres `marketing_code_predictions` figée à 202 lignes (import manuel unique du 2026-06-02, méthode `openrouter_llm_v2`) pendant que les ré-imports ciblés routiniers (exhibitants, reco-produits) ne la retouchaient jamais.

Le chemin lu était auparavant `getSessionRecommenderInputDir(session)/prediction_codemarketing.csv` — un chemin **par session, jamais peuplé en pratique** (`session_provision.py` peut le générer mais ne l'a fait pour aucune session sur staging). Corrigé le 2026-07-03 : le script lit maintenant `getDataInputDir()/prediction_codemarketing.csv`, le même fichier **global** que lit par défaut le moteur Python (`vas_recommender.config.codemarketing_csv`, ~3300 lignes sur staging).

## Usage runtime

Toutes les requêtes VAS/non-VAS du backend passent maintenant par `enrichedMarketingCodeExpr()` / `MARKETING_CODE_PREDICTION_CTE` :

- `ExhibitorAzureService.listSessionRollupsPaged` — graphe et tableau « Historique des sessions »
- `ExhibitorAzureService.listSessionLineItemsPaged` — détail produits par session
- `ExhibitorAzureService.getFinancialProfile` — badge budget (`NTILE`), `hasHistoricalVasPurchase`
- `ExhibitorAzureService.getCurrentEditionNonVas` — carte « Édition en cours »

(Avant le 2026-07-03, seules les deux premières méthodes utilisaient la prédiction ; les deux dernières restaient sur le `[Code marketing]` brut du lake sans aucun fallback — troisième implémentation divergente, maintenant alignée.)

## ⚠️ Limite architecturale connue : pas une vraie source unique

Le moteur Python (alimente `ExhibitorPrio.caVas`/`caVasPrec` → Carte d'identité + Brief 1, calcul batch) et le backend TS (ci-dessus, requêtes live) encodent la **même règle** mais restent **deux implémentations séparées, dans deux langages, sur deux runtimes**. Rien ne garantit qu'elles ne redivergent pas si l'une est modifiée sans l'autre.

Options évaluées pour une vraie source de code unique (discussion du 2026-07-03) :

- **Vue SQL partagée dans le datalake** (les deux liraient une colonne déjà enrichie) → **impossible** : l'accès Azure SQL (`cxpm-datalake.database.windows.net` / `LakeHouseProd`) est en lecture seule pour l'app, aucun droit DDL.
- **Python devient l'unique calculateur, persiste le résultat dans Postgres, le backend ne fait plus que lire** → vraie source unique de code, mais perte de fraîcheur : les données actuellement live (requêtées à la seconde par le backend) deviendraient figées à la dernière génération reco (cron quotidien 5h UTC + bouton admin), y compris pour l'édition en cours. Chantier plus lourd (nouvelle table/migration Postgres, réécriture des 4 méthodes backend, pagination du détail des lignes à revoir). **Non fait — décision produit en attente** : est-ce que la fraîcheur live de l'édition en cours importe pour un commercial en salon ?

Contexte de la découverte : compte CHRISTIE'S FRANCE SNC / RETROMOBILE 2027, CA VAS N-1 affiché à 214 471 € (Carte ID/Brief 1) vs 174 968 € (graphique), alors que la vraie valeur (référentiel salon faisant autorité) est ~10 350 €. Le CA total concordait déjà des deux côtés (911 289 €) — seule la répartition VAS/non-VAS divergeait. Fix livré par la branche `worktree-unify-vas-marketing-code-source`, mergée dans `dev`.

## Mise à jour

Quand un nouveau CSV est fourni : placer le fichier dans `data/input/`, relancer l'import ciblé — **ne pas oublier `--code-marketing-predictions`**, absent des flags par défaut d'un run ciblé. Le cache serveur (`MarketingCodePredictionService`, TTL 5 min) se vide au redémarrage du back ou après 5 minutes.
