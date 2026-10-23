# Ajouter une nouvelle session (salon) — guide opérationnel

> Objet. Ce document liste, de bout en bout, ce qu'il faut pour brancher un
> nouveau salon (ou une nouvelle édition d'un salon existant) sur la
> plateforme VAS : prérequis côté datalake, parcours normal (admin UI),
> parcours de secours (CLI), configuration post-création, et ce qui reste
> encore en dur pour un salon *réellement* nouveau (hors simple nouvelle
> édition de SILMO/RETROMOBILE/SIAL).
>
> Contexte : voir [multi-salon-migration-plan.md](multi-salon-migration-plan.md) (chantier de suppression du
> hardcode SILMO, ~terminé) pour le *pourquoi* ; ce document-ci est le
> *comment*, côté exploitation.
>
> Dernière mise à jour : 2 octobre 2026 (prérequis DSI hors datalake §1 bis,
> synchro Salesforce opt-in, attribution des rôles, connexion Klipso/Gaia).

---

## 0. Résumé (TL;DR)

Le multi-salon est **piloté par la table `expo_session`** (`ExpoSession`,
`back/prisma/schema.prisma:82`) : aucun redéploiement ni migration Prisma
n'est nécessaire pour ajouter un salon.

- **Cas normal** (l'édition existe déjà dans les vues datalake Comexposium) :
  page admin **`/manage-sessions`** → onglet « Salons disponibles » → bouton
  **Ajouter**. Tout s'enchaîne automatiquement (création + calcul reco +
  import + provisionnement des groupes), avec suivi de progression partagé.
- **Cas bloqué** (code analytique introuvable dans le datalake, salon
  vraiment inédit, ou action en local sans accès à l'UI) : script CLI
  `npm run data:create-session` depuis la racine.
- **Prérequis bloquant** : l'édition doit déjà exister côté **datalake
  Comexposium** (vues `dwh.mvp_ai_vas_*`), avec `session_code_analytique`
  et `code_marketing` renseignés. Rien côté appli ne peut compenser
  l'absence de cette donnée (cf. §1 et [TODO_FIX_NO_SESSION_NOM_GC.md](TODO_FIX_NO_SESSION_NOM_GC.md)).
- **Prérequis hors datalake** (VPN, SSO, Power BI, Klipso/Gaia,
  Salesforce) : cf. §1 bis. Ils ne bloquent pas la création, mais sans eux
  les utilisateurs ne peuvent pas se servir du salon.

---

## 1. Prérequis bloquant : la donnée doit exister côté datalake

Le salon n'est pas créé « à vide » : la plateforme **lit** le datalake Azure
SQL de Comexposium (lecture seule, hors de notre contrôle) pour découvrir les
sessions disponibles et pour calculer les recommandations. Avant de songer à
créer quoi que ce soit côté appli :

- La nouvelle édition doit apparaître dans les vues `dwh.mvp_ai_vas_ventes` /
  `_prospection` / `_produit` et, si l'exposant utilise Calypso, dans
  `dwh.fact_ca_commande_kli`.
- La colonne `session_code_analytique` (+ `session_nom_gc`) de
  `dwh.mvp_ai_vas_produit` doit être renseignée pour cette session. Si elle
  est vide/NULL, l'auto-découverte ne peut pas suggérer de code analytique et
  **la création via l'UI est volontairement bloquée** (message d'erreur
  explicite) plutôt que de fabriquer une valeur inventée — cf. l'incident
  documenté dans [TODO_FIX_NO_SESSION_NOM_GC.md](TODO_FIX_NO_SESSION_NOM_GC.md) et
  `knowledge/TODO_FIX_NO_SESSION_NOM_GC.md`. Dans ce cas : passer par la CLI
  (§3), qui accepte un `--code-analytique` fourni à la main.
- L'historique du salon (éditions passées) vient du référentiel
  `dwh.dim_salon_v2`, à partir du code analytique. Une édition créée très en
  avance n'y a pas encore de `salon_nom` : elle est alors rattachée à son
  salon par le préfixe du code (`ASIAL28` → SIAL). Détails :
  [historique-salon-dim-salon-v2.md](historique-salon-dim-salon-v2.md).
- La colonne `code_marketing` de `dwh.mvp_ai_vas_produit` doit être
  renseignée sur les produits de la session. C'est elle qui classe un
  produit en VAS (`vas_recommender/vas_recommender/extract.py`). Si elle est
  vide, le catalogue VAS est vide et aucune recommandation n'est calculée,
  même si les exposants sont importés (cas Wine Paris 2027). Le mapping
  prédictif cross-salon ne compense pas un catalogue vide.
- La session doit être rattachée à son salon dans le référentiel
  `dim_salon_v2`. Il borne l'historique des participations et le profil
  financier aux sessions du même salon (back et moteur reco).
- Les identifiants Salesforce (compte, opportunité, propriétaire) doivent
  être présents dans `dwh.mvp_ai_vas_prospection` / `_ventes`. Le back y
  cherche les identifiants pour les tâches Salesforce
  (`back/src/datalake-sql/lookup-salesforce-*.ts`), et l'import y prend le
  propriétaire d'opportunité pour créer les fiches commerciales.
- Le salon doit exister dans le schéma `klipso` du datalake
  (`klipso.evenement` avec le code événement déduit du code analytique,
  `klipso.x_sites_bo_V4`, `klipso.produit`, `klipso.stock`,
  `klipso.dossier_exp`). Sans ces tables, les GUID Klipso ne se résolvent
  pas (`back/src/data-import/klipso-guid-enrichment.ts`) et l'export panier
  vers Klipso échoue.
- Si le salon est **vraiment inédit** (pas juste une nouvelle édition d'un
  salon déjà connu), vérifier auprès de l'équipe data Comexposium que les
  vues DWH couvrent bien ce salon — sans ça, aucune reco ni aucun exposant ne
  pourra être calculé, quelle que soit la config côté appli.

---

## 1 bis. Prérequis hors datalake (DSI et métier Comexposium)

Ces points ne bloquent pas la création du salon dans l'appli, mais sans eux
les utilisateurs du salon ne peuvent pas travailler.

| Prérequis | Pourquoi | Qui |
|---|---|---|
| **Accès VPN** (ou poste Comexposium) pour chaque utilisateur | La plateforme est intranet uniquement, jamais exposée sur Internet (cf. [[deploiement-intranet]]). Le SSO seul ne suffit pas. | DSI réseau |
| **Compte Microsoft du tenant Comexposium**, avec le **même e-mail que dans Salesforce** | Le SSO n'accepte que le tenant Entra. L'e-mail sert à relier un utilisateur à sa fiche commerciale (`Salesperson`). | DSI |
| **Licence Power BI et droit sur le rapport VAS**, et données du salon présentes dans le rapport | Le rapport est unique (`PBI_REPORT_ID`) et intégré avec les droits de l'utilisateur connecté (« user owns data »). L'appli n'applique aucun filtre par salon. | DSI / équipe BI |
| **Identifiants Gaia du salon** : instance, GUID événement (`X-GAIA-EventId`), login et mot de passe (ou jeton Base64) | Requis pour l'export panier vers Klipso. Saisis dans « Configurer » (§4), **rôle ADMIN requis**. Le DV ne peut pas les saisir lui-même sans ce rôle. Jamais dans le `.env` (cf. [[klipso-jeton-par-session-jamais-env]]). | Klipso / DV du salon |
| **Rapport DV et vues de liste des tâches VAS** dans Salesforce | Suivi des tâches poussées par la plateforme. Hors appli. | Admin Salesforce Comexposium |
| **Visibilité de l'utilisateur technique Salesforce** (`SF_USERNAME`, unique pour tous les salons) sur les comptes du salon | **Non vérifié** : à confirmer s'il existe des restrictions de partage par business unit. | Admin Salesforce Comexposium |
| **Liste des managers** du salon | Tout compte sans rôle attribué arrive aujourd'hui en MANAGER (cf. §6). Pour qu'un commercial ne voie que ses comptes, il faut un grant SALES. | Métier Comexposium, saisie par nous |

---

## 2. Parcours recommandé — Admin UI `/manage-sessions`

Page dédiée (pas dans `/admin`), route protégée par rôle **MANAGER ou
ADMIN** (`ManagerAdminRoute`, `front/src/App.tsx:66`).

### 2.1 Découverte automatique

Le panneau de gauche (« Salons disponibles ») liste les sessions du datalake
dont l'année est **courante ou future** (`DatalakeSessionDiscoveryService`,
`back/src/session/datalake-session-discovery.service.ts`), avec un code
analytique **suggéré automatiquement** par requête sur
`dwh.mvp_ai_vas_produit`. Une session déjà gérée (active côté appli)
apparaît grisée ; une session désactivée propose « Réactiver ».

