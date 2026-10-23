# Plan de migration multi-salon / multi-tenant

> Objectif : supprimer toute dépendance en dur au salon **SILMO** et rendre
> configurable, par salon, tout ce qui est spécifique à un secteur / une édition.
> Le nom du salon et sa configuration doivent venir de la session (`ExpoSession`),
> jamais d'une constante.

État d'avancement suivi en bas de page (section **Suivi**), mis à jour au fil de l'eau.

---

## 1. Constat d'audit (2026-06-23)

Le multi-salon est **déjà amorcé (~75 %)** :

- `ExpoSession` (`back/prisma/schema.prisma:82`) porte tous les salons/éditions
  (`salonName`, `year`, `displayName`, `dataLakeSessionLabel`, `codeAnalytique`,
  `previousSessionId`).
- Les tables métier sont scopées par `sessionId` (`Exhibitor`, `Product`,
  `ProductGroup`, `Prompt`, `TaxonomyTerm`, `ExhibitorPrio`, `RecoJob`…).
- Tous les resolvers GraphQL prennent `sessionId` en argument explicite.
- Le front a un `SessionProvider` qui charge les sessions actives et mémorise le
  salon courant (`active-session-storage.ts`).

Reste 6 blocs à rendre réellement multi-tenant.

---

## 2. Blocs à traiter (priorisés)

### Bloc A — Brief 2 / recherche d'articles : paramètres sectoriels en dur 🔴
Tout le pipeline Brief 2 est calibré « optique » en dur.

| Élément | Emplacement | Action |
|---|---|---|
| **Liste de sites de presse pro** (`OPTICAL_TRADE_PRESS`) | `back/src/commercial-action-plan/brief2-search-specs.ts:29-37` | Config par salon, éditable en /admin |
| Mots-clés d'enrichissement de recherche | `brief2-search-specs.ts:63` | Config par salon |
| Catégories de signaux (`SIGNAL_CATEGORIES`) | `article-relevance.classifier.ts:22` | Config par salon |
| Stopwords sectoriels (`STOPWORDS`) | `news-verification/exhibitor-name-match.util.ts:11` | Config par salon |
| User-agent `silmoparis.com` | `news-verification/article-page-fetcher.ts:31` | Dérivé du site salon |
| Params numériques (365 j, 3 articles, 0.5, MEDIUM) | `brief2-news-pipeline.service.ts:21-30`, `article-recency.util.ts:11`, `article-relevance.classifier.ts:19-20` | Config par salon (défauts conservés) |

### Bloc B — Prompts métier truffés de « Silmo » 🔴
- Fichiers : `back/prompts/system.md`, `action-plan.user-brief1.md`, `user-brief2.md`,
  `user-pitch.md`, `user-mail.md`.
- DB : table `Prompt` + migration `20260618000000_provision_user_mail_default_prompt`.
- Catalogue placeholders : `prompt-placeholders.catalog.ts`.
- Action : templatiser avec `{salon.nom}`, `{salon.industrie}`, `{salon.vasFamilies}`,
  `{session.year}` injectés depuis `ExpoSession`.

### Bloc C — Fallbacks « SILMO PARIS 2026 » en dur
- `back/src/lib/data-paths.ts:75,162,163`
- `back/src/lib/current-datalake-session.ts:7-8`
- `front/src/lib/active-salon.ts:8-24`, `front/src/lib/session-year.ts`
- `vas_recommender/config.py:49-50,107`
- `back/.env.example:3-8`

### Bloc D — Libellés i18n front figés au salon 🔴
- `front/src/locales/{fr,en}/home.json`, `salespeople.json`, `exhibitors.json`
- `admin.json:246-251` : liste de salons en dur → doit venir de la query `sessions`
- Composant `ExhibitorSilmoPerformanceSection` à paramétrer

