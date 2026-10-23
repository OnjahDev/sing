# TODO FIX — `session_nom_gc` NULL → fallback code analytique qui « cache la misère »

> **Statut : RÉSOLU (2026-07-24).** Fix mergé `11059eb fix(catalogue): fall back to session_nom when session_nom_gc is null` :
> - **Problème 1 (catalogue vide)** : repli SQL `COALESCE(NULLIF(TRIM(session_nom_gc), ''), session_nom)` dans les requêtes datalake + `extract.py`/`datalake.py`.
> - **Problème 2 (fallback front qui inventait le code analytique)** : suppression du `suggestedCodeAnalytique` dans `datalake-session-discovery.service.ts` + `manage-sessions-page.tsx`.
>
> Les renvois `// Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md` dans le code sont des marqueurs **WORKAROUND** documentant ce repli — à **conserver** tant que le Data Lake laisse `session_nom_gc` NULL pour certaines éditions. Diagnostic d'enquête historique conservé ci-dessous (2026-06-29, branche `feat/sector-source-auto-discovery`).

---

## TL;DR

Quand le Data Lake n'a **pas** renseigné `session_nom_gc` pour une édition (cas réel :
`RETROMOBILE 2027`, où `mvp_ai_vas_produit.session_nom_gc IS NULL`), deux choses cassent
à partir de **la même cause racine** :

1. **Catalogue vide (0 produit)** — le moteur reco filtre les articles sur `session_nom_gc`.
2. **Code analytique faux en base (`ARETROMOB27` au lieu de `ARETRO27`)** — l'auto-découverte
   du code analytique filtre *aussi* sur `session_nom_gc`, échoue, et **un fallback front
   fabrique silencieusement une valeur plausible mais fausse** au lieu d'alerter.

Le présent doc cible surtout le **problème (2) : le fallback silencieux**, mais documente
les deux car ils partagent la racine et doivent être traités ensemble.

---

## 1. Symptôme observé

