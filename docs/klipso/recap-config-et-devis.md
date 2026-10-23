# Klipso : config session, création de devis, test local

Récapitulatif opérationnel (août 2026) avant tout passage en prod.

## Interlocuteurs

Points d'entrée officiels côté Comexposium (organisation communiquée par Marie
Dartigues le 03/09/2026). Ce sont eux qui font le lien avec les équipes **LENI**
(éditeur de Klipso/Calypso) quand c'est nécessaire.

| Sujet | Interlocuteur |
| --- | --- |
| Fonctionnement et processus Klipso, **écriture dans Klipso** (devis, règles de quantité / stock / devise) | Marie Dartigues — marie.dartigues@comexposium.com — pôle Applications Front Office CXPM |
| **Accès API**, consommation et disponibilité de la donnée dans le **datalake** | Moussa Cisse — moussa.cisse@comexposium.com — équipe Data CXPM |

Franck Tardy (LENI) était l'interlocuteur des premiers échanges : instance de test
`cmxpsilmotest`, GUID évènement SILMO26, réponses sur `PanierLigne`. Il ne doit plus
être sollicité en direct — passer par Marie ou Moussa.

**Test local du 28 août 2026 : réussi.** Sur la branche `klipso`, un calcul reco

- import a bien écrit les GUID **société** et **contact** en base locale
(SILMO Paris 2026). Plus besoin de les poser à la main pour ces exposants.

---

## 1. Config session (popup « Configurer »)

Tout se saisit dans **Salons gérés → Configurer**, section **Connexion Klipso / Gaia**
(et le champ Calypso juste au-dessus). Mutation `updateSession` (**ADMIN**). Les
identifiants Gaia ne sont pas dans `CreateExpoSessionInput` : un manager peut
ajouter un salon, seul un admin pose le secret ensuite. Rien de cela ne vient
de l’import exposants.


| Champ UI                                 | Colonne                 | Rôle                                                                                                                        |
| ---------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| URL de base des dossiers Calypso         | `calypsoDossierBaseUrl` | Base des **liens** BO (dossier / devis). Vide → liens masqués.                                                              |
| Instance Gaia                            | `klipsoInstance`        | 1er segment d’hôte API, ex. `cmxpsilmo` / `cmxpsilmotest`. Peut être déduite de l’URL Calypso.                              |
| GUID évènement Gaia (`X-GAIA-EventId`)   | `gaiaEventId`           | Header de chaque appel API. Non déductible de l’URL.                                                                        |
| Login + mot de passe **ou** jeton Base64 | `klipsoBasicToken`      | Auth HTTP Basic. Le back encode `login:password` ; le secret n’est jamais renvoyé (`klipsoBasicTokenConfigured` seulement). |


Deux formats d’auth (menu dans la popup) :

- **Login et mot de passe** — le back forme `base64(login:password)`.
- **Jeton Base64** — coller un jeton déjà encodé.

Le domaine API n’est **pas** dans la popup : env `KLIPSO_BASE_DOMAIN` (défaut
`svc.calypso-event.net`). URL d’appel :

`https://{instance}.{baseDomain}/{instance}/{service}/{verb}`

Autres env utiles côté back : `KLIPSO_SAVE_PANIER`, `KLIPSO_TRACE_DRY_RUN`,
`KLIPSO_CLIENT_APP` (voir `[knowledge/klipso-export-panier-exploitation.md](../../knowledge/klipso-export-panier-exploitation.md)`).

Le jeton saisi dans la popup session suffit pour les **appels HTTP** réels
(plus de dry-run automatique). Un **vrai** devis persisté dans Gaia exige encore
`KLIPSO_SAVE_PANIER=true` (kill-switch, défaut `false`) et un clic métier
`simulate: false`. Pour forcer le journal sans HTTP : `KLIPSO_TRACE_DRY_RUN=true`.
Session de test : `**cmxpsilmotest**`.

---

## 2. Liens Klipso (BO) vs création de devis (API)

Ce ne sont pas les mêmes prérequis.

### Liens « Ouvrir le dossier » / « Voir les devis »

- **URL de base** = `calypsoDossierBaseUrl` (popup).
- **GUID dossier** = `Exhibitor.calypsoDossierId` (import CSV).

VAS réécrit seulement la fin du chemin :

- données générales : `…/dossiers/donnees-generales.htm?V3EVT_DossierExp=<GUID>`
- devis : `…/dossiers/devis.htm?V3EVT_DossierExp=<GUID>`

En prod (lecture Docker / CSV du 28 août 2026) : le CSV a bien
**Identifiant dossier Calypso** ; SILMO ~27 % des exposants (≈ 760) ont un dossier.
L’URL de base SILMO / Rétromobile est déjà renseignée en base prod.

### Création d’un devis (`Basket/Valorize` puis `Entity/Save`)

Le payload Gaia exige **trois GUID exposant** + le contexte session :


| Envoyé à Gaia              | Champ VAS          | Source                                                             |
| -------------------------- | ------------------ | ------------------------------------------------------------------ |
| `IdDossierExp`             | `calypsoDossierId` | CSV `Identifiant dossier Calypso` (`fact_ca_commande_kli`)         |
| `IdSocieteFact`            | `klipsoSocieteId`  | `klipso.dossier_exp.IdSociete`                                     |
| `IdIndividu`               | `klipsoIndividuId` | `klipso.dossier_exp.IdContactParticipation`                        |
| instance + EventId + Basic | session (popup)    | saisie admin (EventId aussi enrichissable datalake si encore vide) |
| `IdProduit`                | `Product.klipsoProduitId` | catalogue (`produit_id_kli`) — distinct du PK `Product.id` (scopé session) |


