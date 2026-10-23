# Audit de complétude multi-salon (multi-tenant)

> Objectif : vérifier si la sortie du prototype mono-salon **SILMO** vers le
> **multi-salon** est complète, après les blocs A→F (voir
> `multi-salon-migration-plan.md`) et la série de MR de cloisonnement.
> Question posée : « a-t-on trouvé et bouché tous les trous, oui ou non ? »
>
> Audit réalisé les 30 juin – 1 juillet 2026 (worktree isolé + workflows multi-agents,
> recherche par dimension → vérification adversariale de chaque finding → critique de couverture).
>
> **Mise à jour 2026-07-02 :** la décision d'autorisation par salon (§3) a été **tranchée,
> implémentée et mergée dans `dev`** (MR !26).
>
> **Mise à jour 2026-07-03 :** le bug HIGH §4.1 (grille catalogue SILMO) a été **corrigé et
> mergé dans `dev`** (MR !27) — la grille hardcodée et tout le mécanisme de seed ont été
> supprimés, les réglages catalogue sont désormais pilotés **uniquement par la page admin**.
> Restent ouverts : les libellés cosmétiques §4.2–4.5 et la couture PowerBI §5.
>
> **Mise à jour 2026-07-03 (bis) — vérification déploiement + prompts :** le commit déployé
> sur **staging** (`4dd350c`) contient bien les merges de §3 (`86c1346`, MR !26) et de §4.1
> (`3009ba9`, MR !27) → les deux fixes sont **en production sur staging**, pas seulement dans
> `dev` (le point « reste à déployer » du §7 est caduc pour ces deux items). Par ailleurs,
> §4.3 (help text « Silmo » dans l'éditeur de prompts) a été **traité mais pas encore
> committé** : le fix vit dans le working tree local (non indexé), donc **absent de `dev`**
> tant qu'il n'est pas commit + mergé. §5 reste inchangé/ouvert — détail en §5 et §7.
>
> **Mise à jour 2026-07-03 (ter) :** §4.2, §4.4 et §4.5 (les 3 derniers libellés/exemples
> cosmétiques) ont été **corrigés** sur la branche `fix/multi-salon-cosmetic-cleanup`
> (worktree `.claude/worktrees/fix-multi-salon-cosmetic-cleanup`, base `origin/dev`,
> 3 commits). Avec §4.3, il ne reste plus que **§5 (PowerBI/Salesforce/recommender)** ouvert
> dans tout l'audit.
>
> **Mise à jour 2026-07-03 (quater) :** **MR !31 mergée dans `dev`** (pipeline CI vert,
> merge `ff31073`) — §4.2/§4.4/§4.5 sont maintenant dans `dev`. Branches supprimées partout
> (repo auto via `--remove-source-branch`, Mac worktree + branche locale). §4.3 a été mergé
> séparément dans `dev` par Xavier (`fix/admin-placeholders-silmo-key`, merge `14c3a8b`,
> juste avant !31). **Il ne reste donc plus que §5 (PowerBI/Salesforce/recommender) ouvert
> dans tout l'audit.** Reste à déployer sur staging (cf. §7).

---

## 1. Verdict

**Sur le risque grave — fuite de données entre salons : bouché.** Vérifié sur la
migration mergée dans `dev` **et** sur les 30 commits ajoutés à `dev` depuis. Aucune
fuite cross-salon confirmée. `sessionId` est toujours propagé jusqu'aux requêtes ; les
vues SQL du datalake sont paramétrées par session, le stockage fichier/cache est
partitionné par slug de session, le cron reco boucle sur les sessions actives et le
recommender est paramétré par salon. Deux commits récents **améliorent** même
l'isolation (cf. §6).

**Ce qui reste n'est PAS une fuite de données**, et tout est réglé sauf une couture de
reporting à vérifier hors code (§5). La décision d'autorisation, le bug catalogue et tous
les libellés cosmétiques (§3, §4.1–4.5) sont corrigés et mergés dans `dev`.

| Axe | État | Confiance |
|---|---|---|
| Cloisonnement des **données** (un salon ne lit jamais les lignes d'un autre) | ✅ **Solide** | Élevée |
| **Autorisation** par salon (empêcher de *demander* un salon non assigné) | ✅ **Tranchée + implémentée** (mergé `dev`, MR !26) | Élevée |
| **Hardcodé SILMO** résiduel (fonctionnel + cosmétique) | ✅ **§4.1 à §4.5 tous corrigés et mergés dans `dev`** | Élevée |
| **Reporting** PowerBI (hors périmètre code) | ❓ **À vérifier** | — |

---

## 2. Méthodologie

- **Worktree isolé** `comexposium-mt-audit` (branche jetable `audit/multi-tenant-scan`),
  d'abord sur `fix/prompts-multisalon-desilmoize` puis repointé sur `origin/dev`.
- **Passe 1** — audit large sur la base `4aa6169` : 7 dimensions en parallèle
  (requêtes non scopées, hardcode SILMO, autorisation, collisions d'ID, front,
  recommender Python, prompts/seeds).
- **Passe 2** — audit **diff-scopé** sur les 30 commits présents dans `dev` mais absents
  de la base de la passe 1 (`4aa6169..origin/dev`, pointe `c6aec36`) : angle mort de la
  passe 1, 6 clusters ciblés sur les 27 fichiers de code modifiés.
- Chaque finding candidat est **revérifié de façon adversariale** (un second agent rouvre
  le fichier réel et tente de le réfuter), puis un **critique de couverture** cherche les
  zones non examinées.
- Modèle de menace pondéré : plateforme **déployée sur intranet uniquement**.

Chiffres : passe 1 = 15 candidats → 6 défauts réels distincts + 9 faux positifs écartés.
Passe 2 = 1 candidat → 0 confirmé (diff propre).

---

## 3. Le point central : l'autorisation par salon — ✅ TRANCHÉE + IMPLÉMENTÉE

> ✅ **Décision (2026-07-02).** Règle retenue : un commercial (`SALES`) ne voit **que les
> salons auxquels il est assigné** — assigné = il a **≥ 1 compte affecté** (principal ou
> secondaire), le **même prédicat que le sélecteur** `listForSalesperson`. MANAGER/ADMIN
> restent **globaux** (modèle « admins globaux » conservé). Prévu pour X salons par
> commercial demain sans changement.
>
> **Implémentation (mergé `dev`, MR !26, merge `86c1346`, commit `30d739f`) :** nouvelle
> primitive `SessionService.resolveForScope(scope, sessionId)` + `assertScopeCanAccess`,
> appliquée aux **8 resolvers salon-wide** listés ci-dessous → `403` pour un SALES non
> assigné, et **fin des `guards=0`** (authentification désormais exigée). Les resolvers déjà
> filtrés au niveau exposant et les resolvers admin (MANAGER/ADMIN only) sont inchangés.
> Suite back **489/489** verte, dont **7 tests** (`session.service.spec.ts`) ; aucun
> changement de schéma GraphQL. Détail : mémoire projet `multi-tenant-audit-2026-07.md`.
>
> Le constat d'origine ci-dessous est conservé pour mémoire.

**Fait technique (confirmé).** `RequestScope` (`back/src/auth-scope/auth-scope.service.ts:8`)
= `{ user, role, salespersonId }` — **aucune liaison utilisateur ↔ salon**. C'est le modèle
documenté « admins globaux / auth SANS session ». De nombreux resolvers qui prennent un
`sessionId` ne vérifient rien : sur ~34 resolvers scopés, **~15 ont `guards=0`** (pas même
une authentification), dont :

- `back/src/graphql-api/session-revenue-query.resolver.ts`
- `back/src/graphql-api/session-vas-kpis-query.resolver.ts` (`sessionVasPenetration`, `sessionVasAverageBasket`)
- `back/src/graphql-api/session-commercial-objective-query.resolver.ts`
- `back/src/graphql-api/salesperson-commercial-objective-query.resolver.ts`
- `back/src/graphql-api/vas-catalog-tree-query.resolver.ts`
- `back/src/graphql-api/product-query.resolver.ts`
- (+ `commercial-action-plan` query/mutation, `exhibitor-brief-set` query/mutation,
  `exhibitor-current-edition-non-vas`, `exhibitor-financial-profile`,
  `exhibitor-session-line-items`, `exhibitor-session-rollups`, `recommendation-cart` query/mutation)

Les resolvers qui *ont* un garde (`requireRoleSalesperson`, etc.) ne vérifient que le
**rôle global**, jamais **quel salon** l'appelant a le droit de voir.

**La tension.** La MR `4b6f83e` (« restrict salon selector to a salesperson's assigned
salons ») introduit, pour les commerciaux, une notion de « salons assignés »
(`SessionService.listForSalesperson`) — mais **uniquement dans le sélecteur (liste)**,
pas sur les resolvers de données. D'où l'incohérence :

- Si les commerciaux **doivent** être limités à leurs salons côté serveur → toute cette
  famille de resolvers est un trou (un commercial peut lire le CA, la pénétration VAS, les
  objectifs de n'importe quel salon en passant son `sessionId`), et le fix « sélecteur »
  n'est appliqué qu'à moitié.
- Si la restriction n'est **que de l'UX** (intranet, utilisateurs internes de confiance) →
  rien de tout ça n'est un trou.

> 👉 **Réponse retenue + livrée :** on bloque les SALES côté serveur sur leurs salons
> assignés. Les 8 resolvers salon-wide (`sessionRevenue`, `sessionVasPenetration`/
> `AverageBasket`, `sessionCommercialObjective`, `salespersonCommercialObjectives`,
> `vasCatalogTree`, `products`/`product`, `sessionSecondarySalespeople`,
> `productAudienceSegments`) passent désormais par `resolveForScope`/`assertScopeCanAccess`,
> et les `guards=0` exigent maintenant l'authentification. Voir l'encadré en tête de §3.

---

## 4. Défauts confirmés (indépendants de la décision §3)

### 4.1 ✅ CORRIGÉ (était 🔴 HIGH) — La grille produits SILMO appliquée par défaut à TOUS les salons

> ✅ **Corrigé (2026-07-03, mergé `dev`, MR !27, merge `3009ba9`, commit `03e6c61`).**
> Décision retenue après discussion : ces réglages (`availableForAnalysis` /
> `availableForSalonPriorities`) **n'ont rien à faire dans le code** et doivent être pilotés
> **uniquement depuis la page admin** dédiée. Le mécanisme de seed a donc été **entièrement
> supprimé** (fichiers `product-catalog-default-settings.ts` = la grille, et
> `product-catalog-settings-import.ts` = le seed ; retrait de l'appel dans
> `generated-catalog-import.ts`). Vérification en passant : le script CLI
> `data:sync-catalog-settings` était **encore pire** (réalignait la grille sur **tous** les
> produits actifs, sans aucun scoping salon) → supprimé aussi.
>
> **Comportement obtenu :** l'import ne crée plus aucune ligne `ProductCatalogSetting`. Un
> produit reste **masqué par défaut** (absence de ligne, gérée par les lectures
> `catalogSetting: { is: { availableForAnalysis: true } }`) jusqu'à ce qu'un admin l'active
> via `updateProductCatalogSetting` (MANAGER/ADMIN, seul écrivain). Le bug d'écrasement
> disparaît **par construction** (l'import n'écrit plus rien). Suite `data-import` verte
> (30/30), pas de changement de schéma. Données staging/prod inchangées (déjà curées à la
> main pour les 2 salons vivants).
>
> Le constat d'origine ci-dessous est conservé pour mémoire.

**Constat d'origine.** Les sets `SALON_PRIORITIES_CODES` / `HIDDEN_FROM_ANALYSIS_CODES`
(`back/src/lib/product-catalog-default-settings.ts:30`) encodaient la « grille produits
validée le 22 mai 2026 » de SILMO. `ensureProductsCatalogSettings()`
(`back/src/data-import/product-catalog-settings-import.ts:57`, appelé sans garde par
`generated-catalog-import.ts:219`) appliquait ces valeurs à **chaque salon** à l'import.
Les codes Klipso (`PUBWEB_*`, `PUBEDIT_*`…) étant partagés entre salons, un produit de
retromobile-2027 héritait du flag `availableForSalonPriorities` de SILMO → cela alimentait
ses « priorités salon » (`exhibitor-scored-product.service.ts:48`), et **chaque ré-import
écrasait la re-curation manuelle** de l'admin.

### 4.2 ✅ CORRIGÉ (était 🟠 MEDIUM) — Libellé « CA VAS 2026 » figé

> ✅ **Corrigé et mergé dans `dev`** (2026-07-03, commit `919234b`, MR !31, merge `ff31073`).
> `caVas` interpole désormais `{{year}}` (alimenté par
> `activeSession.year`, champ déjà exposé par `ExpoSessionFields`, via le hook
> `useActiveSession()`), même pattern que les libellés voisins `yoyDeltaWithYear` etc.
> `session2026Subsection` s'est avéré être une **clé morte** (plus aucun call site depuis le
> refactor `9d15832` "Refondre la fiche exposant") → supprimée plutôt que génériciée.
> Vérifié : typecheck front propre, suite `vitest` (116 tests) verte, pas de test cassé.
>
> Le constat d'origine ci-dessous est conservé pour mémoire.

**Constat d'origine.** `front/src/locales/{fr,en}/exhibitors.json:76` (rendu en dur dans
`front/src/components/exhibitors/exhibitor-identity-grid.tsx:90`)

Affiché pour tout salon/année, alors que les clés voisines utilisent déjà `{{year}}`. Même
fichier : `:265` « Session 2026 » / `session2026Subsection` également figé.

### 4.3 ✅ CORRIGÉ (était 🟠 MEDIUM) — Help text « Silmo 2026 » dans l'éditeur de prompts

> ✅ **Corrigé et mergé dans `dev`** (2026-07-03, branche `fix/admin-placeholders-silmo-key`,
> commit `a0613d0`, merge `14c3a8b`). Toutes les descriptions de
> `prompt-placeholders.catalog.ts` citant « Silmo » en dur ont été génériquées (ex.
> « résolu depuis la session en cours (ex. « Silmo », « Sial », « Rétromobile »…) »), et la
> clé `exposant.anciennete_silmo` a été renommée `exposant.anciennete_salon` dans
> `prompt-variables.builder.ts` (ancien nom conservé en alias pour ne pas casser les prompts
> déjà stockés en base) et dans les 3 templates `.md` par défaut (`brief1`, `mail`, `pitch`).
> Nettoyage du token déjà seedé en base = reste à faire si on veut aller au bout (cf. pattern
> « Nettoyer » dans `TODO_dead-prompt-placeholders.md`).
>
> Le constat d'origine ci-dessous est conservé pour mémoire.

**Constat d'origine.** `back/src/commercial-action-plan/prompt-placeholders.catalog.ts`
(lignes 65, 75, 80, 86, 91, 96, 140, 167, 173)

Descriptions statiques exposées via `promptPlaceholders`
(`app-settings-query.resolver.ts:39`, **sans `sessionId`**), rendues dans l'admin
(`admin-prompts-tab.tsx:870`) quel que soit le salon. Les *valeurs* des placeholders sont
correctement scopées ; seul le texte d'aide dit « Silmo ».

### 4.4 ✅ CORRIGÉ (était 🟢 LOW) — Le seed Brief 2 embarquait un exemple « optique »

> ✅ **Corrigé et mergé dans `dev`** (2026-07-03, commit `f737073`, MR !31, merge `ff31073`).
> L'exemple HOYA / Vision Monday / MiYOSMART
> remplacé par un exemple fictif neutre (« Groupe Meridian » / « La Lettre du Secteur »),
> même format 4 lignes, dans les 2 copies (`back/prompts/` + `data/input/prompts/`).
> Vérifié : les mentions HOYA restantes dans le repo (specs, fixtures) sont indépendantes de
> ce fichier de prompt, aucun test cassé.
>
> ⚠️ **Correctif repo seul insuffisant : le seed est idempotent par session**
> (`ensureSessionDefaultPrompts`, `session-prompt-seed.service.ts`) — une session déjà
> seedée garde son ancien contenu, le fichier `.md` ne sert qu'aux **nouvelles** sessions.
> Vérifié en base (dev perso + staging) : les 4 prompts `USER_BRIEF2` par défaut
> (`retromobile-2026`, `retromobile-2027`, `sial-paris-2026`, `silmo-paris-2026`) avaient
> l'ancien texte HOYA figé, identique octet pour octet sur les 2 bases (même `id`, même
> `md5(content)`). **UPDATE fait le 2026-07-03 sur dev ET staging** (remplacement exact,
> transaction, `RETURNING` vérifié : 4 lignes sur chaque base, nouveau hash identique).
> **Volontairement non touché :** les 8 versions personnalisées `USER_BRIEF2` de
> `silmo-paris-2026` (dont la plus récente, `user-brief2-prompt-2026-06-10-10-32`)
> contiennent aussi HOYA — mais c'est un exemple **optique retravaillé à la main par
> Xavier spécifiquement pour SILMO** (le vrai salon d'optique), pas un bug de propagation.
> Cohérent avec la convention déjà actée dans `multi-salon-migration-plan.md` : les prompts
> SILMO gardent leurs particularités, c'est correct pour lui.
>
> Le constat d'origine ci-dessous est conservé pour mémoire.

**Constat d'origine.** `data/input/prompts/action-plan.user-brief2.md:49-55` (+ copie
`back/prompts/action-plan.user-brief2.md`)

