# Push d'un panier local vers Klipso (API Gaia) — Rapport de conception

> Source API : `Gaia WS API Panier Devis.pdf` (LENI, 18/06/2026).
> Objectif : répliquer un `RecommendationCart` créé dans l'app VAS vers Klipso/Calypso
> sous forme de **panier à l'état Devis**, via l'API Web Service Gaia.

---

## 1. Contexte & objectif

Aujourd'hui les commerciaux construisent un panier de produits VAS dans l'app
(`RecommendationCart`), mais ce panier **reste local** : il n'est jamais transmis à Klipso,
l'outil que le client utilise réellement pour vendre. Le commercial doit re-saisir
manuellement le devis dans Klipso → double saisie, risque d'erreur, perte de temps.

But : un **bouton « Créer le devis dans Klipso »** qui pousse le panier local vers Gaia
et crée un panier à l'état `Devis`, en réutilisant le pattern d'intégration externe déjà
en place pour Salesforce.

---

## 2. Ce que dit l'API Gaia (résumé technique)

Le flux est en **2 appels HTTPS POST séquentiels** :

| # | Endpoint | Rôle |
|---|----------|------|
| 1 | `POST https://{host}/{instance}/Basket/Valorize` | Crée et valorise un panier à l'état `EnCours` |
| 2 | `POST https://{host}/{instance}/Entity/Save` | Fait passer ce panier de `EnCours` → `Devis` |

### En-têtes (communs aux 2 appels)

Standards :
- `Content-Type: application/json` (**obligatoire**)
- `Content-Length` (**obligatoire**)
- `Authorization: Bearer <token>` (**obligatoire**) — ⚠️ *le mode d'obtention du token n'est pas documenté dans le PDF*
- `Content-Encoding` / `Accept-Encoding` : `gzip`/`deflate` (optionnel)
- `Accept-Language: fr|en` (optionnel, défaut `fr`)

Personnalisés Gaia :
- `X-GAIA-EventId: <GUID>` (**obligatoire** dès qu'on cible une entité liée à un évènement → c'est notre cas) — GUID de l'évènement (= la session salon, ex. SILMO26)
- `X-GAIA-ClientApp: ApiWsBO` (**obligatoire**) — `ApiWsBO` recommandé pour les appels API externes

### Appel 1 — `Basket/Valorize`

```jsonc
{
  "options": {
    "savePanier": true,     // true = enregistre en base ; false = SIMULATION (rollback)
    "returnCommande": false // true = renvoie les commandes/lignes de commande
  },
  "Panier": [
    {
      "IdIndividu":  "<Guid>",   // OBLIGATOIRE — individu porteur du panier
      "Etat":        "EnCours",  // OBLIGATOIRE — étape 1
      "Libelle":     "...",      // optionnel
      "TiersFacture":"Societe",  // OBLIGATOIRE — "Individu" | "Societe"
      "IdSocieteFact":"<Guid>",  // CONDITIONNEL — si TiersFacture = Societe
      "IdIndividuFact":"<Guid>", //   (si TiersFacture = Individu)
      "IdAdrFact":   "<Guid>",   // optionnel — adresse de facturation
      "IdContactFact":"<Guid>",  // optionnel — contact de facturation
      "RefClient":   "...",      // optionnel — référence client
      "DevFact":     "EUR",      // OBLIGATOIRE — devise
      "Lignes": [                // OBLIGATOIRE — ≥ 1 ligne
        {
          "Id":          "<Guid>", // OBLIGATOIRE — id unique de ligne (généré par le client)
          "IdProduit":   "<Guid>", // OBLIGATOIRE — produit Gaia à ajouter
          "Qte1":        2,        // OBLIGATOIRE — quantité
          "IdDossierExp":"<Guid>"  // CONDITIONNEL — souvent requis pour les produits exposant
        }
      ]
    }
  ]
}
```

Réponse (extrait) : `data[0].Id` = **id du panier créé**, `NoPanier` (n° lisible ex. `8CCW88I`),
`Etat: "EnCours"`, totaux (`TotHT`, `TotTC`…), `OrigineCreation: "ApiWsBO"`, `isValid: true`.

### Appel 2 — `Entity/Save`

```jsonc
{
  "Panier": [
    {
      "_ActionFlag": "update",
      "Id": "<ID_DU_PANIER_RETOURNE_PAR_L_APPEL_1>",
      "Etat": "Devis"
    }
  ]
}
```

Réponse : `data[0]._State: "Updated"`, `isValid: true`.

