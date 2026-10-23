# Klipso / Gaia — reste à faire

Suivi ouvert le 03/09/2026, mis à jour le 14/09/2026 avec les réponses reçues de
Comexposium (Marie Dartigues) et de LENI (Olivier Joly, ticket Calypso Assistance
#50738). Complète `docs/klipso/recap-config-et-devis.md` (config opérationnelle)
et `docs/klipso/questions-comexposium.md` (historique des questions).

Interlocuteurs : voir la section « Interlocuteurs » du récap. Marie Dartigues pour
les processus et l'écriture Klipso, Moussa Cisse pour les accès API et le datalake.

> ⚠️ **Déploiement staging et production : toujours l'utilisateur, jamais Claude.**
> Quelle que soit l'urgence ou la clarté de la demande, une instance Claude ne
> lance jamais elle-même `cli-admin > deploy` (ni son équivalent en ligne de
> commande) vers `staging` ou `prod`, ne fait pas de `git push` vers ces branches
> de déploiement, et ne redémarre pas les services applicatifs qui y tournent.
> C'est Xavier qui exécute ces étapes. Le rôle de Claude s'arrête à : préparer le
> code, vérifier qu'il compile et que les tests passent, documenter l'ordre des
> étapes (section 4), et signaler les prérequis manquants. Voir aussi
> `docs/klipso/recap-config-et-devis.md` pour les étapes précises de config.

---

## 0. À développer avant la prod — checklist par priorité

**Les trois points sont codés** (commit `d476d80` sur `klipso`, 14/09/2026) et
restent à déployer. Priorité dans l'ordre : Marie a explicitement demandé les
deux premiers points « pour sécuriser le fonctionnement en production ».

1. ✅ **Contrôle de stock (`QteDisponible`)** — à la mise au panier ET juste avant
   l'appel `Basket/Valorize` (le stock peut changer entre les deux). Détail :
   section 1.3.
2. ✅ **`QteMaxi`** — borne la saisie côté panier et l'export. Détail : section 1.1.
3. ✅ **Devise dynamique** — remplace les deux `'EUR'` en dur par
   `klipso.evenement.DevisesFact`, repli EUR si vide (confirmé). Détail :
   section 2.

### Ce qui a été livré (14/09/2026)

Côté lecture datalake, un module unique sert les trois règles :
`back/src/klipso/klipso-product-limits.query.ts` lit `QteDisponible` (LEFT JOIN
sur `klipso.stock`) et `QteMaxi` pour une liste de GUID produits, en requête
paramétrée découpée par lots de 500.

- **Règles pures** : `klipso-quantity-rules.ts` (rupture, stock insuffisant,
  dépassement de plafond). Une contrainte absente ne bloque jamais.
- **Garde-fou applicatif** : `klipso-quantity-guard.service.ts`, appelé aux deux
  points de contrôle, qui porte la politique de dégradation décidée en 1.3.
- **Points de branchement** : `RecommendationCartService.setItems` (panier) et
  `KlipsoBasketExportService.runExport`, juste avant la construction du corps
  `Basket/Valorize`, donc aussi en mode trace dry-run.
- **Colonnes neuves** : `expo_product.qte_maxi` et `expo_session.klipso_devise`
  (migration `20260914120000_klipso_qte_maxi_and_devise`), remplies par
  l'enrichissement datalake du recalcul reco. `stock_disponible` n'est pas
  touché, cf. 1.3.
- **Front** : le sélecteur de quantité du panier borne désormais à la plus basse
  des deux limites (stock disponible et `QteMaxi`) et nomme celle qui est
  atteinte.

Le reste (comptes Gaia par instance, ordre de config staging, dette de revue) ne
bloque pas le développement mais conditionne la mise en prod elle-même — sections
3 à 5.

### Audit complet de la branche (15/09/2026)

Revue de toute la branche `klipso` (105 fichiers, ~7 500 lignes) et pas seulement
des trois règles ci-dessus, avant mise sur staging. Corrigé dans `06f30ef` :

- **Une simulation était comptée comme un devis poussé.** Un export en
  `savePanier:false` (ou en trace dry-run) est enregistré en SUCCESS pour
  l'historique, mais rien n'existe côté Klipso. L'état du panier passait quand
  même à `PUSHED` : bouton d'export masqué, et nouvel export du même panier
  court-circuité au motif « déjà exporté sans modification ». C'était un blocage
  du déroulé prévu lui-même — tester en simulation puis passer en écriture réelle
  laissait tous les paniers testés incapables d'être poussés, leur contenu étant
  inchangé donc leur hash identique. Le chemin brief excluait déjà les
  simulations : l'asymétrie confirme l'oubli. Corrigé des deux côtés, front
  compris (le bandeau récapitule la simulation, le bouton reste offert).
- **Une simulation pouvait servir de cible à une mise à jour de lignes.** Avec
  `KLIPSO_UPDATE_STRATEGY=update`, le panier visé était le dernier export réussi,
  simulation comprise, dont l'identifiant Gaia ne correspond à aucun panier
  persisté. Seuls les devis réels sont désormais éligibles.
- **Identifiant du panier perdu si le passage en devis échoue.** Quand
  `Basket/Valorize` réussit mais que `Entity/Save` échoue, le panier existe chez
  le client ; il était enregistré en FAILED avec `gaiaPanierId: null`, donc
  introuvable depuis le VAS, et un nouvel export en créait un second. L'identifiant
  et la réponse Gaia sont désormais conservés, et le message d'erreur nomme le
  panier à vérifier avant de relancer.

Vérifié sain, données à l'appui plutôt que sur lecture : jetons Gaia masqués dans
les logs et jamais renvoyés en lecture GraphQL (seul `klipsoBasicTokenConfigured`
l'est), écriture réservée au rôle ADMIN, cloisonnement par session sur les deux
mutations d'export, cache de jeton Gaia indexé par instance, et aucun doublon de
GUID produit en staging (0 doublon intra-session, 0 GUID partagé entre sessions
sur 616 produits) — l'appariement des lignes à la mise à jour est donc sûr.

Les 7 migrations de la branche ont été rejouées sur une **copie de la structure
staging** : elles s'appliquent toutes, et le seul écart restant avec le schéma
Prisma est le drift hérité connu du dépôt (index GIN tsvector, deux `DROP
DEFAULT`, renommages cosmétiques). Aucun drift nouveau. Le backfill de
`klipso_produit_id` a été simulé sur les données staging réelles : 100 % des
identifiants historiques sont bien des GUID.

---

## 1. Règles de saisie des quantités

### 1.1 `QteMaxi` — quantité maximale par produit

- Source : `klipso.produit.QteMaxi` (decimal). **Présent dans le datalake**,
  renseigné sur ~21 000 des 258 000 produits : la contrainte n'existe que pour
  certains produits, conformément à la règle (« si celui-ci est renseigné »).
- Confirmé par Marie (03/09) : le contrôle doit être fait **côté VAS**, pas
  attendu de Gaia.
- LENI (11/09, ticket #50738) : **en attente de retour** sur ce que fait l'API
  en cas de dépassement (rejet de ligne, rejet du devis entier, ou autre).
- **Décision (14/09) : on ne bloque pas la mise en prod sur cette réponse.**
  Une fois notre garde-fou posé, on n'enverra plus jamais de quantité hors
  limite à Gaia — donc on ne testera jamais ce chemin en usage normal, et
  l'absence d'erreur ne prouvera rien sur le comportement de Gaia. Risque
  résiduel assumé si le garde-fou a un bug ou une valeur périmée :
  comportement Gaia inconnu. C'est le même niveau de risque que celui déjà
  accepté sur le stock (1.3), où LENI a confirmé qu'aucun filet n'existe côté
  Gaia — donc rien de nouveau.
- ⚠️ **`QteMaxi = 0` veut dire « pas de limite », pas « commande interdite »**
  (vérifié dans le datalake le 14/09). C'est la valeur par défaut de la colonne :
  620 produits sont à 0 contre 20 363 à une valeur positive, et ces zéros ont été
  commandés des milliers de fois (2 778 lignes de panier pour « Frais d'inscription
  partenaires », 2 340 pour « E-badges exposants »). `QteMini` suit la même
  convention, 28 148 zéros pour 1 701 valeurs positives. Les traiter comme un
  plafond réel bloquerait des produits parfaitement commandables, dont 40 sur le
  seul SIAL 2026. Le code ramène donc tout zéro à « pas de plafond »
  (`toKlipsoMaxQuantity`).
- ✅ Fait (14/09) : colonne `expo_product.qte_maxi` remplie par
  `enrichProductsKlipsoQteMaxi` (recalcul reco et `data:import --catalog`),
  exposée en GraphQL pour borner le sélecteur de quantité du panier. Le contrôle
  bloquant, lui, relit la valeur en direct dans le datalake au moment de
  l'export : la colonne n'est qu'un confort de saisie, un plafond modifié côté
  Klipso depuis le dernier import ne passe donc pas au travers.

### 1.2 `NbDecQte1` — nombre de décimales autorisées

- Source : `klipso.produit.NbDecQte1` (int). **Présent et renseigné à 100 %**,
  valeurs observées de 0 à 2.
- État actuel : `normalizeLineQuantity` fait `Math.max(1, Math.floor(q))`, donc on
  n'envoie que des entiers ≥ 1. **Compatible avec toutes les valeurs** — on est plus
  strict que la règle.
- À faire : rien d'urgent. Le sujet ne se pose que si l'on veut un jour autoriser
  les quantités décimales.

### 1.3 `QteDisponible` — un plafond parmi deux

- Première source : `klipso.stock.QteDisponible`, joint via
  `klipso.produit.IdStock`. ⚠️ **Elle ne fait pas foi à elle seule**, voir la
  correction du 17/09 plus bas et l'issue #7 : Klipso ne réserve pas sur nos
  salons, donc cette valeur y affiche le quota brut. Elle est croisée avec
  `Product.stockDisponible` du catalogue VAS. La table `klipso.stock` elle-même est remplie à
  100 % sur ses 42 679 lignes, **mais la couverture réelle depuis
  `klipso.produit` est faible** : sur 259 015 produits, 37 723 ont un
  `IdStock` renseigné, dont **9 564 pointent vers une ligne `klipso.stock`
  inexistante** → seulement **28 159 produits (11 %)** ont un stock
  effectivement exploitable (vérifié 14/09). Les ~89 % restants n'ont aucune
  donnée de stock Klipso.
- Conséquence pour l'implémentation : un produit sans `IdStock` valide ne doit
  **pas** être traité comme en rupture — même convention que le filtre
  existant dans `exhibitor-scored-product.service.ts`
  (`OR: [{ stockDisponible: null }, { stockDisponible: { not: 0 } }]`) :
  absence de donnée = disponible par défaut, seul un `QteDisponible = 0`
  explicite bloque.
- Le recommender calcule `stock − quantités vendues` (cf.
  `vas_recommender/extract.py`, étape 5c). Ce n'est **pas** une approximation de
  dépannage : `dwh.mvp_ai_vas_produit.stock` est le stock brut (mesuré 17/09, il
  vaut `klipso.stock.Stock` sur 100 % des 27 963 lignes joignables), et déduire
  les ventes de l'édition est la seule façon d'obtenir une disponibilité juste.
  La colonne `stock_disponible` du lake, elle, n'est renseignée que sur 3 266 des
  405 478 lignes, trop épars pour servir de source.
- Confirmé par Marie (03/09) : contrôle attendu **à la mise au panier**
  (`QteDisponible > 0`) **et** re-sécurisé **au moment de l'envoi du devis**,
  puisque le stock a pu évoluer entre-temps.
- Confirmé par LENI (11/09, ticket #50738) : **aucune méthode API pour le
  contrôle du stock**, ni au moment de l'envoi. LENI propose d'étudier une
  évolution si on le souhaite, mais rien n'existe à date. Donc le second
  contrôle (juste avant `Basket/Valorize` dans
  `back/src/klipso/klipso-basket-export.service.ts`) est **entièrement à notre
  charge**, Gaia ne rattrapera rien.
- ⚠️ **`GestionDepassement = 'Illimite'` prime sur le stock.** 3 351 des 42 692
  lignes de stock du lake sont dans ce cas, dont 1 458 à zéro : le stock n'y est
  qu'indicatif et commander au-delà fait partie du paramétrage du salon. Aucun
  produit des six salons VAS n'est concerné aujourd'hui (tous en `NonAutorise`,
  vérifié le 14/09), mais un changement de réglage suffirait à faire refuser des
  commandes légitimes. Même prudence pour `DepassementAutorise` (6 lignes, valeur
  1.0) dont l'unité n'est pas documentée, quantité ou pourcentage : on renonce au
  blocage au lieu de deviner. **Question ouverte pour LENI.**
- ⚠️ **Corrigé le 17/09** : `QteDisponible = Stock - QteReservee` est exact sur
  les 42 692 lignes, mais `QteReservee` reste à zéro sur nos salons (SILMO PARIS
  2025 et 2026 : 178 produits vendus, 178 à zéro). Cette valeur n'est donc **pas**
  nette de nos ventes, et la version initiale de cette ligne (« pas de soustraction
  à refaire ») était fausse. Détail dans l'issue #7.
- **Le contrôle au panier ne porte que sur les lignes ajoutées ou augmentées.**
  `setItems` réécrit le panier entier à chaque sauvegarde : tout revalider gèlerait
  le panier dès qu'un produit déjà dedans passe en rupture, au point d'empêcher de
  l'en retirer. Le produit fautif reste arrêté à l'export.
- ✅ Fait (14/09, complété le 17/09) : les deux points de contrôle lisent
  `klipso.stock.QteDisponible` **en direct** dans le datalake, sans colonne
  persistée, et le croisent avec `Product.stockDisponible` lu en base locale. C'est la fraîcheur qui
  justifie le second contrôle : la figer en base le viderait de son sens.
  Contrepartie à garder en tête, le datalake est une réplique, pas du temps réel
  (mesuré le 14/09 : données arrêtées au 11/09). C'est le meilleur filet
  disponible puisque l'API Gaia n'en propose aucun.
- ✅ **Décision révisée le 17/09 : `stock_disponible` est désormais opposé** au
  même titre que `QteDisponible`, via `resolveAvailableQuantity` qui retient la
  plus basse des deux. La décision du 14/09 de ne pas le réutiliser reposait sur
  l'idée que `QteDisponible` faisait foi ; elle laissait le serveur accepter des
  produits que l'UI refuse. Le sens de lecture reste à sens unique : on lit
  `stock_disponible`, on ne l'écrit jamais depuis Klipso, donc reco, catalogue V2
  et prompts sont inchangés.
- **Décision (14/09) — comportement si le datalake est injoignable au moment
  de l'export** : fail-closed à l'export (bloquer, message explicite « contrôle
  de stock indisponible, réessayez »), fail-open à la mise au panier (le panier
  reste un brouillon interne, rien n'est envoyé à Klipso à ce stade). Logique :
  c'est à l'export que Marie demande de sécuriser, et LENI confirme que Gaia ne
  rattrape rien — laisser passer là serait le trou qu'on referme. Bloquer aussi
  la mise au panier serait trop strict pour une action fréquente qui n'écrit
  jamais dans Klipso.

---

## 2. Devise en dur

Deux endroits envoient `EUR` sans se poser de question :

- `back/src/klipso/klipso-basket-export.service.ts:300` — `const devFact = 'EUR'`
- `back/src/data-import/generated-catalog-import.ts:375` — `currency: 'EUR'`

Source disponible : **`klipso.evenement.DevisesFact`**, donc la devise se joue au
niveau de l'évènement. Valeurs en base : 98 évènements en EUR, **3 en USD**, 207 non
renseignés.

Le cas USD est concret et nous concerne : **Vinexpo Americas** (`VINEXPOAM25`,
`VINEXPOAM26`), sur l'instance `cmxpwine` — la famille Wine Paris fait partie des
salons VAS.

Confirmé par LENI (11/09, ticket #50738) : **en l'absence de `DevisesFact`,
l'euro est utilisé par défaut** côté Gaia. Notre code doit faire pareil pour
rester cohérent.

✅ Fait (14/09) : `DevisesFact` est remontée sur `expo_session.klipso_devise` par
le même enrichissement datalake que `klipso_instance` et `gaia_event_id`, puis
lue à deux endroits, le `DevFact` envoyé à Gaia (via `GaiaInstanceContext`) et la
devise des produits à l'import catalogue. Le repli EUR est centralisé dans
`back/src/klipso/klipso-devise.ts`.

Une précaution d'ordonnancement : dans `reco-import.service.ts`, le contexte
Klipso est désormais résolu **avant** l'import du catalogue. Dans l'autre sens,
un salon facturé en USD importerait son premier catalogue en euros.

---

## 3. Compte Gaia par instance — saisie dès l'ajout du salon

Comexposium confirme qu'**il faut un compte Gaia par instance**, et le datalake
recense 23 instances actives pour 2026 et au-delà, dont les cinq salons VAS :
`cmxpsilmo`, `cmxpsial`, `cmxpwine`, `cmxpretromobile`, `cmxpgourmet`.

État des demandes (14/09) : `cmxpsilmo` demandé à Moussa Cisse le 03/09,
transmis par mail séparé — à vérifier si reçu. Les 4 autres pas encore
demandés.

Aujourd'hui les identifiants Klipso ne sont saisissables **qu'après** la création du
salon, via la popup « Configurer » (`updateSession`, ADMIN) — ils ont été retirés de
`CreateExpoSessionInput` pour une raison d'autorisation légitime : un MANAGER peut
créer un salon, seul un ADMIN doit poser un secret.

À faire : permettre de renseigner le compte **au moment de l'ajout du salon dans la
VAS**, sans réintroduire le trou d'autorisation. Piste : garder la création ouverte au
MANAGER, et enchaîner sur l'écran de configuration Klipso réservé à l'ADMIN, plutôt
que de rendre le champ optionnel dans la mutation de création.

À noter : deux éditions d'un même salon partagent l'instance mais demandent deux
saisies du jeton.

### Le code analytique ne donne pas toujours le code évènement Klipso

`fetchSessionKlipsoContextFromDatalake` retire un `A` initial au code analytique de la
session et cherche `klipso.evenement.Code` avec le résultat. Mesuré le 18/09 sur les
huit salons de staging : **la convention ne tient que pour trois familles sur six.**

| salon | code analytique | cherché | code Klipso réel | instance |
|---|---|---|---|---|
| SILMO Paris 25/26 | `ASILMO25/26` | `SILMO25/26` | identique ✅ | `cmxpsilmo` |
| SIAL Paris 2026 | `ASIAL26` | `SIAL26` | identique ✅ | `cmxpsial` |
| RETROMOBILE 26/27 | `ARETRO26/27` | `RETRO26/27` | identique ✅ | `cmxpretromobile` |
| Créations & Savoir-Faire 2026 | `ACAP26` | `CAP26` | **`CSF26`** ❌ | `cmxpdiy` |
| One to One Monaco 2027 | `AECOONE27` | `ECOONE27` | **`1TO12027`** ❌ | `cmxpec1to1` |
| Wine Paris 2027 | `AWPVP27` | `WPVP27` | **`WW26`** ❌ | `cmxpwine` |

Pour les trois derniers, l'enrichissement datalake ne résout **rien** : ni instance, ni
`gaiaEventId`, ni devise. Il faut les saisir à la main dans la popup « Configurer ».
Wine Paris porte pourtant `cmxpwine` en base, donc l'instance y a été posée par un
autre chemin que cet enrichissement.

Ce n'est pas une panne mais une hypothèse trop étroite : les codes analytiques suivent
la nomenclature Comexposium, les codes évènement celle de Klipso, et elles ne
coïncident que par habitude. Deux pistes si on veut automatiser : une table de
correspondance explicite par salon, ou une résolution par `x_GUIDEVT` plutôt que par
code.

Effet de bord favorable : sur ces trois salons, l'auto-remplissage ne peut pas poser
une instance de production par surprise, qui est le piège décrit en section 4.

---

## 4. Déploiement staging et prod — ordre à respecter

Rappel : ces étapes sont exécutées par **Xavier**, jamais par Claude (cf.
avertissement en tête de fichier). Cette section documente l'ordre correct pour
que la personne qui déploie ne se fasse pas piéger.

### Staging

Config `cli-admin > deploy` : `push origin/klipso → origin/staging`
(fast-forward), **`reset: non`** — préserve la base.

**Piège vérifié directement dans le datalake** (mesuré, pas supposé) :
`enrichSessionKlipsoContext` ne remplit `klipsoInstance`/`gaiaEventId` que si le
champ est vide, et tourne dans le recalcul reco. Pour `SILMO26`, la requête du
code (tri par `x_Actif DESC, x_Annee DESC, ModifieLe DESC`) renvoie `cmxpsilmo`
(actif, 2026), pas `CmxpSilmoTest` (inactif). Donc si le recalcul reco est
lancé avant d'avoir saisi l'instance de test, staging pointe vers la
**production**.

Ordre obligatoire :
1. Deploy (code + migrations, dont `20260914120000_klipso_qte_maxi_and_devise`
   et `20260918150000_klipso_export_lock`)
2. Popup **Configurer** → instance `cmxpsilmotest`, EventId
   `462c91f2-844b-f011-a8d8-005056ace99d`, jeton (rôle ADMIN)
3. Recalcul reco depuis l'admin → remplit les GUID exposants
   (`klipsoSocieteId`/`klipsoIndividuId`), la devise de la session
   (`klipso_devise`) et les plafonds produits (`qte_maxi`)
4. `KLIPSO_SAVE_PANIER=true` dans `back/.env` pour un vrai test d'écriture.
   Vérifié le 17/09 : c'est bien ce fichier que charge `ConfigModule`
   (`envFilePath: ['.env', '.env.local']`, cwd = `back/`). `.env.staging`, cité ici
   par erreur jusqu'au 17/09, n'existe pas sur la VM.

**Il n'y a plus de crédential Gaia dans le `.env`, et on ne peut plus en poser.**
Le jeton se saisit dans la popup « Configurer », par salon, à côté de son instance.
Voir la section 7 pour le détail du problème et de sa correction.

`KLIPSO_SAVE_PANIER=true` ne fait pas sortir du dry-run : sur staging, seul SILMO
écrira, dans `cmxpsilmotest`, parce qu'il porte un jeton de session. Les quatre
salons dont l'instance a été auto-remplie en production restent muets.

**Le moteur reco fait partie du livrable, et le deploy s'en charge.** Les GUID
exposants ne viennent pas du back : ils arrivent par les colonnes
`Id société Klipso` / `Id contact participation Klipso` de `exposants_cible.csv`,
produites par `vas_recommender`. Cette branche modifie donc deux livrables. Le
service ne tourne pas sur le checkout mais sur une copie installée dans
`/opt/vas_recommender/lib/python3.12/site-packages/`, le checkout ne servant qu'à
charger le `.env` — mais `deploy/staging-refresh.sh` réinstalle le venv à chaque
passage (`pip install "$ROOT/vas_recommender"`, ligne 140, hors condition
`--reset`) puis redémarre le service. Vérifié le 15/09 après déploiement : paquet
installé réécrit, services redémarrés.

Contrôle en une commande si un doute subsiste :

```
grep -c fetch_dossier_exp_klipso \
  /opt/vas_recommender/lib/python3.12/site-packages/vas_recommender/datalake.py
```

`1` = moteur à jour, `0` = il tourne encore l'ancienne version, ce qui n'arrive
que si le code a été mis à jour à la main sans passer par le deploy. Le repli est
alors `npm run data:import -- --exhibitors`, qui appelle
`enrichExhibitorsKlipsoGuids` et lit `klipso.dossier_exp` directement. Attention,
cette commande ré-importe aussi les exposants depuis les CSV historiques.

État staging mesuré avant le déploiement du 15/09 : aucun GUID Klipso sur les
exposants, les colonnes n'existant pas encore en base. Les dossiers Calypso, eux,
sont là : 7 333 sur SIAL 2026, 855 sur SILMO 2026, de quoi tester.

Le contrôle de stock, lui, ne demande aucune étape de configuration : il lit le
datalake à chaque mise au panier et à chaque export. Il exige en revanche que
`DATALAKE_SQL_*` soit renseigné sur l'environnement, faute de quoi il se
désactive avec un avertissement au lieu de bloquer.

### Recette staging — suivi dans l'issue #8

Le déroulé de la recette, son état d'avancement et les mesures qui l'accompagnent
vivent dans **[l'issue #8](https://github.com/wearegraphite/comexposium_VAS/issues/8)**,
avec une case par vérification. C'est la source à jour : ce document n'en garde que
les conclusions durables, pas le journal des tests.

Paliers : 0 dry-run intégral, 1 appels HTTP réels sans écriture
(`savePanier:false`), 2 écriture réelle (`KLIPSO_SAVE_PANIER=true`). Les paliers 0
et 1 sont verts au 17/09, le palier 2 attend le redéploiement.

### Mesure : le stock Klipso n'est jamais décrémenté sur nos salons (issue #7, close)

Repéré en testant le garde-fou, qui acceptait des quantités que l'UI refuse. Le
premier diagnostic concluait à un double décompte des ventes côté moteur reco. La
mesure exhaustive dit l'inverse : **c'est le garde-fou qui avait tort**.

**1. `dwh.mvp_ai_vas_produit.stock` est le stock brut, pas un stock net.**
`mvp_ai_vas_produit` est une `USER_TABLE`, pas une vue : sa définition n'est pas
lisible, il a fallu mesurer. Jointure sur les 405 478 lignes de la table, via
`produit_id_kli` → `klipso.produit.IdStock` → `klipso.stock` :

| | lignes |
| --- | --- |
| joignables à `klipso.stock` | 27 963 |
| `dwh.stock = klipso.stock.Stock` | **27 963 (100 %)** |
| `dwh.stock = QteDisponible` | 26 629 |
| écarts | 1 334, exactement les lignes où `QteReservee <> 0` |

Les six produits du premier diagnostic avaient **tous** `QteReservee = 0`, cas où
`Stock` et `QteDisponible` sont égaux par construction : l'échantillon ne pouvait
pas départager les deux hypothèses. Sur les 1 334 lignes qui tranchent, l'écart est
net (WINE PARIS 2025, `VI_30000VLEGER` : `dwh.stock = 696 = Stock`, alors que
`QteDisponible = 1`).

**2. Klipso ne réserve rien sur nos salons.** Sur les produits vendus ayant une
ligne de stock : SILMO PARIS 2026, 83 produits vendus, 83 à `QteReservee = 0` ;
SILMO PARIS 2025, 95 sur 95. `PUBEDIT_005` porte 5 lignes de
`klipso.commande_ligne` non supprimées et sa ligne de stock, créée le 12/05/2026,
n'a jamais été modifiée pendant que les commandes rentraient jusqu'au 08/09. Sur
SIAL PARIS 2024 le mécanisme fonctionne à moitié (14 produits sur 74), donc c'est
un paramétrage absent, pas une colonne morte.

**3. Les cinq « épuisés » le sont vraiment.** PUBEDIT_007/008/009 sont la 2ème, la
3ème et la 4ème de couverture du guide de visite : quota 1, un exemplaire vendu
chacun. Klipso annonce « 1 disponible » sur les trois. `PUBEDIT_010` et
`PUBWEB_017` n'ont **aucune** ligne `klipso.stock` : absence de contrainte ne veut
pas dire stock infini, leur quota vient du CSV métier, qui déclare lui-même
`PUBEDIT_010` à `stock=1, vendu_a_date=1`. `WEBEDIT_001` (« affiché 33, Klipso en a
100 ») n'a pas non plus de ligne de stock : le 100 vient du CSV, 67 ventes au
datalake, 33 restants, correct.

**Correctif.** `resolveAvailableQuantity` croise désormais `Product.stockDisponible`
(catalogue VAS) et `klipso.stock.QteDisponible`, et retient la plus basse. Ce n'est
pas un cumul : chaque source ne peut que révéler une contrainte que l'autre a
manquée. Le contrôle catalogue ne dépend que de Postgres, il tourne donc même quand
le lake est indisponible, et une ligne sans GUID Klipso est désormais contrôlée elle
aussi. Le serveur ne contredit plus l'UI.

**Reste à poser à Marie Dartigues / Moussa Cisse** : pourquoi la gestion de stock
Klipso n'est-elle pas active sur SILMO alors qu'elle l'est partiellement sur SIAL ?
Tant qu'elle ne l'est pas, `QteDisponible` reste un quota brut et le catalogue VAS
est la seule source de disponibilité réelle. Rien à corriger dans `extract.py`, dont
l'étape 5c est juste : la mesure y est gravée en commentaire.
### Production

Le bouton « créer le devis » **n'est pas masqué** en l'absence de config Klipso
sur une session — il répond juste « Session non configurée pour Klipso » au clic.

1. Deploy (il embarque la réinstallation de `vas_recommender`, cf. staging)
2. Popup Configurer → instance `cmxpsilmo` + jeton (ADMIN)
3. Recalcul reco → GUID exposants
4. `KLIPSO_SAVE_PANIER=true` en env prod
5. **Avant, pas après** : les trois points de la section 0 doivent être codés et
   déployés — sinon aucun contrôle de stock ni de quantité maximale n'est
   appliqué en prod. Codés depuis le 14/09, reste le déploiement.

---

## 5. Dette issue de la revue de la PR #3

Non bloquant pour le merge, à traiter ensuite.

- ✅ **Secret Gaia stocké en clair** dans `expo_session.klipso_basic_token` —
  chiffré au repos (AES-256-GCM, `klipso-token-cipher.ts`). Voir la section 8 pour
  le vecteur réel, la clé par environnement et la manœuvre de déploiement.
- **N+1 sur l'enrichissement datalake** : une requête `SELECT TOP 1` par exposant.
  Se verra à la volumétrie de production.
- **N+1 dans `toGraphqlExport`** : un `expoSession.findUnique` par ligne d'export.
- **Doublon dans `RecommendationCartKlipsoFieldResolver`** : les deux `ResolveField`
  refont la même requête exposant et recalculent le même hash.
- ✅ **~1 Mo de PDF committés dans `docs/klipso/`** — supprimés du dépôt (`e55abb8`).
- ✅ **Aucun verrou contre un double export simultané** (deux onglets, deux
  commerciaux sur le même exposant) — les exports d'un même salon sont désormais
  sérialisés par un verrou en base (`klipso-export-lock.service.ts`). Détail et
  vérification : section 11.
- ⚠️ **`supersededByExportId` était écrit à l'envers** — corrigé, mais l'historique
  reste faux et n'est volontairement pas migré : plus personne ne le lit. La déduction
  de stock repart du dernier devis par lignée (section 9). Toujours pas exposé en
  GraphQL ni consommé par le front.
- ✅ **`gaia-client` perdait le code HTTP sur réponse non-JSON** — corrigé
  (`a812f08`). Le cas s'est produit en vrai le 17/09 : Gaia répond `401` avec un
  corps **vide**, et `res.json()` levait « Unexpected end of JSON input », effaçant
  le code HTTP. Le corps est désormais lu en texte avant d'être parsé, et le message
  nomme le statut. Parsing partagé dans `gaia-response.ts`, six tests dont le cas
  observé.
- **`klipso_devise` n'est jamais rafraîchie** une fois renseignée (comme
  `klipsoInstance`, pour ne pas écraser une saisie manuelle). Si un salon change
  de devise de facturation côté Klipso, il faut la corriger à la main.

---

## 6. Encore ouvert / sans réponse

- **`QteMaxi` côté Gaia** : LENI n'a pas encore répondu (en attente au 11/09).
  Ne bloque plus la mise en prod (décision du 14/09, section 1.1), risque
  résiduel documenté plutôt que résolu.
- **Question d'organisation posée par Marie** (03/09, hors périmètre
  technique) : qui est le bon interlocuteur côté Singulier pour donner à
  Comexposium de la visibilité sur les projets à venir ? Décision Xavier, pas
  une question de code.
- **Unité de `DepassementAutorise`** : quantité absolue ou pourcentage ? Renseigné
  sur 6 lignes de stock seulement, toujours à 1.0, et curieusement combiné à
  `GestionDepassement = 'NonAutorise'`. En attendant, le code ne bloque pas sur ces
  stocks. Aucun n'appartient à un salon VAS, l'enjeu est donc théorique à ce jour.
- **Limites de débit en production** : répondu par LENI (11/09) — aucune limite
  à date, évolution prévue rentrée 2027, LENI propose une revue de nos appels
  si on le souhaite. Rien de bloquant, resté ici comme trace de la réponse.

---

## 7. Identifiants Gaia — une credential globale ne peut plus exister

Relevé le 17/09/2026 pendant la recette, corrigé dans la foulée. Ce n'était pas un
bug au sens strict : rien ne se comportait mal. C'était une propriété de sûreté qui
ne reposait sur rien d'autre qu'une consigne.

### Ce qui n'allait pas

Trois mécanismes se combinaient :

1. `resolveTraceDryRun` traitait `KLIPSO_API_KEY` et `KLIPSO_BASIC_TOKEN` comme une
   credential **globale**. En poser une faisait sortir du dry-run **toutes** les
   sessions d'un coup.
2. `getAuthorizationHeader` court-circuitait sur le jeton de session ; sans jeton, il
   se repliait sur la credential d'environnement. Les sessions servies par ce repli
   étaient donc exactement celles que personne n'avait configurées à la main.
3. `enrichSessionKlipsoContext` remplit les instances vides depuis
   `klipso.x_sites_bo_V4`, qui ne contient **que des instances de production**.

Mis bout à bout : poser une clé dans un `.env` dirigeait des appels réels vers les
instances de production des salons qu'on croyait inertes. Mesuré sur staging le
17/09, quatre sessions sur huit étaient dans ce cas (`cmxpretromobile` ×2,
`cmxpsial`, `cmxpwine`). Avec `KLIPSO_SAVE_PANIER=true`, c'étaient de vraies
écritures.

Ce n'était pas un choix. `KLIPSO_API_KEY` date de `df49574`, la première version
SILMO-only, où une credential unique était parfaitement cohérente. Le jeton par
session est arrivé plus tard (`d5e5cd5`), par-dessus, sans que l'ancien chemin soit
retiré. Et il est incompatible avec la section 3 : Comexposium délivre **un compte
Gaia par instance**, donc une credential unique ne peut structurellement pas servir
23 instances.

### Ce qui a été fait

L'invariant posé est : **une credential et l'instance qu'elle sert viennent
toujours du même enregistrement**, saisi d'un seul geste par un ADMIN dans la popup
« Configurer ».

- `KLIPSO_API_KEY`, `KLIPSO_BASIC_TOKEN` et `KLIPSO_AUTH_MODE` sont **supprimés** :
  du code, du type `KlipsoConfig`, et de `.env.example`.
- `resolveTraceDryRun(env, sessionBasicToken)` ne regarde plus que la session. Une
  session sans jeton reste en dry-run, quoi qu'on mette dans l'environnement.
  `KLIPSO_TRACE_DRY_RUN=true` reste un coupe-circuit ; `=false` ne peut plus forcer
  un appel réel sans jeton.
- `GaiaAuthService` se réduit à former l'en-tête Basic depuis le jeton de session, et
  lève une erreur nommant l'instance s'il est absent. Le flux ApiKey
  (`account/getApiKeyAccessToken`, cache, refresh) est retiré : il n'était alimenté
  que par l'environnement, personne ne nous a jamais délivré de clé API, et le seul
  essai réel (17/09) a renvoyé `ApiKeyInvalid`. Si Comexposium en fournit un jour, il
  prendra la même route que le jeton Basic, un champ par session.
- `enrichSessionKlipsoContext` ne pose plus jamais `klipsoInstance` sur une session
  qui porte déjà un jeton. C'était le dernier chemin par lequel un jeton pouvait se
  retrouver braqué sur une instance qu'il ne visait pas. `gaiaEventId` et
  `klipsoDevise` restent enrichis : ils ne portent aucun secret et ne décident pas
  de l'instance appelée.

Effet de bord visible : la trace dry-run ne contient plus d'étape
`account/getApiKeyAccessToken`, et l'en-tête y apparaît en `Basic <jeton session>`.

Trois tests de non-régression nomment explicitement le trou refermé, dans
`klipso-gaia-trace.spec.ts`, `gaia-auth.service.spec.ts` et
`klipso-guid-enrichment.spec.ts`.

### Trouvé au palier 2 : les identifiants de ligne mémorisés n'étaient pas ceux de Gaia

Mesuré sur `cmxpsilmotest` le 17/09/2026, corrigé dans la foulée. La stratégie
`KLIPSO_UPDATE_STRATEGY=update` ne pouvait pas fonctionner.

`Basket/Valorize` est asymétrique : la requête porte les lignes sous `Lignes`, la
réponse les rend sous **`SetPanierLignePanier`**. Le code lisait `Lignes` en retour,
donc toujours `undefined`, et se repliait sur les identifiants qu'il avait lui-même
générés avant l'appel.

Or en écriture réelle Gaia **ignore ces identifiants et assigne les siens** :

| | identifiant de ligne |
| --- | --- |
| envoyé par nous | `bbbbbbbb-1111-2222-3333-555555555555` |
| assigné par Gaia | `cf5d3092-a6b2-f111-b8ed-005056a8ef5e` |

On mémorisait donc des lignes qui n'existent pas chez lui. `Entity/Save` sur
`PanierLigne` répondait `EntityNotExist`, vérifié côte à côte : notre identifiant est
refusé, celui de Gaia accepté (`isValid: true`).

**La simulation ne pouvait pas le révéler** : en `savePanier: false`, Gaia se contente
de renvoyer les identifiants qu'on lui a envoyés. Il faut une écriture réelle pour
voir la différence, ce qui explique que les paliers 0 et 1 soient passés au vert
dessus.

Correctif : lire `SetPanierLignePanier`. Le test unitaire existant sur
`toLineSnapshots` passait déjà, puisqu'il alimentait la fonction directement ; le
trou était chez l'appelant. Le test ajouté porte donc sur `exportCart`, et il a été
vérifié qu'il échoue sur l'ancien code.

À noter : les exports faits **avant** ce correctif portent des identifiants de ligne
fantômes et ne sont pas rattrapables en mise à jour. Seuls des devis de test sont
concernés.

### Contrat de `Entity/Save` sur `PanierLigne`, mesuré faute de documentation

La stratégie `update` échouait encore après le correctif ci-dessus. Trois choses
étaient fausses, toutes mesurées sur `cmxpsilmotest` le 17/09/2026.

**1. `_ActionFlag: "insert"` n'existe pas.** Gaia répond « Bad format for property ».
Les valeurs testées une à une : `insert`, `add`, `new`, `Insert` refusées ; `create`
et `Create` acceptées. Seul `update` était documenté chez nous, `insert` et `delete`
étaient des suppositions. `update` et `delete` fonctionnent, vérifiés.

**2. La création exige deux codifications** que le mapper n'envoyait pas, révélées
l'une après l'autre par `PropertyIsMandatory` :

| propriété | valeur | source |
| --- | --- | --- |
| `TarifType` | `HorsTaxe` | `klipso.panier_ligne.TarifType`, **une seule** valeur sur 2 559 697 lignes |
| `ModSaisie` | `UneQte` | `klipso.panier_ligne.ModSaisie` : `UneQte` 1 873 269, `DeuxQte` 675 474, `Taux` 10 954. Nos lignes ne portent qu'un `Qte1` |

Ce sont des codifications, pas du texte libre : `TarifBase`, `Base` et `Standard`
sont refusés en `UnknowCodeCodification`. Les valeurs viennent donc du datalake, pas
d'une intuition.

**3. Gaia assigne l'identifiant, là aussi.** L'`Id` envoyé à la création est traité
comme une clé de corrélation, renvoyée en `_FakeId`, et Gaia assigne le sien :

```
{"_Entity":"PanierLigne","_State":"Created",
 "_FakeId":"65f13900-a0ea-4870-a5c9-a4e5dfb38a5a",
 "Id":"ff59be69-aab2-f111-b8ed-005056a8ef5e"}
```

C'est le même principe que `SetPanierLignePanier` sur `Basket/Valorize` : **Gaia rend
toujours les identifiants qu'il assigne, et il faut les relire.** Le flux de mise à
jour jetait cette réponse, puis reconstruisait un instantané à partir d'identifiants
fraîchement générés : une mise à jour réussie rendait donc la suivante impossible.
`syncPanierLignes` rend désormais l'état des lignes tel que Gaia le connaît.

### Ce qui reste

Le jeton vivait en clair dans `expo_session.klipso_basic_token`, seule source
d'identifiants Gaia depuis cette section. Traité en section 8.

---

## 8. Jeton Gaia chiffré au repos

### Le vecteur, mesuré et non supposé

Ce n'est pas une surface d'attaque distante : la VAS n'est jamais sur Internet,
GraphQL n'expose que `klipsoBasicTokenConfigured` et la valeur n'est jamais
journalisée. C'est un problème de **copie** :

- `deploy/cron-db-backup.sh` dépose un `pg_dump` de la production dans
  `/srv/vas-dumps` chaque nuit, avec 15 jours de rétention. Quinze copies des
  identifiants Gaia de production en fichiers plats.
- Le wizard `admin → db → restore` recopie un dump **PROD** vers **STAGING** ou
  **LOCAL**. Aucune anonymisation : `cli-admin/src/services/db.ts` n'en contient
  aucune, et `DumpSelectPage.tsx` se contente de *souligner* un écart d'origine sans
  jamais le bloquer.
- Sur staging, un jeton présent suffit à sortir du dry-run (`resolveTraceDryRun`).
  Avec `KLIPSO_SAVE_PANIER=true`, ce seraient de vraies écritures en production.

### Le dispositif

AES-256-GCM dans [`klipso-token-cipher.ts`](../back/src/klipso/klipso-token-cipher.ts),
format stocké `v1:<iv>:<tag>:<chiffré>` en base64. Chiffrement à l'écriture
(`session.service.ts`), déchiffrement à la lecture (`klipso-session.service.ts`) :
deux points, le champ n'étant lu nulle part ailleurs qu'en test de présence.

Trois choix qui portent la sécurité :

1. **Une clé par environnement** (`KLIPSO_TOKEN_KEY`, `openssl rand -base64 32`).
   C'est ce qui rend un dump PROD restauré sur staging inoffensif : les jetons y sont
   indéchiffrables. La protection échoue **fermée**, sans dépendre de la vigilance de
   qui lance le restore. Les dumps ne contiennent pas le `.env`, donc le chiffrement
   neutralise exactement le vecteur actif. Il ne protège pas de qui a déjà accès au
   serveur.
2. **`sessionId` en données authentifiées.** Un jeton chiffré recopié d'un salon vers
   un autre en base ne se déchiffre pas. Sans ça, un accès en écriture suffirait à
   détourner le compte Gaia de production vers un salon de test.
3. **Aucun repli sur le clair.** Un jeton au format antérieur est refusé avec un
   message qui dit quoi faire, il n'est pas accepté « en attendant ». C'est la leçon
   de la section 7, appliquée à la base au lieu de l'environnement. Un jeton
   illisible lève aussi plutôt que d'être assimilé à une absence, qui ferait basculer
   en dry-run silencieux un commercial persuadé de pousser un vrai devis.

### Au déploiement

1. Poser `KLIPSO_TOKEN_KEY` dans le `.env` de l'environnement, **valeur distincte**
   de celle des autres. Source de vérité pour staging :
   `<clone perso>/back/.env.staging`, que la cli-admin recopie vers `/srv` à chaque
   deploy.
2. Après deploy, **ressaisir le jeton** dans la popup « Configurer » de chaque salon
   qui en portait un : les valeurs en clair existantes ne sont pas migrées. Mesuré le
   18/09 sur staging, une seule session est concernée.
3. Les jetons en clair ayant déjà circulé dans quinze dumps, la bonne hygiène est de
   les **renouveler** côté Comexposium plutôt que de ressaisir les mêmes.

### Purge au restore : la ceinture par-dessus les bretelles

Le chiffrement protège le contenu du dump ; il ne dit rien de ce qu'on fait du dump.
La cli-admin purge donc aussi les crédentials après un restore inter-environnements
(`shouldScrubCredentials` dans `cli-admin/src/services/db.ts`).

**Règle** : purge dès que l'origine du dump n'est pas l'environnement cible, l'origine
étant lue dans le suffixe du nom de fichier. **Fail-closed sur l'inconnu** : un dump
renommé, copié ou produit à la main est traité comme étranger. Purger à tort coûte une
ressaisie, ne pas purger à tort laisse vivre une crédential de production.

Trois porteuses, toutes vérifiées en base :

| table.colonne | contenu | pourquoi |
|---|---|---|
| `expo_session.klipso_basic_token` | compte Gaia du salon | chiffré par ailleurs, la purge couvre le cas où deux environnements partageraient la clé |
| `account."accessToken"` / `"refreshToken"` / `"idToken"` / `password` | jetons OAuth Microsoft délégués | **pas chiffrés**, et valables pour de vrai chez le fournisseur d'identité |
| `session` (table entière) | sessions de connexion | vidée plutôt que modifiée, `token` étant NOT NULL et unique. Aucune perte : le restore venait de remplacer les sessions de la cible par celles du dump |

Conséquence à connaître : après un restore inter-environnements, il faut se
reconnecter et ressaisir les jetons Gaia. L'écran de sélection du dump l'annonce
avant de lancer l'opération.

**Ce que ça ne remplace pas.** La purge protège un parcours, pas le fichier. Les
quinze dumps de `/srv/vas-dumps` restent en clair sur le disque, lisibles par le
groupe `vas-staging`. Mesuré le 18/09 : `GuillaumeSingulier`, `BenoitSingulier`,
`AdrienSingulier`, `XavierSingulier`, dont deux ont quitté le projet. Les trois
premiers sont aussi dans le groupe `docker`, qui vaut root sur la machine (un
conteneur peut monter n'importe quel chemin). **Le ménage dans ces deux groupes est le
meilleur rapport effort/gain de tout ce chantier**, et il ne relève pas du code.

---

## 9. Stock — opposer nos propres devis en attente

### Le trou

Ni l'une ni l'autre des deux sources du garde-fou ne bouge quand on pousse un devis :

| source | écrite par | bouge quand |
|---|---|---|
| `Product.stockDisponible` | `generated-catalog-import.ts`, valeur calculée par le moteur reco (`extract.py`, étape 5c : `stock − ventes réelles`) | à la régénération du catalogue |
| `klipso.stock.QteDisponible` | Klipso (`Stock − QteReservee`) | jamais sur nos salons, `QteReservee` restant à zéro (section #7) |

La fenêtre n'est donc pas d'une seconde mais de plusieurs jours : du départ du devis
jusqu'à ce qu'il soit devenu une vente enregistrée dans le lake **et** que le
catalogue ait été régénéré. Deux commerciaux à une semaine d'écart suffisaient à
vendre deux fois un produit à exemplaire unique, typiquement les 2ème, 3ème et 4ème
de couverture du guide de visite (quota 1 chacune).

### Le correctif

[`klipso-pending-exports.query.ts`](../back/src/klipso/klipso-pending-exports.query.ts)
rejoue la réservation que Klipso ne fait pas, à partir des devis qu'on a nous-mêmes
poussés. Troisième déduction, soustraite du minimum des deux sources existantes.

Périmètre du décompte :

- **le dernier devis de chaque lignée** (`exhibitorId` + `salespersonId`). On ne se fie
  **pas** à `supersededByExportId` : voir l'encadré ci-dessous ;
- **hors simulations**, qui n'ont rien créé chez Klipso ;
- **postérieurs au dernier `RecoJob.importedAt`** du salon. Cet horodatage est posé
  en fin de job, *après* l'import catalogue qui écrit `stockDisponible` : c'est donc
  la fraîcheur exacte de ce chiffre, et non `Product.updatedAt` qui bouge aussi sur
  une bascule de visibilité en back-office. Sans recalcul connu, tous les devis
  actifs sont décomptés (fail-closed) ;
- **hors lignée en cours** (`sessionId` + `exhibitorId` + `salespersonId`), sans quoi
  le commercial se bloquerait sur sa propre quantité en modifiant son devis.

Le message d'erreur nomme la part engagée ailleurs : sans ça il contredirait le stock
affiché à l'écran.

### `supersededByExportId` pointait à l'envers

Trouvé en recette le 18/09, pas par la relecture ni par les tests unitaires.

`persistExport` créait le nouvel export en lui posant l'identifiant du **précédent**
dans `supersededByExportId`. Or ce champ désigne l'export qui a *remplacé* celui-ci :
un export naissant ne peut pas l'avoir. Conséquence en cascade, l'`updateMany` qui
suit est gardé par `WHERE supersededByExportId IS NULL` : dès le troisième export d'une
lignée, la garde échouait et le vrai lien n'était jamais posé. Toute la chaîne
d'historique pointait vers le passé.

Mesuré sur staging, sur l'historique réel de `silmo-paris-2026` :

| logique | devis en attente sélectionnés |
|---|---|
| `supersededByExportId IS NULL` | **0** |
| dernier par lignée | **1** |

La déduction n'aurait donc jamais rien déduit. Personne ne l'avait vu parce que la
colonne était écrite sans jamais être lue, et le premier lecteur en a hérité.

Deux corrections : l'écriture ne pose plus rien à la naissance, et la requête repart du
plus récent par lignée. Le second point n'est pas seulement un contournement de
l'historique corrompu : ne dépendre d'aucune écriture passée est plus robuste, et ça
reste juste même si une écriture future se remet à mentir.

### Limites assumées

- **Un vieux devis jamais converti n'est plus décompté** après un run reco. Geler du
  stock sur des devis abandonnés bloquerait des ventes réelles, ce qui est la pire des
  deux erreurs.
- **Sur-protection possible sur SIAL et WINE**, où la gestion de stock Klipso est
  partiellement active : une quantité pourrait y être comptée des deux côtés. Refuser
  une vente de trop y est préférable à en accepter une de trop.
- **Le trou est symétrique, et il porte sur la période où un devis n'est pas encore
  une vente.** Nos propres devis ne sont décomptés que depuis le dernier run reco :
  passé un recalcul, un devis non converti sort du décompte sans entrer dans
  `stockDisponible`, qui vaut `stock − ventes réelles`. Côté Klipso c'est pire, un
  devis saisi en direct n'est jamais visible. En revanche une **vente** directe dans
  Klipso finit par l'être, au prochain recalcul, puisqu'elle entre dans les ventes
  réelles quel que soit son auteur. Donc « tout le monde passe par la VAS » réduit
  fortement le risque sans l'annuler, et un usage mixte ne le rend pas total.
- **Le paramétrage Klipso interdit déjà le dépassement, mais personne ne l'applique.**
  Mesuré le 18/09 sur SILMO PARIS 2026 : 64 produits portent un GUID Klipso, **44 ont
  un quota déclaré**, ces **44 sont en `GestionDepassement = NonAutorise`**, et
  **aucun** n'a de réservation non nulle. La règle existe donc côté Klipso, elle n'est
  jamais opposée faute de `QteReservee`. Comment la sur-vente est évitée aujourd'hui
  est une question de processus, à poser à Marie Dartigues.
- **Ça ne remplace pas une vraie réservation.** Le lake est une réplique, pas du temps
  réel. La question à poser à Marie Dartigues reste : pourquoi la gestion de stock
  Klipso n'est-elle pas active sur SILMO alors qu'elle l'est partiellement sur SIAL
  2024 (14 produits sur 74) ? C'est un paramétrage, pas une fonctionnalité absente,
  et c'est le seul correctif réellement exact.

---

## 10. Un salon mal configuré ne ressemble plus à un succès

### Le constat

Repéré en recette, en se demandant ce que voit un commercial selon l'état de la
configuration du salon.

| configuration | comportement | l'écran était-il clair ? |
|---|---|---|
| Instance seule, ou GUID seul | `resolveContext` lève, toast rouge nommant les champs manquants | oui |
| Instance **et** GUID, **sans jeton** | dry-run, export enregistré en SUCCESS, **toast vert « Panier exporté vers Klipso. »** | **non** |

Le back renvoyait pourtant le bon message, « Trace dry-run Klipso (aucun jeton Gaia
sur la session) ». Mais `use-recommendation-cart.ts` n'affiche `payload.message` que
si `skipped === true`, et en dry-run `skipped` vaut `false`. Le code tombait donc dans
le toast de succès générique. Seul indice restant : un « · Simulation » discret ajouté
à la ligne de date de la bannière.

Autrement dit : un commercial sur un salon dont le jeton n'a pas été saisi cliquait
« Créer le devis », voyait un toast vert et une bannière de devis, et croyait que
c'était parti. Exactement le scénario de la mise en production, puisque « Popup
Configurer par salon » est une étape du go et qu'un salon peut être ouvert avant.

### La décision

**La simulation n'est plus un repli sur une configuration manquante.** « Simulation »
ne veut rien dire pour un commercial, et un état qu'il ne comprend pas ne le protège
pas. Les deux situations sont désormais distinctes :

| situation | qui la provoque | comportement |
|---|---|---|
| Salon sans compte Gaia | une erreur de configuration | **export refusé**, message en clair, bouton désactivé en amont |
| `KLIPSO_TRACE_DRY_RUN=true` | un administrateur, délibérément | dry-run, inchangé |

`resolveTraceDryRun` ne lit plus que la variable d'environnement. `assertKlipsoConfigured`
refuse l'export avant tout travail, y compris le contrôle de stock : inutile de valider
les quantités d'un devis qui ne partira pas. Côté panier, `klipsoConfigured` désactive
le bouton et affiche la raison, pour que le commercial n'ait pas à cliquer pour
l'apprendre.

Conséquence : en production, `simulated` ne peut plus jamais valoir `true`, donc le mot
« Simulation » disparaît de l'écran des commerciaux.

La sûreté, elle, ne change pas : sans jeton, `GaiaAuthService` levait déjà avant tout
appel HTTP. C'est la lisibilité qui change.

### Le dernier cas, fermé lui aussi

`KLIPSO_SAVE_PANIER=false` produisait le même malentendu : appels Gaia réels mais
rollback, donc aucun devis, avec un toast vert et un badge « Simulation ».

**En production la variable n'est plus lue**, la persistance est forcée
(`resolveSavePanier`). Ça supprime surtout un piège plus grave que celui qu'on visait :
le défaut étant `false`, un `.env.prod` sans la variable faisait simuler **toute** la
production. Les commerciaux auraient poussé des devis pendant des semaines sans que
rien n'arrive chez Klipso, avec un toast vert à chaque fois. Une faute de frappe
(`True`, `1`, un espace) donnait le même résultat.

`NODE_ENV` est un discriminant sûr ici, posé explicitement des deux côtés et non
déduit, vérifié le 18/09 :

| environnement | où c'est posé | valeur |
|---|---|---|
| staging | unité systemd `vas-staging` | `Environment=NODE_ENV=development` |
| production | `deploy/docker-compose.yml` | `NODE_ENV: production` |

Le sens de la panne est le bon : un `NODE_ENV` perdu en production ramène au drapeau,
donc à la simulation, jamais à une écriture non voulue chez le client.

**Bilan des trois sources de `simulated`** : plus aucune ne peut valoir vrai en
production. Salon sans jeton = export refusé, dry-run réservé à `KLIPSO_TRACE_DRY_RUN`
qu'on ne pose pas en prod, et `savePanier` forcé. Le mot « Simulation » a disparu de
l'écran des commerciaux.

---

## 11. Verrou d'export — deux exports simultanés sur un salon

### Les deux fenêtres

Le chemin d'export est deux fois de la forme « je lis, je décide, j'écris », et rien
ne tenait entre la lecture et l'écriture :

| # | la lecture qui décide | ce qui arrivait à deux exports simultanés |
|---|---|---|
| 1 | `findRealExportByContentHash` — « ce panier a-t-il déjà été poussé ? » | les deux répondent non : **deux devis créés** chez le client pour le même panier |
| 2 | `fetchPendingExportedQuantities` — « combien est déjà engagé ? » (section 9) | les deux lisent un stock encore libre : **le produit est vendu deux fois** |

La deuxième fenêtre est celle que la section 9 a laissée ouverte : la déduction des
devis en attente est exacte, mais elle lit un état que l'export concurrent n'a pas
encore écrit. Le front désactive bien son bouton pendant l'appel, ce qui couvre le
double-clic dans un onglet, mais ni deux onglets, ni deux postes, ni deux commerciaux.

### Le correctif

[`klipso-export-lock.service.ts`](../back/src/klipso/klipso-export-lock.service.ts)
sérialise les exports d'un même salon. `exportCart` et `exportPlan` deviennent de
simples enveloppes autour du verrou ; tout le corps, **lecture de dédoublonnage
comprise**, passe derrière. C'est le point qui compte : un verrou posé à l'intérieur de
`runExport` laisserait les deux requêtes conclure « aucun devis pour ce panier » avant
de se sérialiser, et le doublon passerait quand même.

Table `expo_klipso_export_lock`, une ligne par salon, présente seulement pendant un
export. L'acquisition tient en une requête :

```sql
INSERT INTO expo_klipso_export_lock (...) VALUES (...)
ON CONFLICT (session_id) DO UPDATE SET ...
 WHERE expo_klipso_export_lock.expires_at < now()
```

1 ligne affectée = verrou pris, 0 = déjà tenu. En cas de collision, le service
réessaie toutes les 250 ms pendant 15 s avant de rendre une `ConflictException` : un
export réel enchaîne deux appels Gaia, donc patienter rend la quasi-totalité des
collisions invisibles au commercial.

### Trois choix à justifier

**La maille est le salon, pas la lignée commercial × exposant.** Un verrou par lignée
suffirait pour le doublon (fenêtre 1) mais ne garantirait rien sur le stock : le
décompte des devis engagés balaie tout le salon. Le coût est nul, un salon poussant
quelques devis par jour.

**Le verrou vit en base, pas en mémoire.** Un mutex de processus serait juste
aujourd'hui — un seul conteneur back — et deviendrait silencieusement faux le jour où
l'on passe à deux, sans que rien ne le signale.

**Pas de transaction Postgres ouverte pendant l'appel Gaia.** L'alternative naturelle,
`pg_advisory_xact_lock`, oblige à tenir une transaction Prisma le temps d'un appel
HTTP sortant. Elle a un mode de panne silencieux : passé le `timeout` de la
transaction interactive, Prisma la rollback — donc relâche le verrou — pendant que
l'appel Gaia, lui, continue. Le verrou paraîtrait tenu sans l'être.

### Vérifié sur un vrai Postgres, pas sur un faux Prisma

Leçon de `supersededByExportId` (section 9) : des tests unitaires contre un faux Prisma
valident la forme de la requête, jamais sa sémantique. Le SQL a donc été éprouvé sur
une base jetable, avec deux connexions réellement concurrentes (blocage confirmé par
`pg_stat_activity.wait_event_type = 'Lock'`) :

| cas | attendu | mesuré |
|---|---|---|
| A prend, B tente sur un verrou vivant | 1 puis 0 | ✅ |
| A et B reprennent **en même temps** un bail périmé | une seule réussite | ✅ A=1, B=0 |
| libération avec le mauvais `owner` | 0 ligne | ✅ |
| libération avec le bon `owner`, puis reprise | 1 puis 1 | ✅ |

Le deuxième cas est le seul vraiment douteux : il repose sur le fait que Postgres
réévalue la condition de péremption **après** le commit du concurrent, sur la nouvelle
version de la ligne. C'est bien ce qu'il fait.

### Limites assumées

- **La péremption (2 min) rattrape un processus mort, pas un appel lent.** Le client
  Gaia n'a aucun timeout HTTP : un appel réellement pendu au-delà de deux minutes
  verrait son verrou repris. On retombe alors sur le comportement d'avant, pas pire.
  Poser un timeout sur `gaia-client` fermerait ce dernier trou.
- **Le verrou ne protège que nos propres écritures.** Si quelqu'un saisit un devis
  directement dans Klipso au même instant, rien ne le voit — c'est la même limite que
  la section 9, et le même correctif exact : la réservation côté Klipso.
- **Rien n'est sérialisé à la mise au panier**, qui reste un brouillon interne et
  n'écrit rien chez le client.