- La session `retromobile-2027` existe et est active, mais **0 produit** dans l'app
  (constaté sur l'env dev *et* staging → cause systémique, pas un incident local).
- Son `code_analytique` en base vaut **`ARETROMOB27`**, alors que le Data Lake utilise
  **`ARETRO27`** pour cette édition.
- Par contraste, `retromobile-2026` fonctionne (51 produits, `code_analytique = ARETRO26`).

---

## 2. Cause racine (unique)

Dans `dwh.mvp_ai_vas_produit`, pour l'édition `RETROMOBILE 2027` :

| colonne | valeur | remarque |
|---|---|---|
| `session_nom` | `RETROMOBILE 2027` | rempli |
| `session_nom_gc` | **`NULL`** | ⚠️ trou d'alimentation ETL |
| `session_code_analytique` | `ARETRO27` | rempli, **correct** (série cohérente, cf. §6) |
| nb lignes | 175 | dont **41 avec `code_marketing`** (= vrai catalogue VAS) |

La donnée produit **existe** mais elle est invisible à tout code qui filtre sur
`session_nom_gc`. Mesure globale sur les 396 967 lignes de la table :

| colonne | lignes vides/NULL |
|---|---|
| `session_nom_gc` | **11 930 (~3 %)** ← maillon faible |
| `session_nom` | 0 |
| `session_code_analytique` | 0 |

→ `session_nom_gc` est la **pire** des trois colonnes pour scoper, et c'est pourtant celle
utilisée comme clé. Le bug se reproduira sur toute future édition à `session_nom_gc` NULL.

---

## 3. LE problème du fallback (focus)

### Où

`front/src/pages/manage-sessions-page.tsx` (~lignes 60-62) :

```js
const codeAnalytique =
  option.suggestedCodeAnalytique?.trim() ||
  `A${slugifySessionLabel(label).replace(/-/g, "").slice(0, 8).toUpperCase()}${String(option.year).slice(-2)}`;
```

> ⚠️ La **même heuristique est dupliquée** côté back dans
> `back/src/session/datalake-session-discovery.service.ts` → `buildCreateInputFromLabel()`
> (~lignes 112-114), mais cette fonction back **n'a AUCUN appelant** (code mort). C'est bien
> la version **front** qui s'exécute. Toute correction doit traiter les deux (ou supprimer la morte).

### Ce qui se passe pour RETROMOBILE 2027

1. `option.suggestedCodeAnalytique` vient de la requête `SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL`
   (`back/src/datalake-sql/available-datalake-sessions.query.ts`) :
   ```sql
   SELECT DISTINCT TOP 1 LTRIM(RTRIM(p.[session_code_analytique])) AS code_analytique
   FROM [dwh].[mvp_ai_vas_produit] AS p
   WHERE p.[session_nom_gc] = @session            -- @session = "RETROMOBILE 2027"
     AND NULLIF(LTRIM(RTRIM(p.[session_code_analytique])), N'') IS NOT NULL
   ```
   → `session_nom_gc` est NULL → **0 ligne → `suggestedCodeAnalytique = null`**.
2. Le `||` bascule sur le fallback heuristique. Reconstruction exacte :
   ```
   slugifySessionLabel("RETROMOBILE 2027") = "retromobile-2027"
   .replace(/-/g,"")  -> "retromobile2027"
   .slice(0,8)        -> "retromob"
   .toUpperCase()     -> "RETROMOB"
   "A" + "RETROMOB" + "27"  =  ARETROMOB27       ← exactement la valeur fausse observée
   ```
3. La mutation `createSession` persiste `ARETROMOB27` tel quel dans `expo_session.code_analytique`.

### Pourquoi c'est un défaut (et pas juste un détail)

- **Échec silencieux** : une absence de donnée source (lake) est transformée en valeur
  fabriquée, sans aucune alerte. (Le repo a un agent `silent-failure-hunter` : c'est le cas d'école.)
- **Format trompeur** : la valeur inventée ressemble à un vrai code (`A……27`) → personne ne
  remarque. Si le fallback avait écrit `UNKNOWN`/vide, on l'aurait vu tout de suite.
- **Fabriquer une CLÉ est pire que ne rien fabriquer** : le code analytique sert à *matcher
  exactement* le lake. Une clé « à peu près » ne dégrade pas gracieusement, elle crée un
  **mismatch silencieux** qui se propage (cf. §4, Calypso).
- **Heuristique arbitraire** : `slice(0, 8)` ne connaît pas la convention réelle (`ARETRO` =
  `A`+`RETRO`, 5 lettres) → produit `RETROMOB` (8 lettres).

### D'où vient le libellé `RETROMOBILE 2027` (entrée du fallback)

De la liste des sessions disponibles affichée dans l'UI admin **Gérer les sessions**, alimentée par
`DISTINCT_DATALAKE_SESSIONS_SQL` (`available-datalake-sessions.query.ts`) :
```sql
SELECT DISTINCT LTRIM(RTRIM(p.[Session])) AS session_label FROM [dwh].[mvp_ai_vas_prospection]
```
→ Désynchronisation interne au lake : `prospection.[Session]` contient `RETROMOBILE 2027`
(le salon apparaît dans la liste, le reco a tourné : 159 exposants), mais
`produit.session_nom_gc` est NULL. La liste se base sur `prospection`, l'auto-découverte +
le catalogue sur `produit.session_nom_gc`.

---

## 4. Les deux chemins de casse (même racine, effets distincts)

| Symptôme | Cause directe | Responsable du fallback ? |
|---|---|---|
| **0 produit (catalogue vide)** | `fetch_articles` filtre sur `session_nom_gc` NULL | **Non** (chemin indépendant) |
| **Enrichissement Calypso KO** + repli analytique inopérant | code analytique faux `ARETROMOB27` → préfixe `ARETROMOB%` ≠ lake `ARETRO27` | **Oui** |

> ⚠️ Important : **corriger le fallback ne fait PAS réapparaître les produits.** Le catalogue
> vide a sa propre cause directe (filtre `session_nom_gc`). Traiter les deux.

### Chemin catalogue (0 produit)
- `vas_recommender/vas_recommender/datalake.py` :
  ```python
  QUERY_ARTICLES = "SELECT * FROM dwh.mvp_ai_vas_produit WHERE LOWER(session_nom_gc) LIKE ?"
  QUERY_ARTICLES_BY_ANALYTIQUE = "SELECT * FROM dwh.mvp_ai_vas_produit WHERE session_code_analytique LIKE ?"
  # fetch_articles : requête principale sur session_nom_gc ; repli analytique SEULEMENT si df.empty
  ```
  Param principal = `config.session_label_like` = `"%retromobile%"` (marque). Comme d'autres
  éditions Rétromobile ont `session_nom_gc` rempli, la requête principale n'est **pas** vide
  → **le repli analytique ne se déclenche pas** → les lignes 2027 (NULL) restent exclues.
- `vas_recommender/vas_recommender/extract.py` → `select_catalogue_edition(df, session_cible)` :
  comparaison **stricte** `df["session_nom_gc"] == session_cible`, où `session_cible` =
  `dataLakeSessionLabel` = `"RETROMOBILE 2027"`. NULL ≠ "RETROMOBILE 2027" → catalogue vide.
  **Pas de repli N-1** (décision produit assumée, cf. commentaire dans extract.py).
- Ce que le back envoie au moteur (`back/src/reco/reco-trigger.service.ts`, ~l.98-101) :
  `session = dataLakeSessionLabel`, `session_code_analytique = codeAnalytique`, `salon_name = salonName`.

### Chemin Calypso (code analytique faux)
- `datalake.py` → `fetch_calypso` filtre `session_code_analytique LIKE @prefix`.
- `prefix = analytique_prefix(codeAnalytique)` (`vas_recommender/config.py`, ~l.96 ; miroir
  `SessionService.analytiquePrefix`, `back/src/session/session.service.ts`, ~l.60) :
  retire `\d+$` puis ajoute `%`. `analytique_prefix("ARETROMOB27") = "ARETROMOB%"` ≠ lake
  `ARETRO27` → 0 dossier Calypso pour 2027.

### Récap scoping des requêtes lake (qui filtre sur quoi)
| Table lake | Colonne de scope | Fiabilité |
|---|---|---|
| `mvp_ai_vas_produit` (catalogue, groups, code-analytique-discovery) | `session_nom_gc` | ❌ NULL possible |
| `mvp_ai_vas_ventes` (revenue, penetration, basket) | `[SESSION]` (label) | ✅ |
| `mvp_ai_vas_prospection` (taxonomy, SF lookups, liste sessions) | `[Session]` (label) | ✅ |
| `fact_ca_commande_kli` (Calypso) | `session_code_analytique` | ✅ (si le code en base est juste) |

---

## 5. Options de correction (4 leviers)

Choisir en accord avec l'équipe. Recommandation : **C2 + B** (robuste, supprime fallback et
catalogue vide), **D** en hotfix immédiat, **A** à demander à l'équipe data.