### Bloc E — Tables non scopées par session ⚠️ (recadré le 2026-06-23)
Après vérification du code, l'audit initial surestimait ce bloc :
- **`Setting`** : ✅ **déjà scopé** pour ce qui compte. Les prompts actifs utilisent une
  clé composée `${sessionId}:activeSystemPromptId` (`sessionPromptSettingKey`,
  `session-prompt-seed.service.ts:77`) avec fallback legacy. Pas besoin de changer la PK.
- **Réglages LLM globaux** (`llmMode`, `modelTier`, `modelTemperature`, `searchTemperature`) :
  globaux à l'instance, pas par salon. ⚖️ **Décision** : les laisser globaux (config technique
  d'instance, pas donnée métier de salon) — sauf demande contraire.
- **`LlmAttachment`** (`schema.prisma:255`) : 🔴 **vrai problème**. Aucun `sessionId` ;
  `getEnabledSignedUrls(language)` filtre par langue mais **pas par session** → un fichier
  uploadé est partagé entre TOUS les salons. C'est le cœur du Bloc E à corriger.
- `Event` / `Order` / `OrderItem` / `Recommendation` : legacy orphelins (hors scope immédiat).

### Bloc F — Identifiants externes / divers ⚠️
- `back/src/lib/calypso-dossier-url.ts:1` : URL Calypso en dur
- Codes stand `BOS01`/`BOS02`, colonnes datalake (`dossier_id_kli`)

---

## 3. Architecture cible de la configuration par salon

Étendre `ExpoSession` (chemin le plus court : l'admin édite déjà cette entité via
`createSession`/`updateSession`) avec les champs de configuration Brief 2/news, puis
les charger via `SessionService` et les injecter dans le pipeline.

Flux d'injection Bloc A :
```
ExpoSession (DB) ──SessionService.getById(sessionId)──▶
  commercial-action-plan-generator.ensureBrief2ForExhibitor (a exhibitor.sessionId)
  ──▶ Brief2NewsPipelineService.generate({ searchDomains, searchKeywords, maxAgeDays, maxArticles })
        ──▶ buildBrief2SearchSpecs(name, url, { domains, keywords })
```

Les constantes actuelles (`OPTICAL_TRADE_PRESS`, etc.) restent comme **valeurs par
défaut / seed** (rétro-compatibilité quand le champ est vide).

---

## 4. Plan d'exécution

**Ordre retenu : B (cadrage) → A (implémentation) → reste selon priorité.**