Sans société, contact ou GUID produit (`klipsoProduitId`), VAS refuse **avant**
l’appel (« Société Klipso manquante », « Contact participation Klipso manquant »,
« GUID produit Klipso manquant »).

Le premier test SILMO (`cmxpsilmotest`) avait marché parce que ces deux GUID
avaient été **posés à la main** sur CHINA OPTOMETRIC. Le test local du 28 août
a ensuite **validé l’import automatique** : les mêmes champs sont remplis par
le reco + `data:import`, sans saisie manuelle.

---

### Lire dans Klipso : `entity/get`

Forme trouvée par essais le 17/09/2026, non documentée jusque-là. Le corps est un
objet dont la **clé est le nom de l'entité** et la valeur un filtre :

```
POST https://{instance}.svc.calypso-event.net/{instance}/entity/get
Authorization: Basic <jeton session>
X-GAIA-EventId: <GUID évènement>
X-GAIA-ClientApp: ApiWsBO

{"Panier": {"Id": "fa2bb13b-3e94-4add-a720-f58458ca8463"}}
→ {"data": [...], "isValid": true}
```

Pièges : un **tableau** en valeur (`{"Panier":[{...}]}`) est rejeté en
`MissingOrInvalidRequestBody`, comme toute autre forme essayée (`entity`+`id`,
`entityName`+`ids`, `filter`). Un filtre vide (`{"Panier":{}}`) liste les
500 premiers. Entités vérifiées : `Panier`, `Produit`, `DossierExp`, `Societe`,
`Individu`. Un nom inconnu répond `UnknowEntityType`.

C'est le moyen de contrôler ce qui existe réellement côté Klipso sans passer par
le back-office, dont l'URL configurée sur une session peut pointer vers une autre
instance que l'API (cas de staging, cf. ci-dessous).

### `savePanier: false` n'écrit rien — mesuré

`Basket/Valorize` en mode simulation renvoie un panier d'apparence complète :
`Id`, `NoPanier` (ex. `IFDIPOH`), `CreeLe`, `CreePar`, `ModifieLe`, une commande
imbriquée avec son `NoCmd`, et un `IdPanierLigne` par ligne. De quoi croire que
Gaia a persisté.

Vérifié le 17/09/2026 sur `cmxpsilmotest` : les trois paniers renvoyés par trois
simulations successives sont **introuvables** via `entity/get` (`data: []`), alors
que les témoins lancés dans la même passe (produit, dossier, société, individu
réels) renvoient chacun leur objet, et qu'un `Panier` sans filtre en liste 500.
La requête sait donc ramener des paniers : le vide est un vrai vide.

Conséquence pour le code : le `gaiaPanierId` stocké sur un export `simulated`
est un identifiant **fantôme**. C'est exactement ce que `06f30ef` protège en
n'autorisant que les exports réels comme cible d'une mise à jour de lignes.

---

## 3. D’où viennent société et contact (vas_recommender)

Le fichier `exposants_cible.csv` est produit par le moteur `**vas_recommender**`
(en local : Poetry / `vas_recommender serve` ; en déployé : container
`comexposium-vas-reco`), étape `extract`, puis import back.

Enchaînement prévu dans le **code actuel (branche `klipso`)** :

1. Dossier Calypso depuis `dwh.fact_ca_commande_kli`.
2. Société + contact depuis `klipso.dossier_exp` (même `Id` que le dossier).
3. Écriture des colonnes **Id société Klipso** / **Id contact participation Klipso**.
4. Import back → `klipsoSocieteId` / `klipsoIndividuId`.
5. Filet back à l’import : `enrichExhibitorsKlipsoGuids` relit `klipso.dossier_exp`
  si le dossier est déjà connu.

**Le datalake a déjà les données.** Contrôle lecture seule (`npm run azure:sql`,
août 2026) : pour **ASILMO26**, 756 dossiers distincts, **756 avec société et
756 avec contact**, 0 dossier absent de `klipso.dossier_exp`.

**La prod ne les écrit pas encore dans le CSV.** Toutes les générations reco
d’août (volume Docker prod) ont le dossier, **pas** les deux colonnes société /
contact.

Cause : ce code n’est que sur `**klipso**`, pas sur `**main**`. L’image reco prod
(`comexposium_vas-reco:latest`, build **16 juillet 2026**, container depuis le
**31 juillet**) a été faite depuis `main`. Redéployer **la même** image ne
changera rien. Le process d’import est **validé en local** ; il reste à merger,
rebuild reco **et** back (colonnes Prisma), puis un Recalculer / cron en prod.

---

## 4. Test local (28 août 2026) — import GUID validé

Le process de récupération a été rejoué en local (moteur `vas_recommender` sur
`:8001`, puis calcul / import depuis l’admin). Point d’attention local : poser
`VAS_RECOMMENDER_DATA_DIR` sur le `data/` du repo (en prod le container a
`/data`).

### Résultat SILMO Paris 2026 (base locale, après import)


|                  | Actifs | Dossier | Société | Contact | Prêts devis (les 3 GUID) |
| ---------------- | ------ | ------- | ------- | ------- | ------------------------ |
| SILMO Paris 2026 | 2860   | 762     | 755     | 755     | **755**                  |


- **2802** exposants mis à jour le 28 août ~19:36.
- Les GUID société / contact viennent du CSV reco (datalake `klipso.dossier_exp`),
plus d’une pose manuelle.
- **7** dossiers sans société/contact : absents du CSV de ce run (dernière MAJ
juin/juillet), pas un échec d’enrichissement.
- Rétromobile 2027 : dossiers présents, société/contact encore à 0 (recalcul  
non relancé pour cette session).



Ensuite : merge main, rebuild images, prod (staging optionnel).

