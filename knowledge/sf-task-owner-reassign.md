# Propriétaire des tâches Salesforce VAS et réattribution (issue #60)

## La règle

La tâche « VAS — Produits recommandés » est attribuée (`OwnerId`) selon le
propriétaire de l'opportunité Salesforce :

| Propriétaire de l'opportunité | Secondaire | Tâche attribuée à |
|---|---|---|
| Commercial Comexposium (`@comexposium.com`) | renseigné ou non | le propriétaire |
| Régie (toute autre adresse : Promosalons, Saloni Francesi, IEC…) | commercial Comexposium | le secondaire (règle #30) |
| Régie | aucun | la régie elle-même |

Le flag `Exhibitor.managedByAgency` (badge « Géré par régie / agent » de la fiche
exposant) vaut `isAgencyCommercialEmail(owner)` : vrai seulement si le propriétaire
est une régie. Il est recalculé à chaque import des exposants
(`resolveExhibitorSalesAssignment`, `back/src/lib/salesperson-upsert.ts`). La règle
d'attribution vit dans `resolveSalesforceTaskOwnerEmail`
(`back/src/lib/exhibitor-salesforce-owner.ts`).

Avant #60, le flag passait à vrai dès qu'un secondaire existait : sur un compte
Comexposium avec secondaire, la tâche partait au secondaire. Audit prod du
20/10/2026 : aucune régie n'a d'adresse `@comexposium.com`, la règle par domaine
suffit.

## Pourquoi un script

`OwnerId` n'est écrit qu'à la création de la tâche. La synchro de cycle de vie
(`sf-tasks.service.ts`) ne le met jamais à jour. Corriger le flag ne corrige donc
que les tâches futures : les tâches existantes se réattribuent avec
`npm run task:reassign-owners` (`back/scripts/sf-reassign-task-owners.ts`).

Ce que fait le script :

- périmètre : les salons actifs (`isActive`), ou un seul avec `--session <id>` ;
  les salons dont la synchro Salesforce est désactivée (`sfTaskSyncEnabled`) sont
  ignorés sauf `--include-sync-disabled` ;
- pour chaque `TacheSF` (hors ids de dry-run `00TDRYRUN_*`), il calcule le
  propriétaire attendu (règle actuelle) et celui de l'ancienne règle ; seules les
  tâches où les deux diffèrent sont contrôlées dans Salesforce. Le propriétaire
  attendu se déduit du domaine de l'e-mail du propriétaire de l'opportunité, pas
  du flag stocké : un compte sorti du fichier d'import garde son ancien flag en
  base, et sa tâche doit être corrigée aussi ;
- il lit l'`OwnerId` actuel de la tâche (SOQL par lots de 200) et résout l'id
  Salesforce du propriétaire attendu comme à la création (datalake, puis SOQL
  `User` actif) ;
- **il ne déplace une tâche que si son propriétaire actuel est encore celui de
  l'ancienne règle**. Une tâche réattribuée à la main dans Salesforce est listée
  (`skipped_owner_changed`) mais pas touchée ;
- **dry-run par défaut** : aucune écriture. `--apply` écrit `OwnerId` et rien
  d'autre, par lots de 200 (`composite/sobjects`, `allOrNone=false`). Un rejet ou
  un lot en échec est noté sur les lignes concernées et le run continue ;
- l'écriture passe par la garde `SF_TASK_SYNC_DRY_RUN` : refusée depuis staging ;
- les tâches multi-opportunités (#5) sont hors périmètre (une seule `TacheSF` par
  exposant sur `dev`).

### Rapport CSV

Le CSV (`--csv <fichier>`, sinon `sf-task-owner-reassign-<date>.csv` dans le
dossier courant) liste les écarts, c'est la liste à partager. Le fichier est créé
au démarrage : un chemin non inscriptible arrête le script avant toute lecture ou
écriture Salesforce. Colonnes :

`session, compte, sfAccountId, sfTaskId, ancienOwnerEmail, ancienOwnerNom,
ancienOwnerId, nouvelOwnerEmail, nouvelOwnerId, statut, detail`

| Statut | Sens |
|---|---|
| `to_update` | à réattribuer (dry-run) |
| `updated` | réattribuée (`--apply`) |
| `error` | lecture ou écriture Salesforce en échec, voir `detail` |
| `skipped_owner_changed` | propriétaire modifié à la main dans Salesforce, laissé tel quel |
| `owner_unresolved` | aucun utilisateur Salesforce actif pour l'email attendu |
| `task_not_found` | tâche absente de Salesforce |

Les tâches déjà sur le bon propriétaire (`already_ok`) ne figurent que dans le
résumé JSON. Les cellules qui commencent par `=`, `+`, `-` ou `@` sont préfixées
d'une apostrophe pour ne pas s'exécuter comme formule dans Excel.

## Ordre d'exécution

1. Déployer le correctif #60 (Xavier).
2. Ré-importer les exposants du salon pour recalculer le flag, donc le badge
   « régie » de la fiche : `npm run data:import -- --exhibitors` (salon visé par
   `COMEXPOSIUM_CURRENT_SESSION`). La réattribution n'en dépend pas ; le script
   signale seulement les salons qui ont encore des comptes Comexposium marqués
   régie.
3. Dry-run, dans le conteneur `back` de prod :
   ```bash
   docker compose exec -T back npm run task:reassign-owners -- --session sia-2027 --csv /tmp/reassign-sia-2027-dry.csv
   ```
   Sans `--session` : tous les salons actifs avec synchro activée.
4. Contrôler le CSV : volumes par salon, quelques comptes connus (INTERBEV sur
   SIA 2027), lignes `skipped_owner_changed`, `owner_unresolved` et `error`.
5. Appliquer :
   ```bash
   docker compose exec -T back npm run task:reassign-owners -- --session sia-2027 --apply --csv /tmp/reassign-sia-2027.csv
   ```
   Code de sortie 1 si au moins une ligne est en `error`. Relancer est sans
   risque : les tâches déjà corrigées ressortent en `already_ok`.
6. Récupérer le CSV (`docker compose cp back:/tmp/reassign-sia-2027.csv .`) et
   le partager avec Emma de Saint Denis.

## Retour arrière (`--revert-from`)

Pour annuler un `--apply`, on rejoue son rapport CSV :

```bash
# Simulation : relit Salesforce, n'écrit rien
docker exec -i comexposium-vas-back npm run task:reassign-owners -- --revert-from /tmp/reassign-sia-2027.csv --csv /tmp/revert-sia-2027-dry.csv
# Application
docker exec -i comexposium-vas-back npm run task:reassign-owners -- --revert-from /tmp/reassign-sia-2027.csv --apply --csv /tmp/revert-sia-2027.csv
```

- seules les lignes `updated` du rapport sont reprises : chaque tâche revient à son
  ancien propriétaire (`ancienOwnerId`), avec les identifiants Salesforce du rapport,
  sans nouvelle résolution ;
- une tâche n'est remise que si elle est **encore** chez le propriétaire posé par
  l'apply : une tâche réattribuée à la main depuis ressort en `skipped_owner_changed`
  et n'est pas touchée ;
- même mécanique que la réattribution (lots de 200, erreurs isolées, `OwnerId` seul,
  garde `SF_TASK_SYNC_DRY_RUN`) ; aucun accès à la base de l'app ;
- `--csv` doit viser un autre fichier que le rapport rejoué ; `--session` et
  `--include-sync-disabled` sont refusés dans ce mode ;
- **garder le CSV de chaque `--apply`** (`docker compose cp` / `docker cp`) : c'est la
  seule source du retour arrière.