- **A — Donnée lake (équipe data, hors de notre code)** : remplir `session_nom_gc` pour 2027.
  ```sql
  UPDATE dwh.mvp_ai_vas_produit
  SET session_nom_gc = session_nom
  WHERE session_nom = 'RETROMOBILE 2027' AND session_nom_gc IS NULL;
  ```
  Règle catalogue + auto-découverte. **Mais** récurrent (chaque nouvelle édition rejoue le bug).

- **B — Moteur reco : ne plus dépendre de `session_nom_gc` seul** : utiliser
  `COALESCE(session_nom_gc, session_nom)` dans `QUERY_ARTICLES` **et** `select_catalogue_edition`
  (et aligner `back/src/datalake-sql/catalogue-groups-by-session.query.ts`, qui filtre aussi
  `session_nom_gc = @session`). `session_nom` est à 0 % vide → blinde toutes les éditions.
  Vérifier la casse : pour 2026/2027 `session_nom` est en MAJUSCULES = `dataLakeSessionLabel`
  (égalité stricte OK) ; pour les éditions à casse mixte (2023-2025), `session_nom_gc` est
  présent donc COALESCE prend la bonne valeur. Pour être sûr, envisager une comparaison
  normalisée (UPPER/sans accents) côté `select_catalogue_edition`.

- **C — Tuer le fallback silencieux** (le sujet de ce doc) :
  - **C1 (minimum)** : si `suggestedCodeAnalytique` est null/vide, **ne pas inventer** →
    afficher un avertissement explicite dans `manage-sessions-page.tsx`
    (« code analytique introuvable dans le lake, à vérifier/saisir manuellement ») et bloquer
    la création tant que non résolu. Supprimer aussi la copie morte `buildCreateInputFromLabel`.
  - **C2 (mieux)** : corriger `SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL` pour filtrer sur
    `session_nom` (0 % vide) au lieu de `session_nom_gc` → l'auto-découverte renvoie la vraie
    valeur `ARETRO27` → le fallback ne sert plus jamais.
    ```sql
    -- WHERE p.[session_nom_gc] = @session
    WHERE p.[session_nom] = @session
    ```

- **D — Corriger la donnée déjà fausse en base** (hotfix pour débloquer 2027 maintenant) :
  ```sql
  UPDATE expo_session SET code_analytique = 'ARETRO27' WHERE id = 'retromobile-2027';
  ```

