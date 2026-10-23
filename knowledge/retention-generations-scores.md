# Rétention des générations de scores (issue #56)

Chaque recalcul reco crée une génération de scores en base
(`expo_product_score_generation` + ses lignes `expo_exhibitor_product_score`) et une
génération de fichiers côté moteur (`<data_dir>/recommender/<slug>/generated/<id>/`).
Sans purge, la table des scores grossit à chaque run : 40 Go sur staging le 19-oct-2026,
disque de la VM plein. Une génération SIAL Paris 2026 pèse ~4,6 M lignes (~3 Go).

## Règle

**En base (back), après chaque import reco réussi**, pour le salon importé uniquement :

- on garde les `RECO_SCORE_KEEP_GENERATIONS` générations les plus récentes (défaut 3,
  **minimum 2** : une valeur plus basse est relevée à 2, une valeur invalide retombe sur
  3). Avec 1, deux imports concurrents du même salon (ex. `data:import` en CLI pendant
  un run) se purgeraient mutuellement : le premier à finir supprimerait la génération de
  l'autre, encore en cours d'écriture ;
- la génération active, c'est-à-dire la plus récente du salon (celle que lisent le
  catalogue, les priorités, les recommandations et la synchro SF, via
  `getLatestProductScoreGenerationId`), est donc toujours gardée, ainsi que celle qui
  vient d'être importée ;
- pour les autres : lignes de score supprimées par lots de 50 000 (chaque lot est sa
  propre transaction, pas de transaction longue, cf. #39), puis en-tête supprimé ;
- exception : une génération référencée par une tâche SF (`expo_tache_sf.first/lastProductScoreGenerationId`,
  FK `Restrict`) garde son **en-tête**. Ses lignes de score sont purgées : aucun code ne
  lit les scores d'une génération ancienne, la tâche n'en lit que l'id et la date ;
- un `RecoJob` terminé qui pointait vers une génération supprimée passe à `null`
  (FK `SetNull`) : le job reste dans l'historique, ses scores non ;
- une purge en échec ne fait pas échouer l'import (warning dans les logs).

**Import en échec** : la génération partielle créée par l'import est supprimée (lignes par
lots, puis en-tête), puis l'erreur d'origine est relancée. Sans ça, la génération
partielle devenait la « dernière génération » lue par le catalogue. Exception : si une
tâche SF pointe déjà sur cette génération partielle (FK `Restrict`), on la laisse telle
quelle (scores compris) avec un warning explicite, à nettoyer à la main : vider ses
scores sans pouvoir supprimer l'en-tête laisserait au salon une dernière génération vide.

**Fichiers du moteur** : `VAS_RECOMMENDER_KEEP_GENERATIONS`, défaut 3 (au lieu de 10).
L'élagage tourne à la fin de chaque job, la génération courante est protégée.

Code : `back/src/recommendations/product-score-generation-retention.ts`, appelé par
`importExhibitorRecommendationsFromCsv` (donc par le run reco et par `data:import`).

## Rendre l'espace au disque

Un `DELETE` libère de la place **dans** la table (réutilisée par les imports suivants,
après passage de l'autovacuum), mais Postgres ne rend pas les fichiers au système. La
table cesse de grossir ; pour récupérer l'espace disque, il faut la réécrire.

### Estimation staging (19-oct-2026)

| | Générations | Lignes (≈ `recommendationCount`) |
|---|---|---|
| En base | 474 | ~63 M (table : 40 Go, dont 15 Go de données, le reste en index) |
| Purgées au premier run (N = 3) | 434 (dont 127 en-têtes gardés pour les tâches SF) | ~45 M |
| Restantes | ~40 + 127 en-têtes vides | ~18 M |

Soit ~70 % des lignes : de l'ordre de **28 Go** libérés dans la table, **~12 Go**
restants après réécriture. Le premier run de chaque salon est long (SILMO : 144
générations, ~16 M lignes à supprimer) ; les suivants suppriment une génération par run.

### Prérequis

- Le `DELETE` écrit du WAL : il faut **quelques Go libres** avant le premier run purgeant
  (disque à 100 % le 19-oct : libérer d'abord des générations de fichiers du moteur).
- Laisser tourner un run complet de tous les salons avec le correctif déployé, puis
  vérifier : `SELECT session_id, count(*) FROM expo_product_score_generation GROUP BY 1;`

### Procédure (à faire par Xavier, hors run)

Le cron reco démarre à 5 h et les runs durent jusqu'à ~7 h : planifier en journée calme
ou en soirée, jamais pendant un run.

**Option 1, `VACUUM FULL`** (natif, simple) :

```sql
VACUUM (FULL, VERBOSE, ANALYZE) expo_exhibitor_product_score;
```

- Pose un verrou `ACCESS EXCLUSIVE` : la table est illisible pendant toute l'opération
  (catalogue, priorités et synchro SF bloqués). Prévoir de l'ordre de 10 à 30 minutes
  pour ~12 Go (estimation, à mesurer).
- Demande de l'espace libre ≈ taille de la table restante + index (~12 Go), le temps de
  la copie. L'ancienne version est supprimée à la fin.

**Option 2, `pg_repack`** (sans verrou long) :

```bash
pg_repack --table=expo_exhibitor_product_score --dbname=<base>
```

- Verrou exclusif seulement au début et à la fin (quelques secondes), la table reste
  lisible pendant la copie.
- Demande l'extension `pg_repack` installée sur le serveur (paquet `postgresql-16-repack`)
  et le même espace libre que `VACUUM FULL`.

Après coup : `SELECT pg_size_pretty(pg_total_relation_size('expo_exhibitor_product_score'));`
et `df -h /`.

La prod est sur le même code : vérifier son espace disque et appliquer la même procédure
après le premier run purgeant.