### 2.2 Créer + lancer

Clic sur **Ajouter** :
1. Crée l'`ExpoSession` (`createSession`, id = slug du libellé datalake, ex.
   « SILMO PARIS 2026 » → `silmo-paris-2026`) avec le code analytique
   suggéré, le nom du salon et l'année déduits du libellé.
2. Seed automatique des **5 prompts par défaut** (system, brief1, brief2,
   pitch, mail) via `seedPromptsForSession` — templatisés `{salon.*}`, donc
   pas de « Silmo » en dur dans les nouveaux prompts.
3. Déclenche l'étape **RECO** (`ensureExpoSessionSetupStep(sessionId, RECO)`)
   → poste un job au moteur `vas_recommender` (`POST /jobs`).

### 2.3 Suivi (3 étapes, séquentielles, dérivées d'un seul `RecoJob`)

| Étape | Ce qu'elle fait |
|---|---|
| **RECO** | Calcul moteur `vas_recommender` (extraction datalake + scoring). |
| **IMPORT** | Import en base : taxonomie, catalogue produits, exposants, recommandations. Déclenché par le webhook moteur → back (pas d'action manuelle). |
| **GROUPS** | Provisionnement des groupes produits (LLM), en fin d'import. |

La progression est **partagée entre tous les utilisateurs** qui ouvrent le
panneau (poll 3 s sur `activeExpoSessionSetups`, dérivé serveur du
`RecoJob`) : pas besoin d'être l'auteur de la création pour suivre l'avancée.
Attention aux **fenêtres à éviter pour le recalcul** : minuit UTC (tables
datalake vides) et 11h–12h Paris (données transitoirement polluées par un
autre salon) — cf. guide d'exploitation §1.

### 2.4 Si le code analytique est introuvable

Le bouton « Ajouter » lève une erreur explicite plutôt que de créer une
session avec une clé fausse. Bascule alors sur le parcours CLI (§3), en
fournissant `--code-analytique` à la main après vérification manuelle en
base datalake.

---

## 3. Parcours CLI (secours, bootstrap, ou dev local)

Depuis la racine du repo (les scripts sont aliasés en root `package.json`
vers le workspace `back`) :

```bash
npm run data:create-session -- \
  --label "TRUSTECH 2026" \
  --code-analytique ATRUSTECH26 \
  --salon-name TRUSTECH \
  --year 2026 \
  [--display-name "Trustech 2026"] \
  [--session trustech-2026] \
  [--previous-session trustech-2025] \
  [--steps=taxonomy,groups] \
  [--mock] [--force] [--dry-run]
```

Source : `back/scripts/create-session.ts`. Ce script :
- Crée l'`ExpoSession` si elle n'existe pas encore (id = `--session`, sinon
  slug du `--label`).
- Seed les prompts par défaut (sauf `--dry-run`).
- Provisionne **taxonomie** + **groupes produits** (artefacts
  `data/input/sessions/<slug>/…`) en interrogeant directement le datalake —
  mais **ne déclenche pas le calcul moteur** (étape RECO de l'UI).

⚠️ **Après la CLI, il manque encore le calcul reco + import.** Deux options :
- Rouvrir `/manage-sessions` : la session apparaît dans « Salons gérés »,
  bouton **Recalculer tout** (`triggerRecoComputation`) déclenche le calcul
  pour toutes les sessions gérées (dont la nouvelle).
- En dev local uniquement : `npm run data:reco -w back` (`back/scripts/reco-generate-and-import.ts`)
  — **attention**, ce script cible la session courante de l'environnement
  (`COMEXPOSIUM_CURRENT_SESSION` dans `.env`), pas un `--session` explicite :
  il faut pointer l'env sur le nouveau salon avant de l'appeler, ou préférer
  la mutation GraphQL `triggerRecoComputation(sessionId)` / `ensureExpoSessionSetupStep`
  (celle que l'UI utilise, appelable via un client GraphQL/script admin) pour
  cibler précisément la nouvelle session.

Variante plus bas niveau : `npm run data:provision-session -- --session <slug>
[--steps=taxonomy,groups] [--import-groups] [--mock] [--force] [--dry-run]`
(`back/scripts/provision-session.ts`) — reprovisionne taxonomie/groupes
d'une session **déjà créée**, sans toucher à l'`ExpoSession` elle-même.

---

## 4. Configuration post-création (facultative mais recommandée)

Sur une session déjà créée (« Salons gérés »), bouton **Configurer**
(`SessionNewsConfigDialog`, `front/src/components/sessions/session-news-config-dialog.tsx`)
→ mutation `updateSession`, rôle **MANAGER ou ADMIN** (ouvert aux managers
à titre provisoire, cf. § 6).

| Champ | Rôle | Défaut si vide |
|---|---|---|
| `sector` | Injecté dans les prompts via `{salon.secteur}` | vide (placeholder non résolu) |
| `salonWebsiteUrl` | Dérive le User-Agent du bot Brief 2 | User-Agent neutre générique |
| `calypsoDossierBaseUrl` | Active le lien « Ouvrir le dossier Klipso » (fiche exposant, action commerciale) | lien masqué |
| `klipsoInstance` | Instance Gaia (1er segment du chemin de l'URL Calypso), construit l'URL API Gaia. Déductible de `calypsoDossierBaseUrl`. | export Klipso indisponible |
| `gaiaEventId` | GUID de l'événement Klipso (`X-GAIA-EventId`). Non déductible de l'URL. | export Klipso indisponible |
| `klipsoBasicLogin` + `klipsoBasicPassword`, ou `klipsoBasicToken` | Compte Gaia du salon. Écriture seule, jamais renvoyé en lecture (`klipsoBasicTokenConfigured` indique s'il est posé). | export Klipso indisponible |
| `newsModelTier` | Palier LLM dédié au Brief 2 (SMALL/MEDIUM/LARGE) | `MEDIUM` |
| `newsSearchDomains` | Allowlist presse pro pour la recherche d'actus Brief 2 | vide → passe presse pro **désactivée** |
| `newsNameStopwords` | Stopwords sectoriels additionnels (ajoutés au socle universel) | socle universel seul |
| `newsMaxAgeDays` / `newsMaxArticles` / `newsMinConfidence` | Fraîcheur / volume / seuil de confiance Brief 2 | `365` / `3` / `0.5` |

`newsSearchDomains` peut aussi se remplir **automatiquement** au premier
Brief 2 généré pour un exposant du salon (découverte auto Tavily+Mistral,
marqueur `sectorSourcesDiscoveredAt`).
Le bouton « Relancer la découverte » du même dialog permet de redéclencher
manuellement.

### 4.1 Synchronisation des tâches Salesforce (opt-in par salon)

Un salon **ne pousse aucune tâche Salesforce par défaut**
(`ExpoSession.sfTaskSyncEnabled = false`). L'activation se fait dans
`/manage-sessions` (`SessionSfTaskSyncControls`, mutation
`setSessionSfTaskSyncEnabled`), **rôle ADMIN requis**, avec un aperçu du
volume (`sfTaskSyncPreview`).

- Le drapeau est une **autorisation**, pas un déclencheur : l'activer ne crée
  rien. Il autorise le **prochain** import reco (bouton « Recalculer »,
  webhook moteur, cron de nuit) à créer et mettre à jour les tâches
  (`back/src/salesforce/sf-task-sync-permission.ts`).
- Désactiver (« Retirer ») un salon révoque l'autorisation, sans supprimer
  les tâches existantes. La suppression est une action ADMIN à part
  (`deleteSessionSfTasks`).
- Origine : le 28 juillet 2026, un clic « Ajouter » sur GOURMET SELECTION 2027
  a créé 6285 tâches réelles en prod (cf. [[manage-sessions-ajout-cree-taches-sf]]).
  Depuis l'opt-in, « Ajouter » ne crée plus de tâches.
- À activer **après** que les vues de tâches Salesforce du salon existent
  (§1 bis).

Variables `{salon.*}` disponibles dans les prompts (voir
`prompt-variables.builder.ts:loadSalonVars`) : `salon.nom`,
`salon.nom_complet`, `salon.annee`, `salon.secteur`. Il n'y a **pas** de
`salon.familles_vas` (le champ `vasFamilies` envisagé dans le plan de
migration n'a pas été retenu dans le schéma final).

---

## 5. Ce qui est automatique, sans action manuelle

- **Prompts** : seedés par défaut à la création, génériques (`{salon.*}`).
  Personnalisation éventuelle via l'onglet Prompts de `/admin`.
- **Taxonomie** (implantation, catégorie/domaine d'activité) : régénérée à
  chaque import reco (étape IMPORT), scopée par session.
- **i18n front** : les libellés vivants (« bilan {{salon}} », etc.) résolvent
  dynamiquement depuis `activeSession.displayName` — pas de fichier de
  traduction à toucher (Bloc D du chantier multi-salon, terminé).
- **Cloisonnement des données** : exposants, produits, groupes, prompts,
  pièces jointes LLM, objectifs commerciaux… tous scopés par `sessionId`.
- **Salesforce** : la synchronisation des tâches opère sur les exposants
  déjà scopés par session, mais elle **n'est plus automatique** : opt-in
  ADMIN par salon (§4.1). Sur *staging*, `SF_TASK_SYNC_DRY_RUN=true`
  empêche toute écriture (staging partage l'org Salesforce de prod).
- **Fiches commerciales** (`Salesperson`) : créées à l'import, une par
  propriétaire d'opportunité Salesforce (e-mail `@comexposium.com` ; un
  propriétaire de régie type Promosalons est remplacé par le référent
  Comexposium), avec affectation principale et secondaire des exposants
  (`back/src/lib/salesperson-upsert.ts`).
- **Périmètre d'un commercial** : un utilisateur de rôle SALES ne voit que
  les exposants dont il est commercial principal ou secondaire, et que les
  salons où il a au moins un compte (`listForSalesperson`). Rien à
  configurer par salon. **Attention** : le rôle SALES lui-même n'est pas
  automatique (cf. §6).

---

## 6. Droits d'accès requis

| Action | Rôle minimum |
|---|---|
| Voir `/manage-sessions`, créer/réactiver/désactiver un salon | MANAGER ou ADMIN |
| Modifier la config (`updateSession`, dialog « Configurer », y compris instance et identifiants Klipso) | MANAGER ou ADMIN *(provisoire)* |
| Relancer la découverte des sources sectorielles (`rediscoverSectorSources`) | MANAGER ou ADMIN *(provisoire)* |
| Lancer un calcul reco manuel (`triggerRecoComputation`, panneau des calculs reco) | MANAGER ou ADMIN *(provisoire)* |
| Autoriser / couper la synchro des tâches Salesforce, supprimer les tâches d'un salon | MANAGER ou ADMIN *(provisoire)* |
| Réglages LLM globaux (mode, modèle, températures) : communs à tous les salons | MANAGER ou ADMIN *(provisoire)* |
| Supprimer définitivement (`deleteSession`, mutation existante mais **non exposée** dans l'UI actuelle : seul « Retirer » = désactivation `isActive=false`) | MANAGER ou ADMIN *(provisoire)* |

> ⚠️ **Droits ADMIN ouverts aux managers, à titre provisoire (issue #26, octobre 2026).**
> Comexposium n'a **aucun compte ADMIN** pour l'instant et n'a pas encore
> clarifié le processus d'ajout d'un salon dans la VAS (qui ajoute, qui
> configure, qui valide). En attendant, **tout ce qu'un ADMIN peut faire, un
> MANAGER le peut aussi** : toutes les lignes marquées *(provisoire)* étaient
> réservées aux ADMIN. Rappel : tout compte du tenant Entra Comexposium est
> MANAGER par défaut, donc ces actions sont accessibles à tous les
> utilisateurs connectés hors commerciaux (SALES), y compris la synchro
> Salesforce (cf. incident du 28/07/2026 : tâches réelles créées depuis une
> démo de l'écran).
>
> **À revoir une fois le processus fixé.** L'ouverture tient en deux points,
> à rétablir ensemble :
> - back : `requireRoleAdmin` dans `back/src/auth-scope/graphql-context.ts`
>   (remettre le test strict `role !== 'ADMIN'`) ;
> - front : `hasAdminRights` dans `front/src/lib/use-current-scope.ts`
>   (remettre `role === "ADMIN"`).
>
> Garde-fou ajouté au passage : l'instance Klipso doit être un simple label
> DNS (lettres, chiffres, tirets), vérifié à la saisie et au moment de
> l'appel Gaia, et changer d'instance sans ressaisir les identifiants efface le
> jeton Gaia stocké. Sans ça, un utilisateur pouvait rediriger le jeton
> d'une instance vers un serveur tiers.


### 6.1 Attribution des rôles (état au 2 octobre 2026)

Les rôles sont **globaux**, pas par salon. Il n'y a rien à configurer par
salon côté droits.

- Connexion par SSO Microsoft, limitée au tenant Entra Comexposium.
- Le rôle se lit **uniquement** dans `expo_email_role_grant`
  (`EmailRoleGrant`), rempli à la main en base. Il n'existe pas d'écran
  pour le gérer.
- **Sans grant, l'utilisateur est MANAGER**, même s'il a une fiche
  commerciale (`back/src/auth-scope/auth-scope.service.ts`, depuis le commit
  `51f90e0` du 3 juin 2026, raison non documentée). Un commercial qui se
  connecte sans grant SALES voit donc tous les exposants de tous les salons.
- La fiche `Salesperson` ne sert qu'à **relier** un utilisateur déjà
  déclaré SALES à son portefeuille (par e-mail).
- Évolution proposée, en attente de décision Comexposium : rôle SALES
  déduit automatiquement de la fiche commerciale, managers déclarés à la
  main. Centralisation des contrôles de droits : ticket GitHub #25.

---

## 7. Points de vigilance pour un salon **réellement** nouveau

Le chantier de dé-SILMOïsation ([multi-salon-migration-plan.md](multi-salon-migration-plan.md)) a traité
l'essentiel, mais quelques éléments restent reportés ou spécifiques
Comexposium/Klipso — à vérifier si le nouveau salon sort vraiment du moule
SILMO/RETROMOBILE/SIAL :

- **Codes stand `BOS01`/`BOS02`** en dur (`exhibitor-azure.service` côté
  back, `vas_recommender/config.py` côté moteur) : probablement stables
  entre salons Comexposium, mais reportés sans garantie totale — à vérifier
  si le salon a une codification stand différente.
- **Colonne datalake `dossier_id_kli`** : idem, reportée par choix (jugée
  stable).
- **Double clé de session dans le datalake** (`[SESSION]` texte vs
  `session_code_analytique`, casse hétérogène selon la vue) : gérée aujourd'hui par injection paramétrée
  (le back résout les deux clés depuis `ExpoSession`), pas de référentiel
  `SalonEdition` séparé (ce modèle, envisagé en conception, n'a **pas** été
  implémenté — l'`ExpoSession` porte directement toute la config).
- **Fallback `session_nom_gc` NULL** : un patch de repli existe côté moteur
  (`session_provision.py`, workaround documenté inline « WORKAROUND(session_nom_gc-null) »)
  pour les salons où cette colonne datalake est vide — cf.
  [TODO_FIX_NO_SESSION_NOM_GC.md](TODO_FIX_NO_SESSION_NOM_GC.md). Si un nouveau salon présente le même
  symptôme (catalogue vide malgré des exposants importés), c'est la piste à
  vérifier en premier.
- **Pièces jointes PDF** (annexes des prompts, ex. fiche catalogue VAS) : pas
  un hardcode — chaque salon uploade ses propres PDF via l'onglet Prompts de
  `/admin` (`LlmAttachment`, déjà scopé par session).

---

## 8. À ne pas confondre avec cette procédure

Ajouter une session est une opération **incrémentale, sans risque pour les
autres salons**, faisable en dev/staging/prod sans redéploiement. Ce n'est
**pas** la même chose que :

- un déploiement `--reset` (**destructif** : la base est vidée) / la checklist `deploy/notes/csv-import-prerequis.md`
  (pré-requis fichiers avant une **remise à plat complète** de l'import,
  contexte différent : reset global, pas ajout ciblé).
- Un `db restore` / `migrate reset` : jamais nécessaire pour ajouter un salon.

---

## Annexe — fichiers clés

| Rôle | Fichier |
|---|---|
| Modèle de données session | `back/prisma/schema.prisma` (`model ExpoSession`) |
| Service CRUD session | `back/src/session/session.service.ts` |
| Mutations GraphQL création/config | `back/src/session/expo-session-mutation.resolver.ts` |
| Découverte auto datalake | `back/src/session/datalake-session-discovery.service.ts` |
| Suivi setup 3 étapes (reco/import/groups) | `back/src/session/session-setup.service.ts` |
| Provisioning taxonomie/groupes | `back/src/session/provisioning/*.ts` |
| Déclenchement moteur reco | `back/src/reco/reco-trigger.service.ts` |
| CLI création | `back/scripts/create-session.ts` (`npm run data:create-session`) |
| CLI provisioning seul | `back/scripts/provision-session.ts` (`npm run data:provision-session`) |
| CLI reco+import (dev, session courante) | `back/scripts/reco-generate-and-import.ts` (`npm run data:reco -w back`) |
| Page admin | `front/src/pages/manage-sessions-page.tsx` (route `/manage-sessions`) |
| Dialog config par salon | `front/src/components/sessions/session-news-config-dialog.tsx` |
| Variables `{salon.*}` prompts | `back/src/commercial-action-plan/prompt-variables.builder.ts` |
| Provisioning côté moteur | `vas_recommender/vas_recommender/session_provision.py` |
| Autorisation synchro tâches Salesforce | `back/src/salesforce/sf-task-sync-permission.ts` |
| Contrôles synchro Salesforce (UI) | `front/src/components/sessions/session-sf-task-sync-controls.tsx` |
| Résolution GUID Klipso (schéma `klipso`) | `back/src/data-import/klipso-guid-enrichment.ts` |
| Fiches commerciales (import) | `back/src/lib/salesperson-upsert.ts` |
| Résolution du rôle applicatif | `back/src/auth-scope/auth-scope.service.ts` |