Le commit « variabilize » (`4aa6169`) a nettoyé `system.md` et `pitch` mais a oublié le
few-shot de Brief 2 (HOYA / Vision Monday / MiYOSMART). Chaque nouveau salon reçoit cet
exemple optique. Ancre de style seulement (le LLM ne résume que les articles fournis).

### 4.5 ✅ CORRIGÉ (était ℹ️ INFO) — Exemple `acuite.fr` dans le prompt de curation des sources

> ✅ **Corrigé et mergé dans `dev`** (2026-07-03, commit `3435c36`, MR !31, merge `ff31073`).
> `acuite.fr` / « média B2B de référence de
> l'optique » remplacé par un domaine et une raison neutres (`exemple-media.fr` / « média
> professionnel de référence du secteur »). La liste fonctionnelle `acuite.fr` de
> `brief2-search-specs.ts` (fixture de diagnostic légitime, différente) n'a pas été touchée.
>
> Le constat d'origine ci-dessous est conservé pour mémoire.

**Constat d'origine.** `back/src/commercial-action-plan/sector-source-discovery.service.ts:135`

Le prompt de curation (feature de découverte de sources sectorielles) utilise `acuite.fr`
(« média B2B de référence de l'optique ») comme exemple de format JSON, envoyé pour tous les
salons. Le secteur réel et les domaines candidats sont injectés dynamiquement, donc c'est un
exemple de format, pas un seed fonctionnel — biais léger tout au plus. À neutraliser si on
veut être propre.

---

## 5. Couture à vérifier hors périmètre code

> Revérifié 2026-07-03 : aucun commit depuis l'audit ne touche `powerbi.service.ts`,
> `sf-tasks.service.ts` (les 3 replis `defaultSessionIdFromEnv()` sont toujours là) ni
> `history_exclude_regex` dans `vas_recommender/config.py`. Les 3 points ci-dessous sont
> **inchangés**.

**PowerBI** (`back/src/powerbi/powerbi.service.ts`) — l'embed pointe un **rapport global**
via env (`PBI_GROUP_ID` / `PBI_REPORT_ID`), sans RLS par salon ni `effectiveIdentity`, et le
controller ne vérifie que l'authentification. Si le rapport lui-même n'est **pas** filtré par
salon côté Power BI → **fuite cross-salon dans la couche reporting**. À confirmer côté rapport.

Deux autres coutures, risque faible :
- **Push Salesforce** (`back/src/salesforce/sf-tasks.service.ts:379-382`) : repli sur
  `defaultSessionIdFromEnv()` (= SILMO) si `sessionId` omis sur un chemin d'écriture. La
  ligne préfère `exhibitor.sessionId`, donc risque étroit — à confirmer que tous les
  entrypoints passent bien un `sessionId` explicite.
- **Recommender** : `history_exclude_regex` (`vas_recommender/vas_recommender/config.py:186`)
  retombe sur un défaut « legacy SILMO » si un salon n'a pas son `groups-config.json`.
  Confirmer que le provisioning d'un salon écrit toujours ce fichier.

---

## 6. Ce qui est propre (et ce que les commits récents ont amélioré)

- **Passe 1** : `back-unscoped-queries` = 0, `back-id-collisions` = 0, `recommender` = 0.
  Les fixes « product id scopé session » et « exhibitor identity scopée session » sont
  complets ; aucun upsert/clé globale résiduel.
- **Passe 2** (30 commits récents) : diff propre, et **2 commits améliorent l'isolation** :
  - `2007068` (scope commercial objectives) **supprime** l'injection globale
    `FEATURED_SALESPERSON_EMAILS` qui fusionnait des commerciaux dans les objectifs de
    **tous** les salons, et passe par `listSecondarySalespeople(sessionId)` (scopé).
  - `068e5c5` (score homonymes) : le pool d'homonymes est construit `where: { sessionId }`
    → pas de débordement cross-salon.
  - `cdbc48c` (accents datalake) : le match `LIKE` accent-insensible reste ancré sur le
    `session_label_like` du salon cible (agrège les éditions d'un **même** salon, ce qui est
    voulu) — ne franchit pas deux salons différents.

**Non-issues confirmés :** `data/input/prediction_codemarketing.csv` (racine) est un mapping
de référence **volontairement global** (nom produit → code marketing, documenté
« session-agnostique »), pas de la donnée de salon. Le match accents datalake est sans effet
pour les salons vivants (`silmo` / `retromobile` / `sial` : aucun n'est sous-chaîne d'un
autre).

**Faux positifs écartés (passe 1, 9) :** la famille KPI/objectifs « rejetée faute de
cloisonnement authz » (en réalité = le même pattern que le §3, donc une décision, pas des
bugs isolés) ; `colSurfaceStandNuDesc` = i18n morte non rendue ; placeholders d'URL SILMO du
formulaire = simples hints d'input.

---

## 7. Prochaines étapes recommandées

1. ~~**Trancher §3**~~ → ✅ **FAIT (2026-07-02)**, mergé `dev` (MR !26). ✅ **Déployé sur
   staging** (vérifié 2026-07-03 : commit staging `4dd350c` contient `86c1346`). Cf. §3.
2. ~~**Corriger §4.1**~~ → ✅ **FAIT (2026-07-03)**, mergé `dev` (MR !27). ✅ **Déployé sur
   staging** (vérifié 2026-07-03 : commit staging `4dd350c` contient `3009ba9`). Cf. §4.1.
3. **Vérifier §5** (RLS PowerBI en priorité) — toujours ouvert, aucun changement depuis
   l'audit.
4. ~~Nettoyer les libellés cosmétiques §4.2–4.5~~ → ✅ **FAIT (2026-07-03), tout mergé dans
   `dev`** : §4.3 par Xavier (`fix/admin-placeholders-silmo-key`, merge `14c3a8b`) ; §4.2/§4.4/§4.5
   via MR !31 (branche `fix/multi-salon-cosmetic-cleanup`, merge `ff31073`). Branches
   supprimées partout (repo, Mac, VM vérifiée). **Reste à déployer sur staging.**

---

*Voir aussi : `multi-salon-migration-plan.md` (blocs A→F), mémoire projet
`multi-tenant-audit-2026-07.md`, `datalake-multi-salon.md`.*