> 💡 **`savePanier: false`** = simulation côté Gaia (rollback). C'est l'équivalent du
> `SF_TASK_SYNC_DRY_RUN` qu'on utilise déjà pour Salesforce : indispensable pour valider
> le payload en staging sans polluer la base Klipso.

---

## 3. Ce que l'app possède déjà

### Modèle de panier local
- `RecommendationCart` (`back/prisma/schema.prisma:601`) : `id` (cuid), `salespersonId`,
  `exhibitorId`, contrainte unique `[salespersonId, exhibitorId]` → **1 panier par couple
  commercial × exposant**.
- `RecommendationCartItem` (`schema.prisma:616`) : `cartId`, `productId`, unique
  `[cartId, productId]`. **⚠️ Pas de champ quantité** — un produit est présent ou non.
- Service : `RecommendationCartService` (`back/src/graphql-api/recommendation-cart.service.ts`)
  expose `findByIdWithItems(cartId)` → on récupère le panier + produits prêts à mapper.
- Contrôle d'accès : `resolveCartSalespersonContext()`
  (`back/src/graphql-api/cart-salesperson.helper.ts`) — déjà prêt à réutiliser pour
  autoriser le push (seul le commercial propriétaire / manager).

### Identifiants Klipso déjà disponibles
- `Exhibitor.calypsoDossierId` (`schema.prisma:360`) : *« UUID dossier Klipso/Calypso
  (V3EVT_DossierExp) »* → **correspond directement à `Lignes[].IdDossierExp`.** ✅
- `Product.code` (`schema.prisma:525`) : SKU catalogue SILMO (pas un GUID Gaia).
- `VasBudgetTierProductRollup.catalogProductId` (`schema.prisma:909`) :
  *« rapatrié depuis `dim_article.tarif_id_kli` »* → **candidat** pour le mapping
  `Product → IdProduit Gaia`, à valider (cf. §4).

### Pattern d'intégration externe réutilisable (Salesforce)
`back/src/salesforce/salesforce.service.ts` fournit un modèle directement transposable :
- cache + refresh de token avec buffer d'expiration (`fetchAccessToken`, l.237) ;
- helper HTTP générique `sfJson()` (l.192) : injection du `Bearer`, gestion fine des
  codes 401/403/404, messages d'erreur métier explicites ;
- config validée hors du service (`salesforce.config.ts`), debug HTTP opt-in
  (`SF_HTTP_DEBUG`) ;
- table de trace `SfTaskSyncRun` / `SfTaskSyncRunItem` + mode dry-run.

---

## 4. Analyse de gap — mapping panier local → payload Gaia

C'est **le cœur du chantier**. La structure de l'app fournit peu des GUID Gaia attendus.

| Champ Gaia requis | Source dans l'app | Statut |
|---|---|---|
| `X-GAIA-EventId` (GUID évènement) | — *aucun GUID Gaia stocké sur `ExpoSession`* | 🔴 **À récupérer** (config par session) |
| `Authorization: Bearer` | — *flow non documenté* | 🔴 **Bloquant** (cf. §10 Q1) |
| `{host}/{instance}` | URL read-only existante (`*.atlas.calypso-event.net/cmxpsilmo/SILMO26`) mais l'API utilise `*.svc.calypso-event.net/cmxpXXX` | 🟠 **À confirmer** |
| `Panier[].IdIndividu` (porteur) | — *pas de GUID individu Klipso* (`contactEmail` seulement) | 🔴 **À résoudre** |
| `Panier[].TiersFacture` | choix métier (`"Societe"` *a priori*) | 🟠 À confirmer |
| `Panier[].IdSocieteFact` (GUID société) | `Exhibitor.id` = id SF `001…` ou legacy Klipso `C00…`, **pas** un GUID société Gaia | 🔴 **À résoudre** |
| `Panier[].DevFact` | `Product.currency` (`"EUR"`) | 🟢 OK |
| `Panier[].RefClient` | `RecommendationCart.id` (traçabilité / idempotence) | 🟢 OK (optionnel) |
| `Lignes[].Id` | UUID v4 généré par ligne à chaque appel | 🟢 OK |
| `Lignes[].IdProduit` (GUID produit) | `catalogProductId` (= `tarif_id_kli`) — **à confirmer que c'est bien le GUID Gaia** | 🔴 **À résoudre (critique)** |
| `Lignes[].Qte1` | — *pas de quantité dans le cart* → défaut `1` | 🟠 Défaut 1 (à valider) |
| `Lignes[].IdDossierExp` | `Exhibitor.calypsoDossierId` | 🟢 **OK** |

