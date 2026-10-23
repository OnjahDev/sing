# Brief « Actualités exposant » (Brief 2) — Diagnostic & Plan de correction

> **Objet.** Ce document explique les dysfonctionnements constatés sur la génération du
> « Brief 2 — Actualités exposant », en donne le diagnostic technique, et propose un plan
> de correction par jalons.
>
> **Public.** Lisible par le client (sections 1 à 4, non techniques) **et** par l'équipe
> de dev (sections 5 à 10).
>
> **Statut.** V1 implémentée et committée (pipeline `search → verify → relevance →
> write` + dédup sémantique). Validée live sur 3 exposants. Reste optionnel : option A
> (date best-effort pour les exposants discrets).
>
> **Révision 2026-06-12.** Test live : l'agent `web_search` de Mistral s'est révélé
> trop lent (3-4 min) et instable (boucle de génération, JSON cassé, 0 référence
> structurée) pour la Phase 1. Décision D1 tranchée → la **recherche passe par l'API
> Tavily** (résultats datés en quelques secondes), derrière une interface
> `NewsSearchProvider`. Mistral ne sert plus qu'à la rédaction (Phase 2). Le pipeline
> devient **`search (Tavily) → verify (code) → write (Mistral)`**.
>
> **Révision 2026-06-16.** Test batch (10 exposants) sur l'étape **relevance**.
> Correctifs :
> 1. **Rapprochement verdict ↔ article par index 1-based** (avant : par URL). Le LLM
>    réécrit parfois l'URL fournie → le `get(url)` échouait, et l'ancien « bénéfice du
>    doute » (verdict introuvable → article **retenu par défaut**) gardait alors des
>    articles que le modèle avait pourtant jugés hors-sujet.
> 2. **Verdict absent → article exclu** (fin du bénéfice du doute).
> 3. **Garde-fou nom** : ajout de mots organisationnels génériques (`club`,
>    `association`, `service`, `exhibition`, `limited`…) aux *stopwords* — « CLUB
>    OPTICLIBRE » a pour cœur de marque « opticlibre », donc « Club 520 » est écarté ;
>    prompt du classifieur renforcé contre les **faux amis** (mot générique du nom).
> 4. **Robustesse** : `storyKey` / `category` tolèrent `null`. Le LLM les laisse parfois
>    vides sur un article non pertinent ; auparavant un seul `null` invalidait toute la
>    réponse Zod et **faisait échouer le brief entier**.
> 5. **Extraction de contenu** : `extractExcerpt` cible désormais le contenu principal
>    (`<article>` / `<main>`) et retire le *chrome* (nav, header, footer, barres de
>    partage). Avant, l'extrait servi au classifieur et au rédacteur commençait souvent
>    par du bruit (« Skip to main content… », « Share this article on Facebook… »).
>
> **Révision 2026-06-26.** Deux évolutions de configuration :
> 1. **Multi-salon.** Recherche, vérification et classification sont devenues configurables
>    **par salon** via `ExpoSession` (presse pro, fraîcheur, nb d'articles, seuil de
>    confiance, palier de modèle, site officiel du salon).
> 2. **Centralisation des défauts globaux.** Les réglages **identiques pour tous les salons**
>    ne vivent plus en base mais dans le fichier versionné
>    **`back/prompts/brief2-news-defaults.json`** (chargé au runtime, édité par un dev) :
>    **mots-clés de la passe #2**, **taxonomie de signaux** du classifieur, **socle
>    universel de stopwords** du garde-fou nom. Restent propres au salon : presse pro
>    (`newsSearchDomains`) et **stopwords sectoriels additionnels** (`newsNameStopwords`,
>    unis au socle au runtime — un salon ne peut qu'**ajouter**, jamais réduire le socle).
>    Les colonnes `news_search_keywords` et `news_signal_categories` ont été **supprimées**
>    (migration `brief2_centralize_global_news_config`). Côté /admin, la popup de config
>    salon n'expose donc plus les mots-clés ni la taxonomie ; seuls les champs réellement
>    par-salon restent éditables.
>
> **Révision 2026-06-30.** Chantier « sources sectorielles + robustesse » (diagnostic mené
> **en local** sur les 20 premiers exposants de **Rétromobile 2027** ; détail en **[§13](#13-diagnostic-rétromobile-2027--sources-sectorielles--robustesse-2026-06-30)**).
> Trois correctifs livrés (avec tests) :
> 1. **Chunking du classifieur de pertinence** (`article-relevance.classifier.ts`) : les
>    articles vérifiés partent au LLM par **lots de 10** au lieu d'un seul gros appel. Un lot
>    trop gros (ex. TOYOTA, 29 articles) faisait **timeouter Mistral (30 s)** et échouer tout
>    le brief. Verdicts rapprochés par index **propre au lot** puis reprojetés sur l'index
>    global ; dédup `storyKey` toujours appliquée sur l'ensemble fusionné.
> 2. **Filtre d'URL non-article AVANT verify** (`news-verification/article-url-filter.util.ts`) :
>    **PDF / documents / médias** écartés avant tout fetch. Les sources sectorielles (sites de
>    salon, fédérations, musées) renvoient beaucoup de PDF (plans d'expo, listes d'exposants)
>    qui passent le garde-fou nom mais ne sont pas des actualités.
> 3. **Extraction de date durcie + garde de plausibilité** (`article-published-date.util.ts`) :
>    ajout de sources faisant autorité (`og:article:published_time`, `parsely-pub-date`,
>    `sailthru.date`, `cXenseParse:recs:publishtime`, `publish-date`, `article:published`) et
>    **rejet des millésimes aberrants** (hors [2000, 2100], `dateModified` jamais utilisé).
>    **Politique de date inchangée et réaffirmée** : page > permalien (URL) > date moteur
>    (Tavily) en repli ; **toutes réelles, jamais inventées par le LLM** ; **fenêtre 365 j
>    conservée** (le repli Tavily reste légitime — c'est une vraie date, pas une hallucination).
>
> Plusieurs pistes ont aussi été **testées puis écartées** (requête en guillemets,
> enrichissement `extractTitle`, garde-fou « nom dans titre/chapô », date best-effort
> PR). Le récapitulatif complet — **capacités, limites et pistes testées (gardées ou
> non)** — est en **[§12](#12-capacités-limites--pistes-testées-réf-batch-2026-06-16)** :
> à lire avant de retenter une amélioration.

---

## 1. Rappel : à quoi sert le Brief 2

Dans la fiche exposant, la box **« Les actualités exposant »** propose au commercial de
générer (bouton **« Générer le brief »** / **« Régénérer »**) un résumé de **1 à 3
actualités récentes** sur l'exposant. Objectif : donner au commercial une **accroche
d'appel ou d'email** (« nous avons vu que vous lancez…, ce salon est parfait pour
promouvoir… »).

Les actualités vraiment utiles sont celles qui **déclenchent une prise de contact** :
nouveau produit, fusion/acquisition, nouveau marché, changement de stratégie, levée de
fonds, ouverture.

> **Revirement (2026-07-03).** Le *bad buzz* (procès, scandale, rappel produit…) a
> longtemps été gardé volontairement dans le brief, l'idée étant de laisser le
> commercial le « désamorcer » à l'appel. Constat terrain (ex. Volkswagen : le brief
> citait un procès en cours) : ce n'est pas ce que veulent les commerciaux — le brief
> doit **outiller la vente**, pas rappeler au client ses ennuis. Décision : ces
> actualités sont désormais **écartées à la vérification** (garde-fou mots-clés
> négatifs, voir §7 D6), avant même que le classifieur ne les voie. Le détail
> « §12.2 / faux positif groupe » plus bas et la catégorie `bad_buzz` de la taxonomie
> (§6) restent documentés pour l'historique mais ne reflètent plus le comportement
> voulu.

---

## 2. Les problèmes constatés (langage métier)

| # | Symptôme | Impact commercial |
|---|----------|-------------------|
| **P1** | Les articles remontés sont **trop vieux** (souvent plus d'un an). | Pour un salon annuel, une actu de >1 an est inutilisable comme accroche. |
| **P2** | Les **dates affichées sont fausses** (ex. un article du 21/06/2025 est daté 01/12/2025). | Le commercial perd toute confiance dans l'outil, et risque une accroche datée à tort. |
| **P3** | Certains articles sont **hors sujet** (pas le bon type d'actu, voire la mauvaise société homonyme). | Le brief n'est pas actionnable, ou pire, factuellement à côté. |

---

## 3. Diagnostic technique (la cause racine)

### 3.1 Une seule requête à qui on demande tout

Aujourd'hui, le brief est produit par **un unique appel** à l'IA (API Mistral
*Conversations*, agent `vas-websearch` avec le connecteur `web_search`). On demande au
modèle, **en un seul tour**, de :

1. trouver le site officiel de l'exposant, 2. fetcher ses pages news, 3. appliquer une
allowlist de sources, 4. vérifier que les URLs répondent, 5. **dater** chaque article,
6. dédupliquer, 7. **juger la pertinence commerciale**, 8. produire un JSON formaté.

C'est trop pour un seul tour : le modèle « fait au mieux » sur des tâches qui demandent
de la **vérification factuelle**, et personne ne contrôle le résultat derrière.

### 3.2 La seule donnée fiable est jetée

Techniquement, l'appel renvoie deux types de sorties : les **résultats de recherche
réels** (`tool.execution` — vraies URLs, métadonnées) et le **texte rédigé par le
modèle** (`message.output`). Le code ne conserve que le texte rédigé et **jette les
résultats de recherche réels** (ils sont seulement écrits dans les logs).

> Référence : `back/src/mistral/mistral-conversations.client.ts` →
> `extractLastMessageOutput()` ne lit que `message.output`.

**Conséquence directe :**
- **P2 (dates fausses)** → la date affichée est **devinée/mal lue par le modèle**, jamais
  extraite d'une source vérifiable. Comme on jette les résultats réels, aucune date n'est
  ancrée.
- **P1 (trop vieux)** → la recherche est lancée **sans contrainte de fraîcheur** ; on
  compte sur le modèle pour « filtrer par date à la lecture », ce qu'il fait mal.
- **P3 (hors sujet)** → la pertinence est jugée dans le même tour surchargé, sans étape
  dédiée, et sans garde-fou contre les **homonymes**.

### 3.3 Le « garde-fou HTTP 200 » est théâtral

Le prompt (`back/prompts/action-plan.user-brief2.md`, lignes 113-118 et 150-157) ordonne
au modèle de **tester chaque URL en HTTP 200** avant de la citer. Mais aucune vérification
HTTP réelle n'existe dans le code (`back/src` ne contient aucun contrôle de ce type) :
**le modèle affirme l'avoir fait**. C'est une consigne, pas un contrôle.

### 3.4 Des garde-fous déjà spécifiés… mais jamais implémentés

La documentation interne de l'équipe le prévoyait déjà. Le fichier
`knowledge/prompts-kit.md`, **§6 « Garde-fous transverses à câbler côté plateforme »**
(ligne 1150), liste explicitement des contrôles à faire **en code, en aval de l'IA** :

- vérification HTTP 200 obligatoire (URL en échec = actu exclue),
- **vérification fuzzy du nom de l'exposant dans l'URL (≥ 0,85)** pour éviter les
  homonymes,
- **nettoyage des URLs** (suppression des paramètres de tracking utm_*, ref, fbclid…),
- détection de mention concurrente / site corporate concurrent.

**Ces garde-fous n'ont jamais été implémentés.** Le prompt actuel a servi de solution
d'attente. Par ailleurs, même cette spec d'origine **ne couvrait pas la vérification de
la date de publication** — qui est pourtant au cœur de P1 et P2.

---

## 4. Pourquoi « améliorer le prompt » ne suffira pas

Les trois problèmes portent sur des **faits vérifiables** : une date *est* juste ou
fausse, un article *a* moins d'un an ou non, parle *de la bonne société* ou non. Or on
demande au modèle de **s'auto-certifier** sur des faits qu'on ne lui fournit pas de façon
fiable et qu'on ne revérifie jamais.

Tant que la date n'est pas **lue dans la page** et la fraîcheur **filtrée par le code**,
le modèle continuera de se tromper, quel que soit le soin apporté au prompt. **C'est un
problème d'architecture de récupération de l'information, pas de rédaction.**

---

## 5. Le principe de correction

> **Séparer la récupération/vérification (déterministe, faite par le code) de la
> rédaction (faite par l'IA).** L'IA ne rédige que sur des actualités **déjà filtrées
> par le code** sur la date, la fraîcheur et la pertinence — et **les dates lui sont
> fournies, jamais générées par elle**.

On passe de « on fait confiance au texte du modèle » à « on récupère → on vérifie en dur →
le modèle ne fait que résumer ce qui a survécu ».

---

## 6. L'architecture cible : `retrieve → verify → classify → write`

| Étape | Qui | Rôle |
|-------|-----|------|
| **1. Génération de requêtes** | IA (léger) | À partir du nom (+ variantes) et du domaine, produire des requêtes ciblées sur les signaux voulus (nouveau produit, acquisition, ouverture…). |
| **2. Récupération** | Code | Lancer la recherche **avec contrainte de fraîcheur** et **capturer les URLs réelles** (les `tool.execution` aujourd'hui jetés). |
| **3. Vérification** | Code (déterministe) | **Pré-filtre URL non-article** (PDF/doc/média écartés avant fetch), puis pour chaque URL : fetch de la page, **extraction de la vraie date de publication** (métadonnées JSON-LD / OpenGraph / `<time>` / slug URL), **filtre < 365 jours**, nettoyage de l'URL, **fuzzy nom exposant ≥ 0,85**, anti-concurrent, déduplication. |
| **4. Classification** | IA (juge, **par lots de 10**) | Classer chaque article restant sur une **taxonomie de signaux** et ne garder que les **actionnables** (sortie structurée). Le lotissement borne la taille de prompt (anti-timeout) ; la dédup `storyKey` reste appliquée sur l'ensemble. |
| **5. Rédaction** | IA (prompt actuel) | Rédiger le brief **uniquement** à partir de la liste vérifiée, **dates injectées**. Plus d'accès web brut → plus d'invention possible. |

> Le prompt de rédaction actuel (`action-plan.user-brief2.md`) est **conservé** : il est de
> bonne qualité pour la rédaction. On le décharge simplement de tout ce qu'il fait mal
> (chercher, dater, vérifier) pour ne lui laisser que ce qu'il fait bien (rédiger).

### Schéma du pipeline (implémentation réelle)

Le flux ci-dessous reflète le code de `brief2-news-pipeline.service.ts` (orchestrateur) et
de `brief2-search-specs.ts` (les 5 passes de recherche). GitHub/GitLab rendent ce diagramme
Mermaid nativement.

```mermaid
flowchart TD
    A["Nom exposant (+ site officiel si connu)"] --> B["buildBrief2SearchSpecs<br/>5 requêtes ciblées"]

    B --> S1["news — nom"]
    B --> S2["news — nom + signaux<br/>(launch, acquisition, opening...)"]
    B --> S3["general — nom"]
    B --> S4["general — allowlist presse pro optique<br/>(acuite.fr, eyewire.news...)"]
    B --> S5["general — domaine du site officiel<br/>(si connu en base)"]

    S1 & S2 & S3 & S4 & S5 --> P["NewsSearchProvider.search()<br/>moteur = Tavily — appels parallèles"]
    P --> D["dedupeByUrl — fusion des candidats datés"]

    D --> V["VERIFY (code, déterministe)"]
    V --> V0["pré-filtre URL non-article<br/>(PDF / doc / média écartés avant fetch)"]
    V0 --> V1["fetch des pages (parallèle)"]
    V1 --> V2["date réelle : JSON-LD / OpenGraph (+og:/parsely/sailthru/cXense) / time / slug URL<br/>garde de plausibilité (millésime 2000-2100)<br/>fallback = date du moteur"]
    V2 --> V3["gate fraîcheur : moins de 365 j"]
    V3 --> V4["nettoyage URL + garde-fou nom flou (≥ 0,85) + anti-concurrent"]

    V4 --> C0{"articles vérifiés ≥ 1 ?"}
    C0 -- non --> R["Repli : « Peu de signaux publics »"]
    C0 -- oui --> CL["CLASSIFY (LLM, par lots de 10)<br/>taxonomie de signaux + storyKey (dédup sémantique)<br/>rapprochement par index (propre au lot), exclusion si verdict absent"]

    CL --> C1{"articles pertinents ≥ 1 ?"}
    C1 -- non --> R
    C1 -- oui --> SL["slice(0, 3) — top 3 actus"]

    SL --> W["WRITE (LLM, webSearch:false)<br/>dates injectées, sortie JSON"]
    W --> OUT["Brief 2 rédigé"]
```

### Les 5 requêtes réellement envoyées au moteur

Détail exact des passes produites par `buildBrief2SearchSpecs(<NOM>, <site officiel?>)`
(`brief2-search-specs.ts`). Pour un exposant `<NOM>` (et son domaine `<site>` si connu en
base) :

| # | topic | `query` (chaîne exacte) | `includeDomains` |
|---|-------|-------------------------|------------------|
| 1 | `news` | `<NOM>` | — |
| 2 | `news` | `<NOM>` + mots-clés signaux **globaux** (`brief2-news-defaults.json`, mêmes pour tous) | — |
| 3 | `general` | `<NOM>` | — |
| 4 | `general` | `<NOM>` | allowlist presse pro **propre au salon** (`ExpoSession.newsSearchDomains`) ; pour SILMO : `acuite.fr`, `frequenceoptic.fr`, `eyewire.news`, `eyesoneyecare.com`, `ophthalmologytimes.com`, `reviewofoptometry.com`, `opticianonline.net`. Liste vide → passe désactivée |
| 5 | `general` | `<NOM>` | `[<site>]` — **uniquement si l'URL du site officiel est connue** (`Exhibitor.url_site`, aujourd'hui « n.c. » en prod) |

> **À noter.** Seule la passe **#2** enrichit la requête avec les **mots-clés de signaux
> globaux** (`brief2-news-defaults.json`, mêmes pour tous les salons) ; les autres n'envoient
> que le **nom brut**, et c'est l'**axe d'attaque** (index `news` vs `general`, allowlist,
> domaine) qui ouvre le recall — pas la formulation (cf. §12.3 : la requête en guillemets n'a
> rien changé). Exemple pour `NIDEK`, passe #2 (mots-clés FR, liste longue tronquée ici) :
> `NIDEK lancement produit nouveau produit nouvelle gamme … award prix ouverture`.
>
> Les passes #1 et #3 ont la **même chaîne** mais un index différent ; elles sont donc
> fusionnées pour un moteur sans index `news` dédié (cf. `collapseSpecs` dans les scripts de
> benchmark Linkup, §12.5).

### Appel Tavily : payload exact

Endpoint, en-têtes et corps envoyés par `TavilySearchProvider` (`tavily-search.provider.ts`).

**Requête HTTP** (une par passe, lancées en parallèle) :

```
POST https://api.tavily.com/search          ← TAVILY_BASE_URL (configurable)
Authorization: Bearer $TAVILY_API_KEY
Content-Type: application/json
```

Timeout `15 s` par appel (`TAVILY_TIMEOUT_MS`, via `AbortController`).

**Paramètres du corps JSON :**

| Param | Valeur | Présence | Source |
|-------|--------|----------|--------|
| `query` | la chaîne de la passe (cf. tableau ci-dessus) | toujours | spec |
| `topic` | `news` ou `general` | toujours | spec |
| `days` | `365` | **seulement si `topic=news`** | `maxAgeDays` (défaut `DEFAULT_MAX_AGE_DAYS = 365`) |
| `max_results` | `15` | toujours | `TAVILY_MAX_RESULTS` (env, défaut 15) |
| `search_depth` | `"advanced"` | toujours (en dur) | provider |
| `include_domains` | allowlist / domaine officiel | **seulement passes #4 et #5** | spec |

**Corps réels** (exemple `<NOM>` = `NIDEK`) :

```jsonc
// Passe #1 — news, nom brut
{ "query": "NIDEK", "topic": "news", "days": 365, "max_results": 15, "search_depth": "advanced" }

// Passe #2 — news, requête enrichie avec les mots-clés signaux GLOBAUX
// (brief2-news-defaults.json, mêmes pour tous les salons ; liste FR tronquée ici)
{ "query": "NIDEK lancement produit nouveau produit nouvelle gamme … award prix ouverture",
  "topic": "news", "days": 365, "max_results": 15, "search_depth": "advanced" }

// Passe #3 — general, AUCUNE borne de date (filtrée en aval au verify)
{ "query": "NIDEK", "topic": "general", "max_results": 15, "search_depth": "advanced" }

// Passe #4 — general + allowlist presse pro PROPRE AU SALON (ici SILMO : presse optique)
{ "query": "NIDEK", "topic": "general", "max_results": 15, "search_depth": "advanced",
  "include_domains": ["acuite.fr", "frequenceoptic.fr", "eyewire.news", "eyesoneyecare.com",
                      "ophthalmologytimes.com", "reviewofoptometry.com", "opticianonline.net"] }
```

**Ce qu'on ne passe PAS** (paramètres Tavily disponibles, volontairement non utilisés) :

- `time_range` / `start_date` / `end_date` : **aucune borne de date sur les passes `general`**.
  `days` ne couvre que `news` ; pour `general`, la fraîcheur est filtrée **en aval** (date lue
  dans la page au verify). Borner `general` accélérerait (moins de fetchs inutiles) mais
  risquerait d'exclure les **sources pro non datées par Tavily** (acuité, eyewire) — opportunité
  + risque à mesurer, voir §12.4-1.
- `exclude_domains`, `include_answer`, `include_raw_content`, `include_images` : non utilisés —
  on ne veut que les **résultats structurés bruts** ; la rédaction est faite en aval par le LLM.

**Réponse Tavily exploitée :** `results[].url`, `.title`, `.content` (→ `snippet`),
`.published_date` (→ `publishedDate`, surtout présent en `news`). Le reste est ignoré.

### Taxonomie de signaux (étape 4)

Taxonomie **globale** (`brief2-news-defaults.json` → `signalCategories`, identique pour tous
les salons) : `nouveau_produit` · `fusion_acquisition` · `nouveau_marche` ·
`changement_strategie` · `levee_de_fonds` · `ouverture` · `partenariat` · `distinction` ·
`bad_buzz` · `autre`. Tout le reste (rapports RSE, études annuelles, baromètres…) est écarté
ou relégué.

> `bad_buzz` reste dans la taxonomie (un article qui passe le garde-fou mots-clés négatifs
> — §7 D6 — mais que le LLM juge quand même comme un bad buzz plus diffus doit pouvoir être
> catégorisé), mais depuis 2026-07-03 la plupart des cas concrets (procès, scandale,
> faillite…) n'atteignent plus le classifieur : ils sont éliminés en amont, à la
> vérification, par une liste de mots-clés négatifs (`negativeKeywords`).

---

## 7. Décisions actées

| Réf | Décision | Choix retenu |
|-----|----------|--------------|
| **D1** | Infrastructure de recherche | **Tavily** (API de recherche dédiée, résultats datés en quelques secondes) derrière l'interface `NewsSearchProvider`. Tranché après échec live de l'agent `web_search` Mistral (trop lent/instable). |
| **D2** | Ambition | **Pipeline complet** `retrieve → verify → classify → write`, livré **par jalons**. |
| **D3** | Garde-fous §6 | **Implémentés**, priorisés : d'abord date + fraîcheur + nettoyage URL ; puis fuzzy nom + anti-concurrent. |
| **D4** | Définition de « récent » | **365 jours glissants**. |
| **D5** | Déclenchement & latence | **À la demande** (CTA, le commercial attend) → **cache par exposant** (déjà existant via `ensureExhibitorBrief2`) + **fetchs parallélisés**. Bascule possible en job asynchrone si la latence devient gênante. |
| **D6** | Qualité (2026-07-03) | **LinkedIn blacklisté** (tout sous-domaine, risque d'homonyme trop élevé — `article-url-filter.util.ts` → `isBlockedArticleDomain`) · **mots-clés négatifs** (procès, scandale, faillite…) écartés au verify, `bad_buzz` n'est plus un objectif produit (voir §2 et §6) · **garde-fou secteur** au classifieur : `ExpoSession.sector`/`vasFamilies` injectés au prompt de pertinence pour rejeter une actu d'une activité différente sous la même marque (ex. Yamaha moto vs piano) · ordre plus-récent-d'abord rendu **explicite** dans le prompt de rédaction (`action-plan.user-brief2.md`) pour qu'il ne soit pas cassé par la rédaction LLM. |

### Le point de bascule fournisseur (`NewsSearchProvider`)

Toute la Phase 1 passe par l'interface `NewsSearchProvider`
(`news-verification/news-search-provider.ts`). Le moteur concret est choisi en **un seul
point de branchement DI** (`NEWS_SEARCH_PROVIDER` dans `graphql-api.module.ts`). Changer de
fournisseur = écrire **un nouveau provider + sa config**, sans toucher au reste du pipeline
— l'interface a été pensée pour ça (« Tavily aujourd'hui, Exa ou Linkup demain »).

Candidats équivalents (recherche web structurée, filtrage par domaine, contrôle de
fraîcheur, profondeur de recherche) : **Tavily** (en place), **Linkup**, **Exa**. Deux
écarts à gérer si l'on remplace Tavily :

1. **Index `news` dédié.** Tavily distingue `topic: news` (presse datée mainstream) de
   `topic: general`. La stratégie actuelle s'appuie dessus (2 passes `news` + 3 `general`,
   voir le schéma §6). Un moteur **sans** index news (ex. Linkup, recherche unifiée)
   collapse les passes `news` en `general` filtrées par date → **re-valider le recall** via
   `back/scripts/diagnose-search-strategy.ts` avant de basculer.
2. **Date de publication dans la réponse.** Tavily renvoie `published_date` ; Linkup ne le
   fait pas. Impact **minime** : la date qui fait foi est lue **dans la page** au verify
   (`news-verification.service.ts` → `pageDate?.iso ?? toIso(candidate.publishedDate)`) ;
   la date du moteur n'est qu'un *fallback*. La fraîcheur reste imposée à la requête via la
   fenêtre de date (`days` chez Tavily ↔ `fromDate` / `toDate` chez Linkup).

> **Mesuré (2026-06-22).** Un benchmark Tavily vs Linkup sur le pipeline complet (**§12.5**)
> confirme que ces deux écarts ne sont pas bloquants : Linkup débloque même des exposants
> discrets que Tavily laisse en repli (HOYA : 0 → 9 actus retenues). Conclusion : **combiner**
> les deux moteurs plutôt que remplacer.

---

## 8. Découpage en jalons

### Jalon 1 — Ancrage de la date & de la fraîcheur *(le gain principal)*
- Capturer les URLs réelles (`tool.execution`).
- Module de **vérification de date** en code (extraction métadonnées) + **filtre < 365 j**.
- **Nettoyage des URLs** (strip tracking).
- Rédaction inchangée, mais **dates injectées et faisant foi**.
- ✅ Corrige **P1 (trop vieux)** et **P2 (dates fausses)**.

### Jalon 2 — Pertinence & fiabilité
- **Classifieur de pertinence** (IA, taxonomie de signaux, sortie structurée).
- **Fuzzy nom exposant ≥ 0,85** (anti-homonyme) + détection concurrent.
- ✅ Corrige **P3 (hors sujet & mauvaise société)**.

### Jalon 3 — Performance & finition
- Extension du **cache** par exposant + **parallélisation** des fetchs.
- Mesure du recall récent ; **bascule vers une API de recherche dédiée** si nécessaire.
- Option : passage du Brief 2 en **job asynchrone + polling** si la latence l'exige.

---

## 9. Ce qui existe déjà et qu'on réutilise

- **Cache** : `ensureExhibitorBrief2` génère ou réutilise un cache, avec un flag `force`
  (bouton « Régénérer »). On l'étend, on ne le réinvente pas.
- **Prompt de rédaction** : conservé comme étape 5.
- **Allowlist de sources** : déjà présente dans le prompt — on la fait respecter **en
  code** (comme prévu §6).
- **Spécification §6** de `prompts-kit.md` : sert de **cahier des charges** de la couche
  de vérification (on finit ce qui était prévu + on ajoute la vérif de date manquante).

---

## 10. Risques & points de vigilance

- **Latence (à la demande).** Le pipeline ajoute des appels et des fetchs ; mitigé par
  cache + parallélisation. Si insuffisant → job asynchrone.
- **Dépendance Mistral.** On démarre dessus ; la couche de vérification est **agnostique
  du moteur**, ce qui permet de changer de fournisseur de recherche sans tout réécrire.
- **Recall des actualités récentes.** Si Mistral remonte trop peu d'actus récentes malgré
  les filtres, on ajoute une API de recherche à filtre de fraîcheur natif (Jalon 3).
- **Coût.** Plusieurs appels IA par brief (requêtes + classification + rédaction) ; le
  cache par exposant limite la répétition.

---

## 11. Validation (run live — 2026-06-12)

Pipeline `search (Tavily) → verify → relevance → write` testé en conditions réelles
(back seul, sans front ni DB) sur 3 exposants :

| Exposant | Résultats Tavily | Vérifiés | Pertinents | Brief produit |
|----------|------------------|----------|------------|---------------|
| HOYA Vision Care | 40 | 1 | 1 | 1 actu (verres solaires polarisés) |
| EssilorLuxottica | 31 | 13 | 11 | 3 actus (acquisition Faro, lunettes Meta, T1 2026) |
| Safilo | 27 | 16 | 11 | 3 actus (rachat Spy+/Serengeti, T1, bénéfice annuel) |

**Conclusions :**
- **Architecture validée.** Précision parfaite (briefs 100 % sur l'exposant, aucune
  hallucination), dates fiables (extraites des pages), réponse en quelques secondes
  (vs 3-4 min avec l'agent web_search Mistral).
- **Le recall est proportionnel à l'actualité réelle de l'exposant**, pas un défaut du
  pipeline : un acteur très actif (EssilorLuxottica, Safilo) donne 11 articles
  pertinents ; un acteur discret en presse mainstream (HOYA) en donne 1. Le repli
  « Peu de signaux publics » couvre les exposants sans actu récente vérifiable.

**Refinements identifiés :**
1. ~~**Déduplication sémantique**~~ ✅ **Implémentée** — le classifieur de pertinence
   attribue un `storyKey` par fait d'actualité ; un même événement vu par plusieurs
   médias est fusionné (on garde l'occurrence la plus récente). Validé sur Safilo
   (rachat Spy+/Serengeti : 3 articles → 1).
2. **Trade-off date vs recall** (en attente) — les pages newsroom corporate sans date machine (ex.
   site officiel HOYA : lancement VisuPro, ouverture labo Ramsey) sont écartées par le
   gate de date. Surtout pénalisant pour les exposants discrets. Option : extraction
   de date « best-effort » depuis le texte, en dernier recours.
   *Test « site officiel » (2026-06-16) :* avec son domaine, **NOVACEL** passe de 0 à 2
   pages datées, tandis que **NIDEK** reste à 0 (14 pages officielles toutes `NO_DATE`).
   *Test « date best-effort PR » (3a, 2026-06-16) : **écarté**.* L'extraction de la
   dateline de communiqué PR n'a débloqué **0 article** sur les 10 comptes — les pages
   datées exposent déjà leur date (JSON-LD / moteur), et les pages `NO_DATE` de NIDEK
   sont des pages produit **sans** dateline PR. Le vrai blocage des exposants discrets
   est le **recall** (`NAME_MISMATCH`), pas la date. Voir [§12](#12-capacités-limites--pistes-testées-réf-batch-2026-06-16).
3. ~~**Faux positifs « bénéfice du doute »**~~ ✅ **Corrigé (2026-06-16)** — voir la
   révision en tête (rapprochement par **index**, **exclusion si verdict absent**,
   *stopwords* organisationnels). Validé sur le test batch : « World Cup » (Yahoo
   Sports) et « Club 520 » ne sont plus retenus pour « CLUB OPTICLIBRE ». Résiduel : un
   article du groupe (VSP/Marcolin) peut encore passer pour « MARCHON France ».

**Limite prod connue :** le modèle `Exhibitor` n'a **pas de champ site web**
(`exposant.url_site` = « n.c. »). Le lever « recall site officiel » est implémenté et
testé via le script, mais ne se déclenchera en prod qu'une fois l'URL du site
disponible en base.

---

## Annexe — Références code

| Élément | Emplacement |
|---------|-------------|
| Prompt de rédaction Brief 2 | `back/prompts/action-plan.user-brief2.md` |
| Appel Conversations (résultats jetés) | `back/src/mistral/mistral-conversations.client.ts` (`extractLastMessageOutput`) |
| Config web_search (`web_search` / `web_search_premium`) | `back/src/mistral/mistral.config.ts` |
| Agent web_search | `back/src/mistral/mistral-agent.provisioner.ts` |
| Génération / cache du Brief 2 | `back/src/commercial-action-plan/commercial-action-plan-generator.service.ts` (`ensureBrief2`) |
| Garde-fous spécifiés non implémentés | `knowledge/prompts-kit.md` §6 (ligne 1150) |
| Orchestrateur du pipeline Brief 2 | `back/src/commercial-action-plan/brief2-news-pipeline.service.ts` |
| Défauts GLOBAUX (mots-clés #2, taxonomie, socle stopwords) | `back/prompts/brief2-news-defaults.json` + loader `back/src/commercial-action-plan/brief2-news-defaults.ts` |
| Config PAR SALON (presse pro, stopwords additionnels, seuils, modèle, site) | `ExpoSession` (schema.prisma) ; édition /admin via `front/src/components/sessions/session-news-config-dialog.tsx` |
| Couche de vérification (verify) | `back/src/commercial-action-plan/news-verification/` |
| Pré-filtre URL non-article (PDF/doc/média) | `back/src/commercial-action-plan/news-verification/article-url-filter.util.ts` |
| Extraction de date (sources + garde de plausibilité) | `back/src/commercial-action-plan/news-verification/article-published-date.util.ts` |
| Classifieur de pertinence (relevance, **lots de 10**) | `back/src/commercial-action-plan/article-relevance.classifier.ts` + `article-relevance.schema.ts` (rapprochement par **index**) |
| Découverte auto des sources sectorielles | `back/src/commercial-action-plan/sector-source-discovery.service.ts` (remplit `ExpoSession.newsSearchDomains`) |
| Scripts de diagnostic Brief 2 | `back/scripts/test-brief2-pipeline.ts` (1 exposant), `batch-brief2-pipeline.ts` (lot), `diagnose-verify.ts` (étapes du verify), `diagnose-brief2-funnel.ts` (entonnoir complet, raison de rejet par article), `run-sector-discovery.ts` (découverte sources), `probe-sector-recall.ts` (apport sources, ciblé), `compare-brief2-tiers.ts` (A/B MEDIUM vs LARGE) |
| Benchmark moteurs Tavily vs Linkup (§12.5) | `back/scripts/compare-tavily-linkup.ts` (Phase 1 brute), `compare-pipeline-tavily-linkup.ts` (pipeline complet) ; provider `news-verification/linkup-search.provider.ts` |
| Déclenchement front (CTA) | `front/src/components/exhibitors/exhibitor-identity-briefs.tsx` |
| Cron reco (ne génère PAS les briefs) | `back/src/reco/reco-cron.service.ts` |

---

## 12. Capacités, limites & pistes testées (réf. batch 2026-06-16)

> **But de cette section :** servir de mémoire d'équipe. Avant de retenter une
> amélioration, vérifier ici si elle a déjà été testée et avec quel résultat.
> Test mené sur 10 exposants (CHINA OPTOMETRIC, YYC, MARCOLIN SPA, NOVACEL, SAFILO
> FRANCE, CLUB OPTICLIBRE, MARCHON FRANCE, SEAPORT SAS, NIDEK, HOYA VISION CARE).

### 12.1 Ce que le système fait bien (capacités)

- **Précision élevée quand il y a du signal** : Marcolin (rachat VSP, licence Gant),
  Safilo (Spy+/Serengeti, résultats, licences) → sélections justes, datées, sans
  hallucination.
- **Rejet du bruit** : « World Cup », « Club 520 », mentions périphériques de secteur
  ne sont plus retenus.
- **Dates fiables** : lues dans la page (JSON-LD / OpenGraph — incl. `og:article:published_time`,
  `parsely-pub-date`, `sailthru.date`, `cXenseParse` — / `<time>` / **date du slug d'URL**) ou,
  à défaut, fournies par le moteur ; jamais inventées par le LLM. **Garde de plausibilité**
  (millésime hors [2000, 2100] rejeté) + filtre de fraîcheur < 365 j.
- **Pré-filtre URL non-article** : PDF / documents / médias écartés **avant fetch** — évite les
  fetchs inutiles et le bruit des PDF de sources sectorielles (plans/listes d'exposants).
- **Classifieur lotissé** (lots de 10) : pas de timeout LLM sur les exposants très médiatisés
  (gros volume d'articles vérifiés), sans changer le résultat sur les petits volumes.
- **Recherche multi-sources** : `topic=news` (mainstream) **+ `topic=general` + allowlist
  presse pro optique** (`acuite.fr`, `eyewire.news`…) → ramène les actus du secteur que
  l'index news ignore. Recall ~2× plus de candidats, précision conservée en aval.
- **Dédup sémantique** : un même fait vu par plusieurs médias → une seule actu (storyKey).
- **Robuste** : un verdict LLM partiel (`storyKey`/`category` nuls) ne fait plus échouer
  le brief ; le rapprochement verdict↔article est déterministe (par index).

### 12.2 Limites structurelles connues (pas des bugs)

| Limite | Cause | Conséquence |
|--------|-------|-------------|
| **🧱 Sources pro à date non-machine** (le mur principal) | acuité, eyewire, eyesoneyecare exposent leurs actus mais **sans** JSON-LD/`<time>`, sans date d'URL, et `topic=general` ne porte pas de date moteur ; leur date texte (« Publié le ») est **ambiguë** (encarts sidebar) → inexploitable sans risquer P2 | Les vraies actus de NOVACEL, NIDEK, CLUB OPTICLIBRE remontent (recall OK) mais sont écartées au gate de date (`NO_DATE`) |
| **Exposants réellement sans presse** | YYC, SEAPORT : aucune source ne les couvre | Repli « Peu de signaux publics » — légitime |
| **Agrégateurs PR à contenu JS** | FT sert une coquille au bot (contenu en JS) | Date via moteur seulement |
| **Faux positif « groupe »** | Le LLM juge « principalement sur l'exposant » un article sur la maison mère | MARCHON France peut retenir une actu VSP/Marcolin — **limite-pertinent**, pas du bruit |
| **Instabilité du jugement LLM** | Non-déterminisme | Un même article jugé `actionable` un run, pas le suivant (ex. HOYA) |
| **Pas d'URL de site en base** | `Exhibitor.url_site` = « n.c. » | Le levier « recall site officiel » est codé/testé mais inactif en prod |

### 12.3 Pistes testées — gardées ou écartées

| Piste | Résultat | Décision |
|-------|----------|----------|
| Rapprochement verdict↔article **par index** (vs URL) | Tue le faux positif « bénéfice du doute » | ✅ **gardé** |
| **Exclure si verdict absent** | Fin du « bénéfice du doute » | ✅ **gardé** |
| **Stopwords** organisationnels (`club`, `association`…) au garde-fou nom | « Club 520 » écarté en amont du LLM | ✅ **gardé** |
| **Robustesse `null`** (`storyKey`/`category`) | Évite l'échec total du brief | ✅ **gardé** |
| **Nettoyage du *chrome*** dans `extractExcerpt` | Extrait propre → meilleure pertinence/rédaction | ✅ **gardé** |
| Prompt : neutraliser les **suffixes** du nom (Safilo = Safilo Group = Safilo France) | Répare la sur-restriction sur noms composés | ✅ **gardé** |
| **Recherche élargie** `topic=general` + allowlist presse optique | Ramène enfin acuité / eyewire / eyesoneyecare ; SAFILO gagne un article FR | ✅ **gardé** |
| **Date depuis l'URL** (`/2026-01-28/`) | Date fiable pour les slugs datés (eyesoneyecare, manilatimes) ; sûr | ✅ **gardé** (impact échantillon faible — slugs datés souvent vieux) |
| Prompt anti-faux-ami « entité EXACTE » | Sur-restreint les noms composés → SAFILO tombe à 0 | ❌ **retiré** (remplacé par la ligne suffixes) |
| Requête Tavily en **guillemets** | N'ouvre pas le recall (0 % → 0 %) ; gain de précision marginal | ❌ écarté |
| Enrichir **`extractTitle`** (twitter/h1) | Inutile sur agrégateurs PR (FT sans `og:title`/`<h1>`) | ❌ écarté |
| Garde-fou **« nom dans titre/chapô »** | Tue le résiduel MARCHON mais rate de vrais articles (HOYA/FT) | ❌ écarté |
| **Date best-effort** dateline PR (3a) | 0 article débloqué *à l'époque* (testé avant la recherche élargie) | ❌ écarté |
| **Date éditoriale texte** « Publié le » (étape 2) | acuité expose plusieurs « Publié le » (encarts sidebar) → impossible d'isoler la date de l'article ; eyewire n'a aucune date texte → **risque P2** | ❌ écarté |
| Date best-effort **généralisée** | Risque de réintroduire P1/P2 (dates de promo, copyright…) | ⛔ non tenté |
| **Moteur Linkup** en complément de Tavily (benchmark §12.5) | Pipeline complet : HOYA 0→9, SAFILO 6→9 actus retenues ; débloque la presse pro **datable** | 🔬 **piste forte** — combiner, pas remplacer — voir §12.5 |

### 12.4 Leviers restants (non faits, par valeur)

1. **Franchir le mur de la date sur les sources pro** (acuité, eyewire) — le seul vrai
   blocage restant pour NOVACEL / NIDEK / CLUB OPTICLIBRE. Pistes envisageables, toutes
   non triviales : extraction **DOM ciblée** par site (sélecteur de la date d'article ;
   fragile, à maintenir par source), **flux RSS** des sources clés (acuité publie peut-être
   un RSS daté), ou une **source de recherche qui renvoie la date** sur ces domaines.
   → **Linkup franchit partiellement ce mur** : il ramène davantage de presse pro datable
   (opticianonline, eyesoneyecare, frequenceoptic, prnewswire) que le verify sait dater.
   Sur HOYA, Tavily reste à 0 actu là où Linkup en sort 9. Benchmark complet : **§12.5**.
2. **Disposer de l'URL du site officiel en base** (`Exhibitor.url_site`) → active la passe
   newsroom déjà codée.
3. **Réduire l'instabilité LLM** (température, prompt plus directif, 2ᵉ vote sur
   `isActionable`) pour fiabiliser les cas à 1 article (HOYA).

### 12.5 Benchmark moteur de recherche : Tavily vs Linkup (2026-06-22)

> **Question.** Linkup (`api.linkup.so`) peut-il remplacer ou compléter Tavily en Phase 1 ?
> Outillage écrit pour ça (hors DI prod, Tavily intact) : `LinkupSearchProvider` +
> `LinkupSearchConfigService` (même interface `NewsSearchProvider`), et deux scripts —
> `back/scripts/compare-tavily-linkup.ts` (Phase 1 brute) et
> `back/scripts/compare-pipeline-tavily-linkup.ts` (pipeline complet). Clé `LINKUP_API_KEY`.

**Étape 1 — Phase 1 brute** (recall / précision proxy / date moteur ; sans fetch ni LLM ;
5 exposants) :

| Exposant | Tavily : fusionnés / %mention / datés | Linkup : fusionnés / %mention / datés |
|---|---|---|
| NIDEK | 57 / 53% / 27 | 38 / 97% / **0** |
| NOVACEL | 58 / 47% / 29 | 44 / 100% / **0** |
| MARCOLIN SPA | 51 / 75% / 27 | 45 / 98% / **0** |
| SAFILO FRANCE | 48 / 75% / 18 | 45 / 98% / **0** |
| HOYA VISION CARE | 53 / 58% / 23 | 41 / 100% / **0** |

À ce stade Linkup paraît **perdant** : **0 date** renvoyée (conforme à sa doc — pas de
`published_date`), profil de résultats orienté « entité / corporate » (Wikipedia, LinkedIn,
annuaires, pages produit). Sa « précision » 97-100% est un **artefact** (ce sont des pages
*sur* l'entité, pas des actualités ; il y rate les acquisitions que Tavily a). **⚠️ La
conclusion tirée de la seule Phase 1 est trompeuse — ne pas s'y fier.**

**Étape 2 — pipeline complet** `search → verify → classify` (actus **réellement retenues** ;
3 exposants ; classifieur SMALL) :

| Exposant | Tavily : cand. → vérif. → **retenus** | Linkup : cand. → vérif. → **retenus** |
|---|---|---|
| MARCOLIN SPA | 51 → 18 → **2** | 45 → 8 → **1** |
| SAFILO FRANCE | 47 → 16 → **6** | 40 → 12 → **9** |
| HOYA VISION CARE | 53 → 3 → **0** | 40 → 11 → **9** |
| **Total** | **8** | **19** |

**Retournement.** En bout de chaîne, Linkup est compétitif (SAFILO 9 vs 6) voire décisif :
sur **HOYA, Tavily tombe à 0** (repli « Peu de signaux publics ») là où **Linkup sort 9
actus** (LensPreview, VisuPro, Daynamic Pro, MiyoSmart, nominations…). Raison : Linkup
ramène la **presse pro optique datable** (`opticianonline.net`, `eyesoneyecare.com`,
`frequenceoptic.fr`, `prnewswire.com`, `invisionmag.com`) — précisément **le mur des sources
pro** du §12.2 / levier §12.4-1. Le verify sait dater ces sources, donc le « 0 date moteur »
de l'Étape 1 n'est pas bloquant.

**Pourquoi la Phase 1 trompe.** Le bon proxy n'est pas le recall/précision brut mais les
**actus datables retenues** : Linkup déplace le recall vers des domaines que le verify sait
dater → gain réel, invisible en Phase 1.

**Réserves.**
- **Faux positifs** chez Linkup : quelques pages profil/annuaire retenues avec date douteuse
  — page LinkedIn « Safilo » datée 2026-06-15 (date de scrape ?), annuaire Tracxn — **risque
  P2**. Le garde-fou date devra être resserré avant tout passage en prod. *(Mise à jour
  2026-07-03 : le volet LinkedIn de ce risque est neutralisé — `isBlockedArticleDomain`
  écarte désormais tout domaine `linkedin.com` avant le fetch, quel que soit le fournisseur
  de recherche derrière `NewsSearchProvider`. Le risque Tracxn/annuaires reste entier.)*
- Échantillon réduit (3 exposants), classifieur **SMALL** (prod = MEDIUM), un seul run
  (jugement LLM non déterministe).

**Décision / pistes.**
- **Ne pas remplacer Tavily par Linkup — les combiner.** Le pipeline fusionne déjà par URL
  (`dedupeByUrl`) → ajouter Linkup comme **passe de recherche supplémentaire** augmenterait
  le recall, surtout pour les exposants discrets en presse mainstream (HOYA, NIDEK, NOVACEL),
  le blocage n°1 non résolu.
- Avant prod : resserrer le garde-fou date (faux positifs LinkedIn/Tracxn), rejouer sur plus
  d'exposants avec classifieur MEDIUM, surveiller le coût (≈ 0,005 $/requête Linkup).
- Statut : **piste forte, à industrialiser** — provider + config déjà écrits, branchables via
  le point de bascule DI `NEWS_SEARCH_PROVIDER` (voir « Le point de bascule fournisseur », §7).

---

## 13. Diagnostic Rétromobile 2027 + sources sectorielles & robustesse (2026-06-30)

> **But.** Comprendre pourquoi le système paraît « très restrictif » sur un nouveau salon, et
> mesurer l'apport des **sources sectorielles auto-découvertes** + des correctifs de robustesse.
> Mené **100 % en local** (Tavily + Mistral, sans VM ni base) sur les 20 premiers exposants de
> Rétromobile 2027 via `back/scripts/diagnose-brief2-funnel.ts` (trace, par article, l'étape
> et la raison exacte d'acceptation/rejet).

### 13.1 L'entonnoir, chiffré

Run final (20 comptes, sources sectorielles actives, tous correctifs) : **~1090 candidats
uniques → ~187 vérifiés → ~33 pertinents → 17 retenus** (cap 3/compte). La perte se fait en
deux temps, tous deux agressifs :

- **VERIFY** (÷ ~5) : par ordre d'importance, **nom exposant absent** (~270, bruit sectoriel
  de la requête enrichie), **sans date vérifiable** (~170, surtout des homepages/index/annuaires
  — *pas* des articles), **page injoignable / 403** (~150), **hors fenêtre 365 j** (~170, contenu
  archivistique des sources classic-cars), **PDF écartés avant fetch** (~70).
- **RELEVANCE** (÷ ~6) : `isAboutExhibitor=false` est **le** goulot de précision (~110 des ~187
  vérifiés). C'est le critère « parle PRINCIPALEMENT de l'exposant ».

### 13.2 Deux archétypes d'échec (≈ 12 comptes sur 20 finissent à 0)

1. **Exposant de niche / inconnu du web** (Motikon, Boulevard Motorcar, Heijstee, Arte Lusso…)
   → la recherche ne ramène que des homonymes/bruit (« Motikon » → « Motive » l'IA). Problème de
   **recall** : aucune presse ne les couvre. Aucun levier modèle n'y change rien.
2. **Filiale France d'une marque mondiale** (TOYOTA FRANCE, FCA FRANCE, MG…) → beaucoup d'articles
   passent verify, mais le LLM les juge `about=false` car l'actu porte sur la marque **mondiale/US**,
   pas sur l'entité France. Problème de **précision** — résolu par les **sources FR** (voir 13.3).

### 13.3 Ce qui débloque : les sources sectorielles (recall) — *pas* le palier LLM

- La **découverte auto** (`run-sector-discovery.ts`, secteur « automobile de collection ») a
  retenu 7 domaines pour Rétromobile : `retromobile.com`, `ffve.org`, `revsinstitute.org`,
  `retrocalage.com`, `lva-auto.fr`, `journalauto.com`, `naammuseums.org`.
- Apport mesuré (`probe-sector-recall.ts`, requête ciblée par exposant) : **journalauto.com**
  porte de l'actu **FR datée** sur les filiales France → **TOYOTA FRANCE : 0 → 3 retenus**
  (« Toyota France veut relancer la machine », reprise de panneau, nomination ventes sociétés),
  **BROAD ARROW : 0 → 2** (vente inaugurale à Paris). C'est l'**input** qui corrige le
  `about=false`, pas un changement de modèle.
- **A/B MEDIUM vs LARGE** (`compare-brief2-tiers.ts`, mêmes articles vérifiés) : LARGE répare
  spectaculairement TOYOTA (0 → 15 `about=true`) **mais** est globalement **plus instable** —
  il tue le meilleur article de BROAD ARROW et élague des bons sur AUDI. **Conclusion : LARGE
  ciblé sur les filiales mondiales, pas en switch global.** Le critère `isAboutExhibitor` est
  instable aux deux paliers ; le retravailler vaut mieux que changer de modèle.

### 13.4 Les correctifs livrés ce jour (voir révision 2026-06-30 en tête)

Chunking du classifieur (anti-timeout), filtre PDF avant verify, extraction de date durcie +
garde de plausibilité. **Net sur le volume final : quasi stable** (la garantie de date et le
filtre PDF nettoient le bruit sans gonfler le compte) ; **net sur la qualité : positif** (plus
de timeout, dates toutes vérifiables, moins de fetchs inutiles). Les ±1-2 articles/compte d'un
run à l'autre sont de la **variance** (Tavily + jugement LLM non déterministes), pas un effet
des correctifs.

### 13.5 Leviers restants, par valeur

1. **Peupler `newsSearchDomains` par salon** (la découverte auto de cette branche) — levier #1
   du recall, surtout pour les filiales nationales et les acteurs locaux.
2. **Fiabiliser `isAboutExhibitor`** (prompt « filiale = marque-mère pour l'actu », ou LARGE
   ciblé sur les filiales mondiales) — le vrai goulot de précision.
3. **Sources classic-cars datables** : une partie du contenu sectoriel est archivistique
   (hors 365 j) ou en PDF (filtré) ; les sources qui publient de l'actu **datée** (journalauto)
   sont celles qui rapportent.

> **Rapports détaillés (versionnés).** Les instantanés de ce diagnostic — entonnoir complet
> article par article, comparatif MEDIUM/LARGE, domaines découverts — sont commités dans
> [`knowledge/brief2-analyses/`](brief2-analyses/) (voir son `README.md`). Régénérables à tout
> moment via les scripts ci-dessus (qui écrivent leurs sorties de travail dans `back/scripts/`).
