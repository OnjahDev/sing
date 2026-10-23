# Cycle de vie des tâches Salesforce (VAS)

## Logique de cycle de vie

Déclenchée par `updateSFTasksLifecycle`, soit via la CLI `task:update-sf`, soit
**automatiquement après chaque recalcul des scores** : à la fin d'un import de
recommandations réussi, `RecoJobService` appelle `SfTaskAutoSyncService.syncForLatestGeneration()`
(isolé — un échec Salesforce ne fait pas basculer le `RecoJob` en erreur). Pour chaque exposant éligible (scores dans la dernière génération + email commercial assigné), le service compare les **champs VAS numériques écrits sur la tâche** (`Score__c`, `Potentiel_VAS__c`, `CA_VAS_Y__c`, `CA_VAS_Y_1__c`, dérivés de `ExhibitorPrio`) aux dernières valeurs **persistées sur `TacheSF`** (`lastVasScore`, `lastVasPotentiel`, `lastVasCaY`, `lastVasCaYMinus1`).

```mermaid
flowchart TD
    Start([Exposant éligible]) --> Email{email commercial<br/>assigné ?}
    Email -->|non| SkipEmail[skipped]
    Email -->|oui| Load[Calculer champs VAS courants<br/>depuis ExhibitorPrio]
    Load --> Sync[Si TacheSF réelle :<br/>lire Statut_VAS__c → maj TacheSF.status]
    Sync --> Branch{TacheSF<br/>en base ?}

    Branch -->|non| EmptyCur{reco courante<br/>non vide ?}
    EmptyCur -->|non| SkipEmpty[skipped]
    EmptyCur -->|oui| Create[created : Task SF + TacheSF + lastVas*]

    Branch -->|oui| Promote{00TDRYRUN_* + vasFieldsChanged<br/>+ reco non vide ?}
    Promote -->|oui, hors dry-run| Promoted[updated : promotion SF réelle]
    Promote -->|non| VasStatus{Statut_VAS__c<br/>Refus / Désisté ?}
    VasStatus -->|oui| SkipStatus[skipped : statut VAS terminal]
    VasStatus -->|non| VasCmp{champs VAS écrits<br/>changés ?}
    VasCmp -->|non| Unchanged[unchanged]
    VasCmp -->|oui| EmptyCur2{reco courante<br/>non vide ?}
    EmptyCur2 -->|non| SkipEmpty2[skipped]
    EmptyCur2 -->|oui| Update[updated : champs VAS numériques + TacheSF + lastVas*]
```

1. Charger la **dernière** `ProductScoreGeneration` (snapshots produit×score pour création et garde-fou « reco non vide »).
2. Pour chaque exposant éligible :
   - Calculer les champs VAS courants depuis `ExhibitorPrio` : `Score__c = rank + 1`, `Potentiel_VAS__c`, `CA_VAS_Y__c`, `CA_VAS_Y_1__c`.
   - **Pas de `TacheSF`** : créer une Task SF si la reco courante est non vide ; persister les `lastVas*` après écriture.
   - **`TacheSF` + statut VAS éditable** : mettre à jour les champs VAS numériques si l'un des quatre champs écrits a changé par rapport aux `lastVas*` persistés. Tâche **legacy** (aucun `lastVas*` en base) : une mise à jour est déclenchée une fois (backfill). Le champ `Description` (« Commentaires ») n'est **pas** modifié.
   - **Statut VAS terminal** (`Refus`, `Désisté`) : ne pas modifier le contenu ; synchroniser `status` en base.

Les scores produit×score (`ExhibitorProductScore`) **ne déclenchent plus** la mise à jour d'une tâche existante ; ils servent uniquement à la création initiale et au contrôle « reco courante non vide ».

Le texte de commentaire n'est **pas** stocké en base : il est régénéré à la création via `buildRecommendedProductsDescriptionPlainText`.

## Activation par salon (opt-in)

L'auto-sync ne pousse rien vers Salesforce tant que le salon n'est pas autorisé :
drapeau `ExpoSession.sfTaskSyncEnabled` (défaut `false`), activé depuis
`/manage-sessions`. Date et auteur de l'activation sont tracés
(`sfTaskSyncEnabledAt`, `sfTaskSyncEnabledBy`).

## Variables d'environnement (auto-sync uniquement)

Ces variables s'appliquent **uniquement** au batch post-reco (`SfTaskAutoSyncService`), pas à la CLI `task:update-sf`.

| Variable | Absent | Présent |
| --- | --- | --- |
| `SF_TASK_SYNC_DRY_RUN` | écriture réelle | `true` : tout le calcul tourne, rien n'est écrit dans Salesforce. À activer en staging, qui partage l'org Salesforce de prod |
| `SF_TASK_SYNC_LIMIT` | pas de limite | N premiers exposants (alphabétique), mode debug |

Il n'y a plus de plafond de tâches par commercial.

## Tables