**Lecture** : sur 6 identifiants Gaia structurants, un seul (`IdDossierExp`) est déjà
fiable. Les 4 rouges (`IdIndividu`, `IdSocieteFact`, `IdProduit`, auth) conditionnent toute
l'intégration → ils doivent être tranchés avec LENI/Comexposium **avant** le développement
(§10). Le reste du système est mécanique.

---

## 5. Architecture proposée

Calquée sur le module Salesforce, isolée dans un module NestJS dédié.

```
back/src/klipso/
├── klipso.module.ts                 # Module NestJS (importe PrismaModule)
├── klipso.config.ts                 # parse + valide les env vars (zod-like), comme salesforce.config.ts
├── gaia-client.service.ts           # Client HTTP bas niveau : token, headers Gaia, valorizeBasket(), saveEntity()
├── klipso-basket-mapper.ts          # cart local → payload Basket/Valorize (résolution des GUID)
├── klipso-basket-sync.service.ts    # Orchestration métier : load cart → map → valorize → save → trace
└── klipso-basket-sync.resolver.ts   # Mutation GraphQL pushCartToKlipso(cartId)
```

### 5.1 `GaiaClientService` (bas niveau, analogue `SalesforceService`)

Responsabilités :
- construire l'URL `{host}/{instance}` depuis la config ;
- gérer le token `Bearer` (cache + refresh — **dépend du flow d'auth à clarifier**) ;
- injecter les headers Gaia (`X-GAIA-EventId`, `X-GAIA-ClientApp: ApiWsBO`,
  `Accept-Language`) ;
- helper `gaiaPost<T>(path, body, eventId)` générique avec gestion d'erreurs et vérification
  `isValid` ;
- 2 méthodes publiques :
  - `valorizeBasket(eventId, payload, { simulate })` → `{ panierId, noPanier, totHt }`
  - `saveBasketState(eventId, panierId, etat)` → `{ updated: boolean }`
- **ne jamais logger l'`Authorization`** (le debug SF logge les bodies : reprendre l'opt-in
  `KLIPSO_HTTP_DEBUG` mais masquer le header token).

### 5.2 `KlipsoBasketMapper` (le cœur métier)

`buildValorizePayload(cart, exhibitor, productGuidByProductId)` :
- vérifie que chaque produit du cart a un `IdProduit` Gaia résolu, sinon **échoue
  explicitement** (liste les produits non mappables — pas de silent fallback) ;
- pose `IdDossierExp = exhibitor.calypsoDossierId` sur chaque ligne (échec si absent) ;
- pose `Qte1 = 1` (faute de quantité locale) ;
- génère un `Id` UUID v4 par ligne ;
- pose `RefClient = cart.id`, `DevFact = "EUR"`, `Etat = "EnCours"`.

### 5.3 `KlipsoBasketSyncService` (orchestration)

```
pushCart(cartId):
  1. cart  = recommendationCartService.findByIdWithItems(cartId)   // existant
  2. garde : cart non vide, exhibitor.calypsoDossierId présent
  3. idempotence : lire KlipsoBasketSync(cartId)
        - si déjà QUOTED → refuser (ou re-push contrôlé, décision métier §8)
  4. résoudre productGuidByProductId (mapping §4)
  5. payload = mapper.buildValorizePayload(...)
  6. { panierId, noPanier } = gaia.valorizeBasket(eventId, payload, { simulate })
  7. gaia.saveBasketState(eventId, panierId, "Devis")
  8. upsert KlipsoBasketSync : status=QUOTED, gaiaPanierId, noPanier, syncedAt
  9. retourner { noPanier, panierId } au front
  (tout échec → status=FAILED + lastError, message remonté au commercial)
```

### 5.4 Déclenchement (GraphQL)

Nouvelle mutation, **action explicite** (cf. §8) :

```graphql
type KlipsoPushResult { panierId: ID!  noPanier: String!  state: String! }

extend type Mutation {
  pushCartToKlipso(cartId: ID!): KlipsoPushResult!
}
```

Resolver : `resolveCartSalespersonContext()` (réutilisé) pour l'authz, puis
`klipsoBasketSyncService.pushCart(cartId)`.

---

## 6. Modèle de données à ajouter

Nouvelle table de trace + idempotence (analogue `SfTaskSyncRun`).
⚠️ *Ne jamais exécuter la migration nous-mêmes (autre équipe DB) — on écrit seulement le
fichier de migration, cf. règle projet.*

