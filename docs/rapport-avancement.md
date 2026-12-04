# VAS Comexposium : avancement et demandes d'accès

23/10/2026 · onjah

## Résumé

La plateforme tourne en local, entièrement dans Docker, mais sans données. Le seul accès qui bloque est celui du datalake Azure. Les autres débloquent des fonctions précises et peuvent arriver plus tard.

## Avancement

- 22/10 : j'ai récupéré le projet et fait un tour d'ensemble du code et de la stack (NestJS, GraphQL, Prisma, React, moteur Python).
- 23/10 :
  - Environnement local dockerisé : Postgres, back, front et Adminer, avec un `Makefile` (`make setup`, `make up`).
  - Base locale prête : 83 migrations appliquées, comptes de test créés, connexion vérifiée.
  - `CLAUDE.md` ajouté.
  - Commit initial du dépôt fait.

## Demandes d'accès

| Accès | Pour quoi | Priorité |
|---|---|---|
| Datalake Azure SQL (serveur, base, utilisateur en lecture seule) | Salons, exposants, catalogue, calcul des recommandations | **Bloquant** |
| Droits d'écriture sur notre dépôt interne (copie du code client) | Pousser le travail et le partager avec l'équipe | Haute |
| Clé API Mistral (+ Tavily pour le Brief 2) | Briefs, pitchs et mails générés par LLM | Haute |
| Microsoft Entra ID (client ID, secret, tenant ID) | Connexion SSO des utilisateurs | Moyenne |
| Salesforce sandbox (Connected App JWT, clé privée) | Synchronisation des tâches Salesforce | Moyenne |
| Jeton Klipso Gaia par salon | Export des paniers vers Klipso | Basse |
| Power BI (ID du workspace et du rapport, licence) | Rapports intégrés | Basse |
| Optionnel : dump de la base de staging | Avoir de vraies données en local sans attendre le datalake | — |

Le dépôt du client et la VM de déploiement (`cxpm-vm-ai-dev`) ne sont pas demandés : le client ne veut pas qu'on y travaille directement. Les modifications lui sont livrées sous forme d'archive (`npm run deliver`, voir `delivery/README.md`).

## Prochaines étapes, dès l'accès au datalake

1. Créer le salon SILMO Paris 2026 en local.
2. Lancer le moteur de recommandation, puis importer les données.
3. Commencer l'audit du projet.