### `ProductScoreGeneration` (`expo_product_score_generation`)

Une entrée par import CSV de recommandations exposant×produit.

| Champ | Description |
| --- | --- |
| `id` | Identifiant (cuid) |
| `createdAt` | Date de création de la vague |
| `recommendationCount` | Nombre de lignes `ExhibitorProductScore` insérées |

### `ExhibitorProductScore` (`expo_exhibitor_product_score`)

Scores historisés par génération. Clé primaire : `(productScoreGenerationId, exhibitorId, productId)`.

| Champ | Description |
| --- | --- |
| `sousFamille` | Sous-famille produit (CSV `sous_famille`, nullable) |
| `sousSousFamille` | Sous-sous-famille produit (CSV `sous_sous_famille`, nullable) |

La **lecture courante** (GraphQL, création de tâche) utilise toujours la dernière génération (`createdAt` desc).

### `TacheSF` (`expo_tache_sf`)

Suivi local d'une tâche SF par exposant (`exhibitorId` unique).

| Champ | Description |
| --- | --- |
| `sfTaskId` | Id Salesforce de la Task |
| `status` | Copie du libellé **`Statut_VAS__c`** SF (synchronisé à chaque cycle) |
| `firstProductScoreGenerationId` | Génération lors de la création |
| `lastProductScoreGenerationId` | Dernière génération traitée par le cycle de vie |
| `lastVasScore` | Dernière valeur écrite dans `Score__c` (= `rank + 1`) |
| `lastVasPotentiel` | Dernière valeur écrite dans `Potentiel_VAS__c` |
| `lastVasCaY` | Dernière valeur écrite dans `CA_VAS_Y__c` |
| `lastVasCaYMinus1` | Dernière valeur écrite dans `CA_VAS_Y_1__c` |

## Statuts VAS (`Statut_VAS__c`)

| Statut VAS (picklist FR) | Comportement cycle de vie |
| --- | --- |
| `Non contacté`, `Intérêt`, `Intention`, … | Champs VAS numériques modifiables si un champ écrit a changé |
| `Refus`, `Désisté` | Lecture / sync statut uniquement ; pas de MAJ de contenu |
| Absent ou inconnu | Traité comme modifiable en attendant la sync SF |

`Exhibitor.sfStatus` (badge UI) est dérivé de `Statut_VAS__c` via le mapping `mapStatutVasToExhibitorSfStatus`.

Le statut standard Task SF (`Status`, ex. `Not Started`) n'est plus utilisé pour décider si la tâche est modifiable.

## Commandes

```bash
# Recréer la base et importer les données
npm run db:reset
npm run data:import -- --all

# Cycle de vie — tous les exposants éligibles
npm run task:update-sf

# Un seul exposant (tests)
npm run task:update-sf -- "NOM EXPOSANT"

# Simulation : pas d'appel Salesforce, mais écriture locale TacheSF
npm run task:update-sf -- --dry-run
npm run task:update-sf -- --dry-run "NOM EXPOSANT"
```

### Mode `--dry-run`

| Action | Salesforce | Datalake | Base `TacheSF` |
| --- | --- | --- | --- |
| Création | Non | Non | Oui, `sfTaskId` = `00TDRYRUN_` + 5 car. hex + `lastVas*` |
| Mise à jour VAS | Non | Non | Oui, `lastProductScoreGenerationId` + `lastVas*` |
| Statut local | — | — | `Dry Run` |

Le dry-run **n'appelle pas** `createRichSalesforceTask` (pas de requêtes Azure SQL par exposant). Les snapshots et tâches existantes sont chargés en lot au démarrage.

**Logs** : la CLI affiche la progression `[sf-tasks] [i/n] société → action (durée ms)` et un récapitulatif final.

Un run **sans** `--dry-run` sur une tâche `00TDRYRUN_*` dont les champs VAS écrits ont changé **crée la Task Salesforce** et remplace l'id local par le vrai `00T…`.

## Limitations connues

- Le champ Salesforce `WhatId` est renseigné **à la création** avec l'**opportunité** (`006…`) résolue depuis `mvp_ai_vas_prospection` (`[ID SF opportunite]`, départage : opportunité la plus récemment modifiée). Il est **omis** si aucune opportunité n'est trouvée (pas de repli compte). Il n'est **pas** mis à jour sur les updates ultérieurs.
- `OwnerId` est écrit **à la création** seulement (propriétaire de l'opportunité, ou secondaire si le propriétaire est une régie). La synchro ne le met pas à jour : pour réattribuer des tâches existantes, voir [sf-task-owner-reassign.md](sf-task-owner-reassign.md) (issue #60).
- La locale des libellés produits dans la description est fixée en interne à `fr` (hors périmètre du cycle de vie).
- Le run est **résilient** : une erreur sur un exposant le marque `skipped` sans interrompre le lot ; un `getTask` en échec (ex. visibilité Salesforce) conserve le statut local au lieu de lever.