```prisma
enum KlipsoBasketSyncStatus {
  PENDING      // push lancé
  VALORIZED    // panier EnCours créé (appel 1 OK)
  QUOTED       // panier passé en Devis (appel 2 OK) — état nominal
  FAILED       // échec (voir lastError)
}

/// Lien panier local ↔ panier Klipso/Gaia + trace de synchronisation (idempotence).
model KlipsoBasketSync {
  id            String                 @id @default(cuid())
  cartId        String                 @unique
  cart          RecommendationCart     @relation(fields: [cartId], references: [id], onDelete: Cascade)
  gaiaPanierId  String?                // data[0].Id renvoyé par Basket/Valorize
  noPanier      String?                // n° lisible (ex. 8CCW88I)
  state         String?                // EnCours | Devis
  status        KlipsoBasketSyncStatus @default(PENDING)
  attempts      Int                    @default(0)
  lastError     String?                @db.Text
  syncedAt      DateTime?
  createdAt     DateTime               @default(now())
  updatedAt     DateTime               @updatedAt

  @@map("expo_klipso_basket_sync")
}
```

Et le GUID d'évènement Gaia par session — au choix : champ
`ExpoSession.gaiaEventId String?` ou variable d'env `KLIPSO_GAIA_EVENT_ID` (plus simple si
une seule session active à la fois).

---

## 7. Configuration (env vars — secrets hors du code)

```bash
# back/.env
KLIPSO_API_HOST=cmxpXXX.svc.calypso-event.net   # à confirmer
KLIPSO_API_INSTANCE=cmxpXXX                       # à confirmer
KLIPSO_GAIA_EVENT_ID=748d9f58-...                 # GUID évènement SILMO26
KLIPSO_CLIENT_APP=ApiWsBO
KLIPSO_BASKET_SIMULATE=true                       # staging : savePanier=false (dry-run)
KLIPSO_HTTP_DEBUG=0
# --- Auth : à compléter une fois le flow connu (cf. Q1) ---
# KLIPSO_TOKEN=...            OU   KLIPSO_OAUTH_URL / KLIPSO_CLIENT_ID / KLIPSO_CLIENT_SECRET
```

> 🔒 Token via `process.env` / secrets manager (jamais en dur, jamais committé) — conforme
> aux règles sécurité du projet. Validation de la config au boot (échec explicite si une var
> obligatoire manque), comme `parseSalesforceConfig`.

---

## 8. Manuel vs automatique — recommandation

| Critère | Action explicite (bouton) ✅ recommandé | Auto-sync arrière-plan |
|---|---|---|
| Nature de l'objet | Un **devis** est engageant côté Klipso | Un panier local est volatil |
| Cart local | Modifié en continu (toggle + debounce 500ms) | — |
| Risque de doublons / spam | Maîtrisé (1 clic = 1 intention) | Élevé (chaque modif rejoue) |
| UX | Le commercial décide quand « officialiser » | Opaque |

**Recommandation : push manuel via bouton.** Garder `savePanier=false` (simulation) tant que
le mapping n'est pas validé bout-en-bout en staging, puis basculer en `true`.

