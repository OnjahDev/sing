# État de prospection dans le catalogue comptes — câblage back → front

> Statut : **donnée réelle câblée de bout en bout** (pipeline → CSV → Prisma → GraphQL →
> front). Restent trois dépendances externes, hors code, listées en bas : application de
> la migration (équipe DB), élargissement du périmètre prospects dans le pipeline (impact
> reco), et exposition SF du champ « Surface demandée ».

## Contexte

La « page compte » = catalogue `/exhibitors` (`ExhibitorsPrioritizedAccountsSection`
→ `ExhibitorsPrioritizedAccountsTable` → `PrioritizedAccountsTable`). Demande :

1. Colonne **État de prospection** (badge couleur selon statut).
2. Colonne **Surface** : afficher `X m² demandé` quand la valeur est la surface
   *demandée* remontée de SF (cas prospect, pas encore de vente confirmée).
3. **CA hors VAS** : afficher `à confirmer` pour un prospect.
4. Filtres **Tout / Prospects / Inscrits** au-dessus du tableau.

## Données : état réel SF, valeur par compte câblée

- L'`Etat de prospection` SF (vue `[dwh].[mvp_ai_vas_prospection]`) transite déjà jusqu'à
  `exposants_cible.csv` (via le `SELECT *` du pipeline) ; le back le lit désormais.
- Le champ SF **`Surface demandée`** n'est **pas encore exposé** par Salesforce → absent du
  lake aujourd'hui. La chaîne est nullable de bout en bout (dégradation gracieuse).
- **Limite périmètre** : le pipeline ne garde que
  `STATUS_EXPOSANTS_CIBLES = ["Inscrit enregistré"]` au build de `exposants_cible.csv`.
  → **tant que ce filtre n'est pas élargi, le catalogue ne contient que des inscrits**, donc
  tous les comptes ressortent `INSCRIT_ENREGISTRE` et l'onglet Prospects est vide. C'est
  attendu, pas un bug.

## Ce qui est livré (câblage réel)

### Pipeline Python `vas_recommender`
- `extract.py` : garantit les colonnes du contrat (`Etat de prospection`, `Surface demandée`)
  dans `exposants_cible.csv` — vides si absentes du lake (dégradation gracieuse).

### Backend NestJS / Prisma
- `schema.prisma` : enum `ProspectionState` (8 valeurs) + `Exhibitor.prospectionState`
  (nullable) et `Exhibitor.requestedSurfaceSqm` (`Decimal?`, nullable).
- Migration **écrite mais NON exécutée** :
  `prisma/migrations/20260617120000_exhibitor_prospection_state/` → application = équipe DB.
- Import : `exposants-cible-csv-row.schema.ts` (colonnes optionnelles) +
  `exhibitors-cible-import.ts` (`prospectionStateFromCsv` map libellés FR → enum,
  `parseOptionalDecimal` pour la surface, écriture dans l'upsert).

### GraphQL
- `schema.graphql` : `ProspectionState`, `ProspectScope`, `Exhibitor.prospectionState`,
  `Exhibitor.requestedSurfaceSqm`, filtre `ExhibitorPrioritizedFilter.prospectScope`.
- `exhibitor-field.resolver.ts` : `requestedSurfaceSqm` (Decimal→String) ; `prospectionState`
  résolu par défaut. Filtre serveur : `buildProspectScopeFilterSql` (exhibitor-prio-sql-list.ts).
- Opération `VasExhibitors` + codegen (`back/src/generated`, `graphql/src/generated`) régénérés.

### Frontend
- `front/src/lib/prospection-state.ts` (ex-`-mock`) : vocabulaire + helpers, type
  `ProspectionState` réutilisé du package GraphQL. Plus aucun mock.
- `prioritized-accounts-table.tsx` : badge + `X m² demandé` + `à confirmer` depuis les vrais
  champs, affichage défensif si null.
- Filtre Tout/Prospects/Inscrits **passé serveur** (`prospectScope`), pagination correcte.

## Dépendances restantes (hors code)

1. **Migration DB** : faire appliquer `20260617120000_exhibitor_prospection_state` par
   l'équipe DB (on n'exécute jamais les migrations nous-mêmes).
2. **Périmètre prospects (pipeline)** : élargir `STATUS_EXPOSANTS_CIBLES` (config.py) — ou
   introduire un périmètre catalogue distinct du périmètre reco — pour faire **entrer les
   prospects**. ⚠️ Décision métier/data : élargir globalement ferait aussi entrer les prospects
   dans le moteur de recommandation VAS (a priori non souhaité). À trancher + relancer le
   pipeline sur le lake (non testable en local, accès datalake requis).
3. **`Surface demandée` côté SF** : demande faite au client ; une fois la colonne exposée
   dans la vue, elle remontera automatiquement (déjà câblée, nullable d'ici là).