> ⚠️ Après A et/ou B et/ou D : il faut **relancer la génération reco + import** pour
> `retromobile-2027` (commande `data:reco` côté back, ou le bouton admin). `expo_product`
> n'est peuplé qu'au run ; corriger les données seules ne suffit pas.

---

## 6. Sur la valeur `ARETRO27` (lake) : elle est correcte, pas « de la merde »

La série Rétromobile dans `mvp_ai_vas_produit` est régulière : `ARETRO08, ARETRO10, … ARETRO24,
ARETRO25, ARETRO26, ARETRO27` (`ARETRO` + année). `ARETRO27` en est la continuation logique,
et c'est la même colonne/source que `ARETRO26` qui fonctionne. → **Fiable.** (Validation
« officielle » finale = équipe data/finance, mais présomption forte.) La valeur **fausse** est
`ARETROMOB27`, produite par notre fallback front — pas par le lake.

---

## 7. Reproduire / diagnostiquer (requêtes prêtes)

Accès (lecture seule) — voir [[dev-deploiement-sur-vm]] :
```bash
# Postgres app (DB dev) :
ssh cxpm-vm 'cd ~/comexposium_vas/back; DB=$(grep -E "^DATABASE_URL=" .env | head -1 \
  | sed -E "s/^DATABASE_URL=//; s/^\"//; s/\"$//; s/\?.*$//"); psql "$DB" -P pager=off -f -' <<SQL
SELECT id, data_lake_session_label, code_analytique FROM expo_session WHERE id LIKE 'retromobile%';
SELECT session_id, COUNT(*) FROM expo_product GROUP BY session_id;
SQL

# Data Lake (Azure) — npm run azure:sql lit back/.env (DATALAKE_SQL_*) :
ssh cxpm-vm 'cd ~/comexposium_vas/back; npm run --silent azure:sql --' <<SQL
SELECT session_nom_gc, session_nom, session_code_analytique, COUNT(*) AS n,
  SUM(CASE WHEN NULLIF(LTRIM(RTRIM(code_marketing)),'') IS NULL THEN 0 ELSE 1 END) AS avec_code_mkt
FROM dwh.mvp_ai_vas_produit WHERE LOWER(session_nom) LIKE '%tromobile%'
GROUP BY session_nom_gc, session_nom, session_code_analytique ORDER BY session_nom;
SQL
```

Résultat attendu (preuve du bug) : ligne `RETROMOBILE 2027` avec `session_nom_gc = NULL`,
`session_code_analytique = ARETRO27`, `avec_code_mkt = 41`.

---

## 8. Critères de validation du fix

1. `SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL` renvoie `ARETRO27` pour `RETROMOBILE 2027` (après C2)
   — ou la création affiche une alerte au lieu d'inventer (après C1).
2. `expo_session.code_analytique` de `retromobile-2027` = `ARETRO27` (après D).
3. Après relance reco + import : `SELECT COUNT(*) FROM expo_product WHERE session_id =
   'retromobile-2027'` > 0 (attendu ~41, le nb de lignes avec code marketing).
4. Enrichissement Calypso non vide pour 2027 (dépend de `code_analytique` correct).
5. Non-régression : `silmo-paris-2026`, `sial-paris-2026`, `retromobile-2026` gardent leurs
   produits (resp. 28 / 366 / 51 au moment de l'enquête).

---

## 9. Fichiers à toucher (checklist)

- [ ] `front/src/pages/manage-sessions-page.tsx` — fallback `codeAnalytique` (C1/C2).
- [ ] `back/src/datalake-sql/available-datalake-sessions.query.ts` — `SESSION_CODE_ANALYTIQUE_BY_LABEL_SQL` (C2).
- [ ] `back/src/session/datalake-session-discovery.service.ts` — supprimer/aligner `buildCreateInputFromLabel` (code mort dupliqué).
- [ ] `vas_recommender/vas_recommender/datalake.py` — `QUERY_ARTICLES` → COALESCE (B).
- [ ] `vas_recommender/vas_recommender/extract.py` — `select_catalogue_edition` → COALESCE + comparaison normalisée (B).
- [ ] `back/src/datalake-sql/catalogue-groups-by-session.query.ts` — aligner sur COALESCE (B).
- [ ] Données : `UPDATE expo_session … ARETRO27` (D) + demande équipe data pour `session_nom_gc` (A).
- [ ] Relancer reco + import pour `retromobile-2027`, puis valider §8.