**Idempotence / re-push** : `Basket/Valorize` semble créer un *nouveau* panier à chaque
appel (pas d'upsert visible dans la doc). Donc :
- si `KlipsoBasketSync.status = QUOTED`, l'UI affiche le `NoPanier` existant et **demande
  confirmation** avant de recréer un devis ;
- décision métier à trancher (Q9) : un re-push crée-t-il un nouveau devis (l'ancien devient
  caduc) ou est-il interdit ?

---

## 9. Sécurité (rappel des règles projet)

- **Secrets** : token/credentials Gaia uniquement via env / secrets manager. Ne jamais
  logger l'en-tête `Authorization` (adapter le debug HTTP pour masquer le Bearer).
- **Authz** : réutiliser `resolveCartSalespersonContext()` — seul le commercial propriétaire
  (ou manager) pousse son cart.
- **Validation** : valider `cartId`, l'existence du `calypsoDossierId`, la complétude du
  mapping produit **avant** d'appeler Gaia ; échec explicite, pas de fallback silencieux.
- **Idempotence** : `KlipsoBasketSync.cartId @unique` + garde sur `status` (évite les
  devis en double).
- **Réseau** : l'app est déployée **intranet only** (cf. mémoire projet) mais l'API Gaia est
  **externe** (`*.calypso-event.net`). Vérifier que le flux sortant
  intranet → `calypso-event.net` est ouvert (firewall/proxy) — point d'infra à confirmer.
- **Erreurs** : messages métier clairs au commercial (mapping incomplet, dossier manquant,
  Gaia indisponible) sans fuite d'info sensible.

---

## 10. Questions ouvertes à LENI / Comexposium (bloquantes)

Le PDF documente la **forme** des appels mais pas l'**intégration**. À clarifier avant dev :

1. 🔴 **Authentification** : comment obtient-on le `Bearer` ? (endpoint OAuth ? client
   credentials ? token statique ? durée de vie / refresh ?). *Non documenté.*
2. 🔴 **`IdProduit`** : comment mapper nos produits catalogue (SKU `Product.code` /
   `tarif_id_kli`) vers le **GUID produit Gaia** ? Existe-t-il un endpoint de lecture du
   catalogue produits Gaia ?
3. 🔴 **`IdIndividu`** (porteur du panier) : quel individu ? Comment récupérer son GUID Gaia
   pour un exposant donné (le contact ? le commercial ? un endpoint de lecture ?).
4. 🔴 **`IdSocieteFact`** : comment obtenir le GUID société Gaia depuis un exposant
   (`Exhibitor.id` = id SF `001…` ou legacy `C00…`) ?
5. 🟠 **`X-GAIA-EventId`** : GUID exact de l'évènement SILMO26 (et des sessions futures).
6. 🟠 **`{host}/{instance}`** : valeurs réelles (test **et** prod) — `cmxpXXX` = ?
7. 🟠 **`TiersFacture`** : `Societe` ou `Individu` pour notre cas d'usage VAS ?
8. 🟠 **`IdDossierExp`** : confirmer que `calypsoDossierId` est la valeur attendue, et qu'elle
   est requise pour **tous** les produits VAS poussés.
9. 🟠 **Quantités** : nos paniers n'ont pas de quantité → `Qte1 = 1` acceptable ? Faut-il
   ajouter la quantité au modèle local ?
10. 🟠 **Re-push / mise à jour** : comment mettre à jour un devis déjà créé ? Le même `Id` de
    ligne rejoué upsert-il, ou crée-t-il un doublon ?
11. 🟢 **Quotas / rate limits** et **environnement de test** Gaia dédié.

---

## 11. Plan de mise en œuvre par phases

- **Phase 0 — Clarification (bloquant).** Obtenir les réponses §10 (surtout Q1–Q4).
  *Aucun code Gaia réel possible sans l'auth et le mapping produit.*
- **Phase 1 — Socle + POC en simulation.**
  - `klipso.config.ts`, `GaiaClientService` (auth + `valorizeBasket`/`saveBasketState`).
  - `KlipsoBasketMapper` + résolution `IdProduit`.
  - Test bout-en-bout avec `savePanier=false` (simulation) sur un cart réel → valider que
    Gaia renvoie `isValid: true` et des totaux cohérents.
- **Phase 2 — Persistance + UI.**
  - Fichier de migration `KlipsoBasketSync` (non exécutée).
  - `KlipsoBasketSyncService` (orchestration + idempotence + trace).
  - Mutation `pushCartToKlipso` + opération GraphQL.
  - Bouton « Créer le devis dans Klipso » dans l'UI panier (état : non poussé / `NoPanier` /
    erreur).
- **Phase 3 — Bascule production.**
  - `savePanier=true` en staging contrôlé, validation d'un vrai devis dans Klipso.
  - Vérifier l'ouverture réseau intranet → `calypso-event.net`.
  - Activation prod + monitoring des échecs (`status=FAILED`).

---

## 12. Risques principaux

- **Mapping produit incomplet** : si `tarif_id_kli` ≠ `IdProduit` Gaia, ou si certains
  produits VAS n'ont pas de correspondance → push partiellement ou totalement bloqué.
  *Mitigation : échec explicite listant les produits non mappables ; pré-audit de couverture
  du mapping sur le catalogue.*
- **Auth non documentée** : risque de blocage Phase 0. *Mitigation : prioriser Q1.*
- **Doublons de devis** : absence d'upsert visible côté Gaia. *Mitigation : idempotence
  `KlipsoBasketSync` + confirmation UI.*
- **Réseau intranet → externe** : flux sortant potentiellement fermé. *Mitigation : valider
  avec l'infra tôt (Phase 1).*
- **Quantités absentes** : si Klipso exige des quantités réelles, le `Qte1=1` sera faux.
  *Mitigation : Q9 + éventuel ajout de `quantity` à `RecommendationCartItem`.*
```
