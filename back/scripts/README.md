# back/scripts/

Scripts d'exploitation (CLI `tsx`) du backend : import/export de données,
génération de catalogue, et gestion des tâches Salesforce. Lancés via les scripts
npm du `back` (ou depuis la racine du monorepo). Tous lisent leur configuration
dans `back/.env`.

> Sous-dossiers : `csv/` (schémas Zod + helpers de parsing CSV), `lib/` (logique
> réutilisable des scripts : catalogue, profils, backups, génération reco…).

## Import & données

| Commande npm | Script | Rôle |
|--------------|--------|------|
| `data:import` | `import-data.ts` | Import complet (catalogue, exposants, groupes, recommandations, prédictions code marketing). « Generation-aware » : prend la dernière génération `vas_recommender`. Flags ciblés (`--catalog`, `--exhibitors`, `--code-marketing-predictions`, `--with-bootstrap`…). |
| `data:reco` | `reco-generate-and-import.ts` | Déclenche le moteur `vas_recommender`, attend la génération, puis lance `data:import` en injectant les chemins reco/prio/catalogue. |
| `data:import-groups` | `import-product-groups.ts` | Import groupes depuis caches session `data/input/sessions/<slug>/groups/` (fallback déprécié : `recommendations.csv`). |
| `data:create-session` | `create-session.ts` | Crée une `ExpoSession` puis provisionne taxonomy + groupes (datalake). |
| `data:provision-session` | `provision-session.ts` | Provisioning sur session existante (`--steps`, `--taxonomy-only`, `--mock`/`--force`). |
| `data:refresh-prompts` | `refresh-default-prompts.ts` | Réaligne le contenu des prompts **par défaut** de chaque salon sur les templates versionnés (`data/input/prompts/`, repli `back/prompts/`). Ne touche pas aux versions personnalisées. |
| `data:import-vas-analysis` | `import-vas-analysis-csv.ts` | Importe les CSV d'analyses VAS (`docs/analyses/`). |
| `data:refresh-exhibitor-search` | `refresh-exhibitor-search.ts` | Reconstruit l'index de recherche exposants. |

## Export / réimport (backups)

| Commande npm | Script | Rôle |
|--------------|--------|------|
| `data:export-prompts` / `data:import-prompts` | `export-prompts.ts` / `import-prompts.ts` | Sauvegarde / restauration des templates de prompt. |
| `data:export-attachments` / `data:import-attachments` | `export-attachments.ts` / `import-attachments.ts` | Sauvegarde / restauration des pièces jointes LLM. |
| `data:export-action-plans` / `data:import-action-plans` | `export-action-plans.ts` / `import-action-plans.ts` | Sauvegarde / restauration des plans d'action commerciaux. |

## Salesforce

| Commande npm | Script | Rôle |
|--------------|--------|------|
| `task:update-sf` | `update-sf-tasks.ts` | Cycle de vie complet des tâches SF (création/MAJ selon les recommandations). Voir [`knowledge/salesforce-tasks-lifecycle.md`](../../knowledge/salesforce-tasks-lifecycle.md). Flags `--dry-run`, `"<NOM EXPOSANT>"`. |
| `task:reassign-owners` | `sf-reassign-task-owners.ts` | Réattribue l'`OwnerId` des tâches SF existantes selon la règle propriétaire/régie (issue #60). Dry-run par défaut, `--apply` pour écrire, `--session <id>`, `--csv <fichier>`, `--include-sync-disabled`, `--revert-from <csv>` (annulation). Voir [`knowledge/sf-task-owner-reassign.md`](../../knowledge/sf-task-owner-reassign.md). |
| `task:backfill-catalogue` | `sf-backfill-catalogue-vas.ts` | Ponctuel : réaligne le champ `Catalogue_VAS__c` des tâches existantes sur l'identifiant exposant courant. |
| `sf-report` | `sf-sync-report.ts` | Rapport a posteriori des synchros de tâches (action par exposant, diff, payload, motif de skip). Utilisé par `audit-sf` de la cli-admin. |
| `repl` | `repl.ts` | REPL Node avec Prisma connecté et des helpers pour le rapport de synchro SF. |
| `task:create-rich` | `create-rich-task.ts` | Crée une tâche SF « riche » pour un exposant. |
| `task:create` / `read` / `edit` / `rm` | `salesforce-task.ts <action>` | CRUD bas niveau d'une tâche SF (tests/diagnostic). |

## Utilitaire

| Commande npm / script | Rôle |
|--------|------|
| `azure:sql` (`azure-sql-exec.ts`) | Exécute une requête ad hoc contre le datalake Azure SQL (diagnostic). |
| `sf-query.ts` | Requête SOQL ad hoc (diagnostic Salesforce). |
| `sf-delete-tasks-by-id.ts` | Supprime des tâches SF à partir d'une liste d'ids fournie (`--ids`), et rien d'autre. Destructif. |

## Diagnostic Brief 2 (lancés avec `npx tsx` depuis `back/`)

Scripts de mise au point du pipeline de veille web du Brief 2, sans front et pour la
plupart sans base. Voir [`knowledge/brief2-news-pipeline.md`](../../knowledge/brief2-news-pipeline.md)
et [`knowledge/brief2-analyses/`](../../knowledge/brief2-analyses/README.md).

| Script | Rôle |
|--------|------|
| `test-brief2-pipeline.ts` | Rejoue recherche → vérification → rédaction pour un exposant et affiche chaque étape. |
| `batch-brief2-pipeline.ts` | Même chose en lot, liste les articles retenus par compte. |
| `diagnose-brief2-funnel.ts` | Entonnoir article par article : où et pourquoi chaque article est écarté. |
| `compare-brief2-tiers.ts` | A/B du jugement de pertinence entre modèles. |
| `run-sector-discovery.ts`, `probe-sector-recall.ts` | Découverte et apport des sources sectorielles. |
| `diagnose-*.ts`, `compare-*tavily*.ts`, `compare-pipeline-tavily-linkup.ts` | Diagnostics ciblés recherche / vérification, comparaison Tavily vs Linkup. |