1. **(b) Cadrage** — ce document. ✅
2. **(a) Bloc A — itération 1** : sortir la liste de sites + params de recherche
   Brief 2 vers `ExpoSession` + admin. Périmètre itération 1 :
   - `newsSearchDomains String[]` (défaut = `OPTICAL_TRADE_PRESS`)
   - `newsSearchKeywords String[]` (défaut = mots-clés d'enrichissement actuels)
   - `newsMaxAgeDays Int @default(365)`
   - `newsMaxArticles Int @default(3)`
   - Migration Prisma (fichier seulement, **non exécutée** — appliquée par l'équipe data)
   - GraphQL (`type ExpoSession` + inputs), `SessionService.create/update`
   - Front : fragment `ExpoSessionFields` + formulaire `manage-sessions-page.tsx`
3. **Bloc A — itération 2** : `signalCategories`, `nameStopwords`, `minConfidence`,
   `modelTier`, user-agent dérivé du site salon.
4. **Bloc E (P0)** : scoper `Setting` + `LlmAttachment`.
5. **Bloc B** : templatisation des prompts.
6. **Bloc D** : i18n dynamiques + liste de salons depuis GraphQL.
7. **Bloc C / F** : nettoyage des fallbacks et identifiants externes.

> ⚠️ Workflow migrations (schema-first, guide §10.2) : **ne jamais écrire le SQL à la
> main**. On édite `back/prisma/schema.prisma`, puis en **local**
> `cd back && npx prisma migrate dev --name <desc>` génère la migration + met à jour la
> base locale. Déploiement via `prisma migrate deploy` (wizards). `migrate dev` exige une
> base Postgres locale joignable.

---

## 5. Suivi (mis à jour au fil de l'eau)

Légende : ⬜ à faire · 🔶 en cours · ✅ fait

- ✅ (b) Cadrage : ce document
- ✅ (a) Bloc A — itération 1 : liste de sites + params recherche Brief 2 configurables
  - ✅ Schéma Prisma : champs `newsSearchDomains`, `newsSearchKeywords`, `newsMaxAgeDays`, `newsMaxArticles` sur `ExpoSession` (`back/prisma/schema.prisma:91-99`)
  - 🔶 Migration : **à générer par Prisma en local** (schema-first). Commande : `cd back && npx prisma migrate dev --name session_news_search_config`. Base locale indisponible dans ma session (Postgres `:5432` down). Prévoir un `UPDATE` de backfill pour réinjecter la presse optique sur la session SILMO (sinon sa liste démarre vide → passe presse pro désactivée).
  - ✅ `brief2-search-specs.ts` : `buildBrief2SearchSpecs(name, url, config?)` paramétrable + `DEFAULT_ENRICHMENT_KEYWORDS` ; passe presse pro / requête enrichie désactivables (liste vide)
  - ✅ `Brief2NewsPipelineService` : params `searchDomains` / `searchKeywords` propagés
  - ✅ `commercial-action-plan-generator.ts` : chargement de la config session (`expoSession.findUnique`) injecté dans le pipeline
  - ✅ `SessionService.create/update` : gestion des 4 nouveaux champs
  - ✅ GraphQL schema + fragment + codegen régénéré (back / front / graphql)
  - ✅ Front : `SessionNewsConfigDialog` (`components/sessions/`) + bouton « Recherche d'actus » dans `manage-sessions-page.tsx` + i18n fr/en
  - ✅ Tests : 9 cas `brief2-search-specs.spec.ts` (config par salon) ; suite CAP/brief2/session verte (141 tests). Front `tsc -b` OK, back typecheck OK sur le périmètre touché.
- ✅ Bloc A — itération 2 : `newsSignalCategories`, `newsNameStopwords`, `newsMinConfidence` configurables par salon, éditables dans le même dialog admin.
  - ✅ `article-relevance.classifier.ts` : `DEFAULT_SIGNAL_CATEGORIES` exporté, taxonomie injectée au prompt paramétrable ; `minConfidence` déjà propagé
  - ✅ `exhibitor-name-match.util.ts` : `DEFAULT_NAME_STOPWORDS` exporté, `significantNameTokens`/`exhibitorNameMatches` acceptent un Set de stopwords
  - ✅ `news-verification.service.ts` : `nameStopwords` propagé (Set construit 1×) ; `brief2-news-pipeline.service.ts` + generator propagent `signalCategories`/`nameStopwords`/`minConfidence`
  - ✅ Schéma + GraphQL + codegen + SessionService + dialog front + i18n
  - ✅ Tests : `exhibitor-name-match.util.spec.ts` (15) ; **suite back complète 78 suites / 426 tests verte**
  - ↪️ Reportés au **Bloc F** : `modelTier` Brief 2, user-agent dérivé d'un champ `salonWebsiteUrl`
- ✅ Bloc E (P0 fuite de données) — `LlmAttachment` scopé par session (réglages LLM laissés globaux ; prompts déjà scopés).
  - ✅ Schéma : `LlmAttachment.sessionId` + relation `session` (`onDelete: Cascade`) + `@@index` ; `ExpoSession.llmAttachments`
  - ✅ `LlmAttachmentService` : toutes les méthodes scopées ; `ensureExists(sessionId, id)` via `findFirst` → deny cross-session (404)
  - ✅ Resolvers GraphQL (`llmAttachments(sessionId)` + 3 mutations) ; controller REST (upload : `sessionId` du form-data ; OCR : `?sessionId=`)
  - ✅ `commercial-action-plan-generator.ts` : les 3 appels `getEnabledSignedUrls` passent `exhibitor.sessionId`
  - ✅ Front : `llm-attachments-api.ts`, `admin-prompts-tab.tsx`, `admin-prompt-attachments-panel.tsx` (prop `sessionId`)
  - ✅ Tests : `llm-attachment.service.spec.ts` réécrit (scoping + deny cross-session) ; suite back 432 tests verte ; front OK
  - ⚠️ Migration `LlmAttachment.sessionId` **NOT NULL sur table existante** → si `expo_llm_attachment` a des lignes (prod), backfiller : `ADD COLUMN session_id TEXT` (nullable) → `UPDATE … SET session_id='silmo-paris-2026'` → `ALTER … SET NOT NULL` + FK/index. Peut être **combinée** avec la migration du Bloc A (`migrate dev --name multi_salon_news_and_attachment_scope`).

### ✅ Migration Bloc A (it.1 + it.2) — livrée
> Couverte par la migration A/B/E `20260624094429_multi_salon_news_attachment_and_salon_identity`
> (commit `c747909`). Voir « Migration A/B/E — committée » plus bas. Bloc conservé pour mémoire (instructions d'origine).

Les 7 champs `news*` ont été ajoutés à `ExpoSession` en une fois (it.1 + it.2 empilés).
**Une seule** migration couvre tout :
```bash
cd back && npx prisma migrate dev --name session_news_config
```
Puis `npm run codegen` (déjà fait) et commit migration + schéma.
**Backfill SILMO** (sinon ses listes démarrent vides → presse pro / mots-clés / catégories / stopwords par défaut perdus) : le plus simple, vu qu'il n'y a qu'une session, est de **re-saisir via le dialog admin** « Recherche d'actus ». `newsMinConfidence` a un défaut `0.5` → pas de backfill. Alternative : ajouter un `UPDATE … WHERE salon_name ILIKE '%silmo%'` dans la migration générée (data-migration, OK).

#### Valeurs par défaut SILMO à re-saisir (copier-coller dans le dialog admin)
Source : valeurs historiquement codées en dur, désormais défauts exportés
(`brief2-search-specs.ts`, `article-relevance.classifier.ts`, `exhibitor-name-match.util.ts`).

**Presse professionnelle** (`newsSearchDomains`, 7 domaines, un par ligne) :
```
acuite.fr
frequenceoptic.fr
eyewire.news
eyesoneyecare.com
ophthalmologytimes.com
reviewofoptometry.com
opticianonline.net
```

**Mots-clés d'enrichissement** (`newsSearchKeywords`, un par ligne) :
```
new product launch
acquisition
partnership
opening
```

**Catégories de signaux** (`newsSignalCategories`, 10, une par ligne) :
```
nouveau_produit
fusion_acquisition
nouveau_marche
changement_strategie
levee_de_fonds
ouverture
partenariat
distinction
bad_buzz
autre
```

**Mots vides du nom / stopwords** (`newsNameStopwords`, 46, un par ligne) :
```
the
and
of
le
la
les
de
du
des
group
groupe
vision
care
optical
optic
optics
optique
eyewear
eye
lens
lenses
verre
verres
sa
sas
inc
ltd
llc
gmbh
co
company
corporation
corp
international
france
europe
global
holding
holdings
club
association
exhibition
exhibitions
service
services
limited
```

**Nombres** : `newsMaxAgeDays` = `365` · `newsMaxArticles` = `3` · `newsMinConfidence` = `0.5`.
- ✅ Bloc B (prompts) — mécanisme `{salon.*}` + templatisation des références structurelles.
  - ✅ Schéma : `ExpoSession.sector` + `vasFamilies` (alimentent `{salon.secteur}` / `{salon.familles_vas}`)
  - ✅ `prompt-variables.builder.ts` : `loadSalonVars(sessionId)` → `{salon.nom, salon.nom_complet, salon.annee, salon.secteur, salon.familles_vas}`, injecté dans le contexte exposant, le pitch et le mail
  - ✅ `prompt-placeholders.catalog.ts` : catégorie `salon` + 5 entrées (visibles dans l'admin)
  - ✅ Prompts `.md` templatisés sur l'essentiel : `system.md` (titre, pilote, secteur, familles, ton, catalogue), `brief1`, `brief2`, `pitch` (rôle + wording), `mail` (objet, corps, signature)
  - ✅ GraphQL + SessionService + front (dialog élargi « Configurer » : secteur + familles VAS + ordre/i18n catégorie `salon`)
  - ✅ Tests : `prompt-template.service.spec.ts` (rendu `{salon.*}`) ; suite back 432 tests verte ; front OK
  - ↪️ **Restes à revoir avec Xavier** (contenu métier, n'affecte que les futurs salons car les prompts SILMO en DB sont inchangés) : exemples illustratifs (`SILMO TV`, `Silmo d'Or`, bloc exemple du `pitch` ≈ 22 occ.), noms de fichiers PDF joints (`infos_catalogue_vas_silmo_2026.pdf`…). Pour SILMO, re-seed des prompts requis pour profiter de la templatisation (sinon ses prompts DB gardent « Silmo » en dur, ce qui est correct pour lui).
  - ✅ **2026-07-03** : la clé de variable `{exposant.anciennete_silmo}` a été renommée `{exposant.anciennete_salon}` — `prompt-placeholders.catalog.ts` (doc admin, descriptions nettoyées du mot « Silmo » ailleurs aussi) + `prompt-variables.builder.ts` + les 3 templates `.md` par défaut (`brief1`, `mail`, `pitch`) référencent désormais la nouvelle clé. L'ancienne clé reste résolue en alias (même valeur) dans `prompt-variables.builder.ts` pour ne pas casser les prompts déjà en base (versions par défaut déjà seedées + versions personnalisées, ex. sur retromobile-2027) qui contiennent encore littéralement `{exposant.anciennete_silmo}`. Nettoyage du token côté contenu déjà seedé en DB = reste à faire si on veut aller au bout, cf. pattern « Nettoyer » dans `TODO_dead-prompt-placeholders.md`.
  - ⚠️ Migration : `ExpoSession.sector` + `vasFamilies` ajoutés → **3e** changement de schéma en attente. Une seule commande couvre A + E + B : `cd back && npx prisma migrate dev --name multi_salon_news_attachment_and_salon_identity`. Backfill SILMO : `sector = 'mondial de l'optique'`, `vasFamilies = ['BUSINESS','VISIBILITE','EXPERIENCE']` (via dialog admin « Configurer » ou UPDATE).
- ✅ Bloc D (i18n) — libellés dynamiques + nettoyage des libellés figés au salon.
  - ✅ Libellés vivants templatisés via interpolation `{{salon}}` (= `activeSession.displayName`, convention déjà en place pour `home.pageHeading`) :
    - `home.json` (`commercialTarget.sectionTitle`, `revenueLabel`) ← `session-commercial-target-section.tsx`
    - `admin.json` (`commercialObjectives.targetLabel`) ← `admin-commercial-objectives-tab.tsx`
    - `exhibitors.json` (`detail.lake.currentEditionCardTitle`) ← `exhibitor-silmo-performance-section.tsx`
    - `salespeople.json` (`colCaHorsVasDesc`, `colCaVasDesc`, `colSurfaceDesc`) ← `prioritized-accounts-table.tsx` ; `colFidelityDesc` rendu générique (« éditions du salon »)
    - `exhibitors.json` `fidelity.tooltipWithCount_*` : « Silmo » retiré (générique « édition(s) »)
  - ✅ Liste de salons en dur `admin.pilotSalon` (fr+en) : **supprimée** (zéro consommateur ; le switcher utilise la query `sessions`)
  - ✅ Clés i18n mortes hardcodées SILMO supprimées (fr+en) : `detail.salesAid.subtitle.silmoPerf`, `detail.salesAid.silmoTitle`, `detail.lake.silmoPerformanceTitle`, `detail.lake.nonVasSectionTitle` (vérifié : aucun usage statique ni dynamique)
  - ✅ Tests : front `tsc -b` OK, 107 tests vitest verts, JSON fr/en valides
  - ↪️ **Laissés volontairement** : `salespeople.colSurfaceStandNuDesc` (clé morte mais porte le code stand `BOS01` reporté) ; le nom de symbole `ExhibitorSilmoPerformanceSection` + `SALES_AID_SILMO_SECTION_KEY` (identifiants internes, non visibles) ; `PLAN_DOC_TITLE = "Aide à la vente — Silmo VAS"` (constante TS hors i18n, à revoir avec Xavier) ; contenus mock de `build-commercial-action-plan-content.ts`.
- ✅ Bloc C — centralisation des fallbacks salon en dur (stratégie « centraliser, comportement inchangé »).
  - ✅ Back : littéral `'SILMO PARIS 2026'` centralisé dans `data-paths.ts` (`FALLBACK_SESSION_LABEL` + `defaultSessionLabelFromEnv`/`defaultSessionIdFromEnv`) ; les 3 duplications de `data-paths.ts` supprimées ; `current-datalake-session.ts` réexporte (les ~20 imports legacy intacts)
  - ✅ Front : `active-salon.ts` **supprimé** (3 constantes mortes `ACTIVE_SALON_NAME`/`ACTIVE_DATALAKE_SESSION`/`_PREVIOUS` + `ACTIVE_SALON_ID`) ; repli bootstrap unique déplacé dans `active-session-storage.ts`, piloté par `VITE_DEFAULT_SESSION_ID` (repli `silmo-paris-2026`) ; `session-provider` tombe déjà sur `sessions[0]`
  - ✅ Front : regex SILMO de `session-year.ts` généralisée (1er token = marque salon, milieu = localisation) — 8 tests verts
  - ↪️ **Laissés** : `vas_recommender/config.py` (déjà 1 seule constante `DEFAULT_SESSION_CIBLE`, pilotée par env — rien à dédupliquer) ; `back/.env.example` (déjà documenté « Source de vérité : table expo_session »).
- ✅ Bloc F — config externe par salon (3 champs `ExpoSession`, périmètre validé avec Xavier).
  - ✅ Schéma : `salonWebsiteUrl String?`, `calypsoDossierBaseUrl String?`, `newsModelTier String?` (valeurs SMALL/MEDIUM/LARGE validées par l'enum GraphQL ; String pour éviter la friction enum Prisma↔GraphQL + migration plus simple)
  - ✅ GraphQL : `type ExpoSession` + `Create/UpdateExpoSessionInput` + fragment `ExpoSessionFields` + codegen (back/graphql/front)
  - ✅ Back : `buildNewsBotUserAgent(siteUrl)` (User-Agent neutre sans silmoparis.com par défaut, dérivé du site salon sinon) ; pipeline Brief 2 prend `salonWebsiteUrl` + `modelTier` (défaut `MEDIUM`) ; `coerceLlmModelTier` (export) ; générateur sélectionne et injecte les 2 champs
  - ✅ Front : `calypso-dossier-url.ts` prend l'URL de base par session (lien masqué si non configurée) ; 2 consommateurs (`recommendation-cart-sidebar`, `commercial-action-plan-sheet`) ; dialog admin « Configurer » étendu (site salon, URL Calypso, palier modèle) + i18n fr/en ; objet fallback `session-provider` complété
  - ✅ Tests : back 78 suites / 433 tests verts ; front `tsc -b` OK
  - ↪️ **Reportés** (choix Xavier) : codes stand `BOS01`/`BOS02` (requête SQL `exhibitor-azure.service` + `config.py`) et colonne datalake `dossier_id_kli` — plus risqués, probablement stables entre salons.

### ✅ Migration Bloc F — committée (`504993d`)
3 champs nullables ajoutés à `ExpoSession` : `salonWebsiteUrl`, `calypsoDossierBaseUrl`, `newsModelTier` (→ **pas de backfill requis**).
Migration `20260624064825_multi_salon_external_config` committée, contenant **uniquement** le `ALTER TABLE … ADD COLUMN` des 3 colonnes.
**Méthode (validée équipe DB)** : SQL isolé via `prisma migrate diff --from-schema <avant> --to-schema schema.prisma --script`, **pas** la sortie brute de `migrate dev` (qui embarque le drift hérité connu — index GIN tsvector `search_document`, DROP DEFAULT/RENAME cosmétiques — **à ne jamais committer ni déployer**). Voir mémoire [[prisma-migration-drift-convention]].
`prisma generate` + `npm run codegen` déjà faits. **Backfill SILMO** (re-saisie via dialog admin « Configurer ») pour profiter des liens Calypso + User-Agent salon :
- `salonWebsiteUrl` = `https://www.silmoparis.com`
- `calypsoDossierBaseUrl` = `https://a2601.atlas.calypso-event.net/cmxpsilmo/SILMO26/commerciaux/dossiers.htm`
- `newsModelTier` = laisser vide (= MEDIUM, comportement historique).

> ⚠️ La base dev perso de Xavier a un `migrate dev` antérieur qui a appliqué la **mauvaise** version (drift, sans colonnes) sous le même nom. Sur la VM : `rm -rf` le dossier non committé, `git pull`, puis `migrate reset` (base perso) pour appliquer proprement la version curatée.

### ✅ Migration A/B/E — committée (`c747909`)
Les colonnes des blocs **A** (7 `news_*`), **B** (`sector`, `vas_families`) et **E**
(`expo_llm_attachment.session_id` + FK + index) existaient dans `schema.prisma` + le client Prisma
généré mais **n'avaient jamais reçu de migration** (seul le Bloc F avait la sienne) → erreur runtime
**P2022** `column expo_session.sector does not exist` au démarrage.
Migration `20260624094429_multi_salon_news_attachment_and_salon_identity` générée via
`prisma migrate diff --from-config-datasource --to-schema`, **curatée** pour exclure le drift hérité
connu (DROP INDEX GIN tsvector, DROP DEFAULT, RENAME budget_tier) — cf. [[prisma-migration-drift-convention]].
Bloc E en pattern backfill-safe (ADD nullable → backfill `silmo-paris-2026` → SET NOT NULL).
Appliquée via `prisma migrate deploy`.

**Récupération base dev** : la base perso avait été vidée par un `migrate reset`. Restaurée depuis un
dump **STAGING** (`npm run admin` → `db` → `restore` → env **LOCAL**), puis `migrate deploy` a empilé
Bloc F + A/B/E sur les données réelles (5 salons : silmo/retromobile/sial, 5098 exposants). Procédure
restore+deploy notée en mémoire [[no-db-migrations]]. Les champs `news_*` / `sector` / `vasFamilies`
des 5 salons restaurés sont **vides** (dump antérieur à ces colonnes) → à re-saisir via le dialog admin si besoin.

### Notes / dette repérée hors périmètre
- Typecheck back : erreurs **préexistantes** non liées à ce chantier dans
  `scripts/import-prompts.ts` (Prompt create sans `session`), `scripts/sf-backfill-catalogue-vas.ts`,
  `src/reco/reco-job.service.spec.ts` (signatures). À traiter séparément.

### Journal
- 2026-06-23 — Audit initial + cadrage (étape b).
- 2026-06-23 — Bloc A itération 1 livré end-to-end (DB→back→GraphQL→admin), tests verts.
- 2026-06-23 — Correction workflow migrations (Xavier + guide §10.2) : schema-first, `migrate
  dev` en local, jamais de SQL à la main. Migration manuelle supprimée ; mémoire + plan corrigés.
- 2026-06-23 — Bloc A itération 2 livré (catégories de signaux, stopwords, seuil de confiance
  configurables par salon). Suite back 426 tests verte, front `tsc -b` OK. Migration Prisma
  (it.1 + it.2, 7 champs) à générer par Xavier : `prisma migrate dev --name session_news_config`.
- 2026-06-23 — Bloc E livré : `LlmAttachment` scopé par session (corrige la fuite inter-salon),
  réglages LLM laissés globaux. Back 78 suites / 432 tests verte, front OK. 2 migrations en
  attente (Bloc A news + Bloc E attachment) — combinables en un seul `migrate dev` ; attention
  au backfill `session_id` (NOT NULL sur table existante).
- 2026-06-23 — Commit `1d16eaf` (Blocs A + E). Puis Bloc B livré : mécanisme `{salon.*}`
  (champs `sector`/`vasFamilies` + builder + catalogue + dialog admin) et templatisation des
  références structurelles des 5 prompts. Restes métier (exemples, PDF) à revoir avec Xavier.
  3 changements de schéma en attente → une seule migration `multi_salon_news_attachment_and_salon_identity`.
- 2026-06-23 — Blocs **D + C + F** livrés (phase 2). D : libellés i18n dynamiques (`{{salon}}`) +
  suppression `pilotSalon` mort + nettoyage clés mortes SILMO. C : centralisation des fallbacks
  salon (back `data-paths`/`current-datalake-session`, front `active-salon.ts` supprimé +
  `VITE_DEFAULT_SESSION_ID`, regex `session-year` généralisée). F : 3 champs `ExpoSession`
  (`salonWebsiteUrl` → User-Agent Brief 2, `calypsoDossierBaseUrl` → lien Calypso par salon,
  `newsModelTier` → palier Brief 2). Back 433 tests verts, front `tsc -b` + 107 vitest OK,
  typechecks propres. **4e migration en attente** : `multi_salon_external_config` (3 champs
  nullable, pas de backfill obligatoire). Stand codes `BOS01/BOS02` + `dossier_id_kli` reportés.
- 2026-06-24 — Commits `b0de022`/`905a5af`/`4587f41` (C/F/D). Migration Bloc F générée :
  un `migrate dev` initial a ressorti le **drift hérité** (tsvector + DROP DEFAULT/RENAME) sans
  les colonnes (branche distante en retard). Équipe DB consultée → drift connu/intentionnel,
  convention = curater, jamais committer la sortie brute. Migration `20260624064825_multi_salon_external_config`
  isolée via `migrate diff` (3 colonnes seules) et committée (`504993d`). Mémoire
  [[prisma-migration-drift-convention]] créée. Reste : pousser la branche + `migrate reset` base dev VM.
- 2026-06-24 — **Migration A/B/E manquante détectée via erreur runtime P2022** (`column expo_session.sector
  does not exist`) : les colonnes des blocs A (7 `news_*`), B (`sector`/`vasFamilies`) et E (`session_id`)
  n'avaient jamais été générées (seul le Bloc F l'avait été). Migration `20260624094429_…news_attachment_and_salon_identity`
  créée par `migrate diff` curaté (drift exclu) + Bloc E backfill-safe, appliquée par `migrate deploy`,
  committée + poussée (`c747909`). Base dev (vidée par un `migrate reset`) re-provisionnée depuis un dump
  **STAGING** via `npm run admin` → `db restore` → LOCAL puis `migrate deploy` (5 salons, 5098 exposants).
  Procédure restore+deploy validée et notée en mémoire [[no-db-migrations]].
