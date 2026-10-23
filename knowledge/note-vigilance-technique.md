# Note de points de vigilance technique — exploitation de la plateforme VAS

> Document opérationnel à destination de l'équipe qui exploite et maintient la
> plateforme. Regroupe les points d'attention à connaître pour opérer sans
> mauvaise surprise. La procédure complète de (re)déploiement est couverte à
> part (`deploy/README.md`).

---

## 1. Gestion des secrets (`.env`)

- **Tous les secrets critiques vivent dans `back/.env`** (jamais versionné — voir
  `back/.gitignore`). La référence de vérité pour la prod est **`back/.env.prod`**
  (également hors git). L'archive de code livrée **ne contient pas** ces fichiers :
  ils doivent être transmis par un canal sécurisé (gestionnaire de secrets,
  partage chiffré), jamais par mail/chat en clair.
- Secrets concentrés : `DATABASE_URL`, `BETTER_AUTH_SECRET`, `MISTRAL_API_KEY`,
  clé privée Salesforce (`SF_PRIVATE_KEY_PATH` / `SF_PRIVATE_KEY`),
  `DATALAKE_SQL_PASSWORD`, `MICROSOFT_CLIENT_SECRET`.
- **`BETTER_AUTH_SECRET`** doit être un secret fort (`openssl rand -base64 32`).
  S'il manque/est faible en prod, les sessions deviennent forgeables (usurpation
  possible). Le générer une fois et le conserver de façon stable (le changer
  invalide toutes les sessions en cours).
- En cas de fuite d'un `.env` (ou d'un clone du repo) : **rotation immédiate** de
  tous les secrets ci-dessus.

## 2. Clé LLM Mistral & budget

- La plateforme utilise l'**API Mistral** pour les briefs d'aide à la vente
  (mode `LIVE`, togglé en admin). Clé dans `MISTRAL_API_KEY` (`back/.env`).
