# Livraison — Plateforme Comexposium VAS

Cette archive est un **snapshot de code autoporteur** de la plateforme VAS,
destiné à permettre d'opérer la plateforme de façon autonome (build des images
Docker, déploiement, exploitation).

## Par où commencer

1. **`README.md`** — présentation du projet et structure de l'archive.
2. **`deploy/README.md`** — guide d'installation et d'exploitation en production
   (le document central : prérequis, configuration, build, déploiement, TLS,
   sauvegardes, mises à jour).
3. **`docs/note-vigilance-technique.md`** — points de vigilance d'exploitation
   (secrets, intégrations Salesforce / Mistral / Microsoft, TLS, cadence des
   traitements nocturnes).

## Ce que contient l'archive

Le code applicatif complet (back, front, moteur de recommandation, schéma
GraphQL), les données d'entrée fixes, et tout le nécessaire de déploiement
Docker (compose, nginx, scripts de build).

## Ce qui n'est volontairement PAS inclus

- **Aucun secret** : les fichiers `.env` ne sont pas livrés. Les valeurs
  sensibles (mots de passe, clés API, secrets de session) doivent être
  transmises par un canal sécurisé et renseignées dans `deploy/.env.prod`
  (template : `back/.env.example`).
- **Pas d'historique git** ni de dépôt : c'est un instantané du code à une date
  donnée, pas un clone versionné.
- **Pas d'outillage interne** ni d'intégration continue : seul le strict
  nécessaire à l'installation et à l'exploitation est fourni.

## Intégrité

L'archive est accompagnée d'un fichier `.sha256`. Vérifier avant extraction :

```bash
sha256sum -c comexposium_vas-livraison-*.tar.gz.sha256
```
