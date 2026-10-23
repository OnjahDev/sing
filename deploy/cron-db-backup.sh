#!/usr/bin/env bash
# Backup quotidien de la base PROD (pg_dump -Fc → /srv/vas-dumps) + rétention.
# Lancé par cron à 04:00 UTC (cf. install dans le crontab utilisateur / README deploy).
#
# Produit la même lignée `.dump` (format custom) que `npm run admin → db → dump`,
# donc directement restaurable via le wizard `admin → db → restore`.
# Naming aligné sur cli-admin (db.ts) : db-dump-vascockpit-<UTC>-cron-PROD.dump
#
# Garde-fous :
#  - dump écrit en `.partial` puis validé (`pg_restore --list`) avant publication →
#    jamais de dump tronqué dans la liste de restore ;
#  - la purge de rétention n'a lieu QUE si un nouveau dump valide est en place
#    (on ne supprime jamais d'anciens backups si le backup du jour a échoué).
set -euo pipefail

# cron a un env minimal : on fixe un PATH contenant docker.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

DUMPS_DIR=/srv/vas-dumps
PG_CONTAINER=comexposium-vas-postgres
RETENTION_DAYS=15
LOG="$DUMPS_DIR/cron-backup.log"

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >>"$LOG"; }

STAMP=$(date -u +%Y-%m-%dT%H-%M-%S)
OUT="$DUMPS_DIR/db-dump-vascockpit-${STAMP}-cron-PROD.dump"
TMP="${OUT}.partial"

log "=== backup start → $(basename "$OUT")"

# pg_dump -Fc dans le conteneur ; redirection côté hôte (binaire). POSTGRES_USER/DB
# résolus dans le conteneur (single quotes → pas d'expansion côté hôte).
if ! docker exec "$PG_CONTAINER" sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' >"$TMP" 2>>"$LOG"; then
  log "ERREUR pg_dump — abandon, aucune purge (filet préservé)."
  rm -f "$TMP"
  exit 1
fi

# Validation du TOC : un dump tronqué fait échouer pg_restore --list.
if ! docker exec -i "$PG_CONTAINER" pg_restore --list >/dev/null 2>>"$LOG" <"$TMP"; then
  log "ERREUR dump invalide (pg_restore --list KO) — abandon, aucune purge."
  rm -f "$TMP"
  exit 1
fi

mv "$TMP" "$OUT"
log "OK dump $(du -h "$OUT" | cut -f1)"

# Rétention : purge les .dump strictement plus vieux que RETENTION_DAYS jours.
# Ne tourne qu'après publication d'un dump valide → un backup récent existe toujours.
PURGED=$(find "$DUMPS_DIR" -maxdepth 1 -type f -name '*.dump' -mtime "+${RETENTION_DAYS}" -print -delete | wc -l)
log "rétention >${RETENTION_DAYS}j : ${PURGED} fichier(s) purgé(s)"
log "=== backup done"