- **Budget & auto-refill : l'auto-rechargement des crédits est activé** pour
  éviter toute interruption de service → cela implique des **débits récurrents**
  à anticiper côté finance (ne pas s'étonner de lignes de budget régulières).
- Rotation : régénérer la clé depuis la console Mistral, remplacer
  `MISTRAL_API_KEY` dans `back/.env(.prod)`, redémarrer le back.
- Si la clé est absente/invalide : un warning est loggué au boot et toute
  génération en mode `LIVE` renvoie une erreur 500 « LLM non configuré » (le
  reste de l'app fonctionne).
- **À compléter par l'exploitant** : compte/propriétaire de facturation Mistral,
  plafond de budget, seuil d'alerte.

## 3. Connexion Salesforce (JWT Bearer)

- Authentification **machine-à-machine OAuth 2.0 JWT Bearer** (utilisateur
  d'intégration `vasintegration`). Pas de mot de passe : une **clé privée**
  signe le JWT, le **certificat public** correspondant est uploadé sur la
  Connected App Salesforce.
- Config (`back/.env`) : `SF_LOGIN_URL`, `SF_CLIENT_ID`, `SF_USERNAME`, et la clé
  privée via `SF_PRIVATE_KEY_PATH` (fichier `.key`) **ou** `SF_PRIVATE_KEY`
  (contenu PEM inline). **Ne jamais committer la clé privée.**
- **Renouvellement / rotation** : générer une nouvelle paire clé/cert, uploader
  le **certificat public** sur la Connected App, remplacer la clé privée dans
  l'env, redémarrer. Anticiper l'expiration du certificat (un cert expiré coupe
  toute création/sync de tâches SF).
- Prérequis de visibilité SF : l'utilisateur d'intégration doit pouvoir relire
  (`getTask`) les tâches dont le commercial est propriétaire, sinon le cycle de
  vie échoue (cf. `knowledge/salesforce-tasks-lifecycle.md`).

## 4. Certificats TLS

- La prod et le staging sont servis en **HTTPS sur :443 derrière Cloudflare**.
  Le certificat d'origine est un **Cloudflare Origin Certificate (validité
  ~15 ans)** installé sur la VM — pas de renouvellement fréquent à prévoir, mais
  **noter la date d'expiration** et qui détient le compte Cloudflare.
- Le TLS « public » (navigateur ↔ Cloudflare) est géré par Cloudflare (Universal
  SSL). Côté navigateur, le certificat présenté est celui de Cloudflare, pas
  l'Origin Cert.
- Point de vigilance : si Cloudflare est retiré/contourné (accès direct à
  l'IP origine), l'Origin Cert n'est **pas** reconnu par les navigateurs
  (avertissement de sécurité). L'origine ne doit être jointe **que** via
  Cloudflare.

## 5. Dimensionnement de la machine de prod

- Recommandation : **laisser la configuration actuelle tourner sur une période
  d'observation (~1 mois)** pour collecter des métriques réelles (CPU/RAM/IO,
  durée des jobs reco nocturnes, charge LLM) **avant toute optimisation**.
- La prod tourne en **Docker Compose (5 services)** sur la VM. L'externalisation
  éventuelle de composants (ex. base PostgreSQL vers un service managé) est
  laissée à l'appréciation de l'exploitant, après la période d'observation.
- La machine est **partagée** : ne pas présumer que tous les ports/process sont
  à la plateforme VAS.

## 6. Cadence des traitements & datalake

- Le **datalake Azure SQL est rafraîchi la nuit (~minuit UTC)** : pendant l'ETL,
  les tables `vas` peuvent être **vides**. Ne planifier aucun traitement
  dépendant du lake à minuit.
- Le **recalcul des recommandations (`vas_recommender`)** est calé en **cron à
  05:00** (après l'ETL). C'est lui qui produit les CSV reco/prio consommés par
  `data:import` (plus de CSV reco statiques versionnés).
- Après chaque recalcul, la synchronisation des tâches Salesforce est déclenchée
  de façon isolée (un échec SF ne fait pas échouer le recalcul).

## 7. Gouvernance d'exploitation

- **À définir et tenir à jour par l'exploitant** :
  - Qui opère la plateforme (astreinte, accès VM/Cloudflare/Salesforce/Mistral).
  - Qui met à jour les configurations métier (prix, paramètres salon, session
    courante `COMEXPOSIUM_CURRENT_SESSION`) et à quelle cadence.
  - Procédure de transmission/rotation des secrets (point 1).
  - Suivi des expirations : certificat SF (point 3), Origin Cert Cloudflare
    (point 4), App Registration Microsoft (SSO prod).

## 8. Comptes initiaux (seed)

- Le seed (`data/seed.json`, `npm run db:seed`) crée deux comptes **ad-hoc
  à mot de passe local** : `admin@vascockpit.com` (rôle `ADMIN`) et
  `manager@vascockpit.com` (rôle `MANAGER`). Leur mot de passe est
  **volontairement trivial** (`vascockpitdemo`) — pratique pour une première
  connexion ou un accès de secours hors SSO, mais **à ne pas laisser tel quel en
  production**.
- Les autres comptes du seed (adresses `@comexposium.com`) n'ont pas de mot de
  passe local : ils se connectent via **SSO Microsoft Entra**.
- **Si ces deux comptes doivent rester actifs en prod** : remplacer leur
  `password` par un secret robuste dans `data/seed.json` **avant** le seed.
  `seed.json` est embarqué dans l'image `back` au build → après modification,
  **rebuild de l'image** puis re-`npm run db:seed`. S'ils ne sont pas
  nécessaires (SSO suffisant), envisager de les retirer du seed.

---

_Note rédigée dans le cadre du ticket #27 de l'ancien dépôt GitLab. À maintenir à jour à chaque évolution
des intégrations (Mistral, Salesforce, SSO, TLS) ou du dimensionnement prod._
