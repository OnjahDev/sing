# deploy/notes/

Notes de référence pour l'exploitation de la stack. Le mode d'emploi courant est
dans [`deploy/README.md`](../README.md).

| Document | Sujet |
|---|---|
| [installation-initiale.md](installation-initiale.md) | Remonter la VM à partir de zéro : Docker et `/opt`, certificat TLS Cloudflare, staging partagé (Postgres, user `vas-staging`, units systemd), accès d'un nouveau dev, cron de backup. |
| [csv-import-prerequis.md](csv-import-prerequis.md) | Fichiers attendus par `data:import` en prod (entrées versionnées, générations du moteur reco), checklist avant import, permissions du conteneur back. |
