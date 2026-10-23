# Pipe code marketing : étapes et règles

Ce document décrit, schémas à l'appui, comment l'outil `code-marketing-matcher` propose un
`code_marketing` pour des produits qui n'en ont jamais eu. Les commandes, options et
réglages de débit sont dans le [README](../README.md) ; ici, on explique le chemin suivi par
un produit et les règles qui décident de son verdict.

Rien dans ce pipe n'écrit en base, dans Salesforce ou dans le datalake : chaque étape
produit un fichier CSV (et en option un `.xlsx`) destiné à une relecture humaine.

## 1. Vue d'ensemble

Trois scripts s'enchaînent. Seul le premier appelle les gros modèles ; les deux suivants
sont des passes de post-traitement qu'on peut rejouer sans coût (ou presque).

```mermaid
flowchart LR
    LAKE[("dwh.mvp_ai_vas_produit")]
    CSVIN["CSV articles.csv<br/>(option --input)"]
    NOMEN["nomenclature_vas.csv<br/>131 codes"]
    VENTES[("dwh.mvp_ai_vas_ventes")]

    subgraph S1["1. match_code_marketing.py"]
        M["Consensus de 2 modèles<br/>+ arbitre sur les cas douteux"]
    end
    subgraph S2["2. apply_referential.py"]
        R["Recalage sur les libellés<br/>déjà codés par Comexposium"]
    end
    subgraph S3["3. enrich_with_sales.py"]
        V["Ajout du poids commercial<br/>catalogue + ventes réelles"]
    end

    LAKE --> M
    CSVIN --> M
    NOMEN --> M
    M -- "un CSV par salon" --> R
    LAKE -- "dictionnaire codé<br/>~2 400 libellés" --> R
    R -- "CSV recalés" --> V
    LAKE --> V
    VENTES --> V
    V --> HUMAIN(["Relecture humaine"])
```

| Étape | Appels LLM | Ce qu'elle ajoute |
|---|---|---|
| 1. Matcher | gros modèles (large, medium, GLM) | un code proposé et une confiance issue de l'accord entre modèles |
| 2. Référentiel | `mistral-small` (désactivable par `--no-semantic`) | la vérité terrain Comexposium quand elle existe, et la provenance du code |
| 3. Ventes | aucun | nombre de lignes catalogue, ventes, quantité, CA HT |

## 2. Étape 1 : le matcher

### 2.1 Quels produits sont traités

Le périmètre est l'étape la plus facile à rater (voir le README). Un produit n'est envoyé
aux modèles que s'il n'a **jamais** reçu de code, sur **aucune** édition du périmètre.

```mermaid
flowchart TD
    A["Chargement des produits<br/>--datalake ou --input"] --> B{"Filtre de périmètre"}
    B -- "--session-code-prefix<br/>(recommandé)" --> C["session_code_analytique<br/>commence par le préfixe"]
    B -- "--brand" --> D["libellé de session<br/>contient le mot"]
    C --> E["--session : une seule édition exacte<br/>(facultatif)"]
    D --> E
    E --> F["--exclude-editions : retire<br/>les libellés qui matchent la regex"]
    F --> G["Nom du produit =<br/>article_nom_kli, sinon article_nom"]
    G --> H{"Ce libellé a-t-il un code_marketing<br/>sur au moins une édition ?"}
    H -- oui --> X(["Ignoré : déjà codé"])
    H -- non --> I["Dédupliqué par libellé<br/>+ dernière édition, nb d'éditions,<br/>salons d'origine, catégorie, famille"]
    I --> J["--limit N : les N premiers<br/>(test avant run complet)"]
```

Règles à retenir :

- **Le préfixe de session est le seul critère fiable** : un salon change de nom au fil
  des éditions. Attention aux collisions (`AAGRI` attrape aussi `AAGRIPRO`).
- **Repli ligne à ligne** sur `article_nom` quand `article_nom_kli` est vide (34 % des
  lignes du lake), sinon la moitié des produits d'un vieux salon disparaît en silence.
- La catégorie comptable et la famille analytique, si présentes, sont envoyées au modèle
  comme indices.
- **Exclusion par famille analytique** (`--exclude-families`, défaut : surfaces, billetterie
  visiteur, charges obligatoires, indemnités, vente de catalogue au détail, subventions,
  honoraires, frais bancaires). « Aménagements refacturés » n'est volontairement pas exclue :
  elle mélange aménagement de stand et vrai VAS (machine à café, cartes de parking, « Drop sur
  devis ») validé par le métier. `--exclude-families ""` désactive le filtre.
- **Exclusion par famille Klipso** (colonne `famille`, `--exclude-klipso-families`, défaut :
  eau/électricité/air, image/son/téléphonie, supports et élingues, décoration florale, matériel
  de dégustation). Ce sont les familles sans aucun VAS. Les autres restent (Badges,
  Invitations, Parkings, Inscriptions, Aménagements, Mobilier) : la nomenclature VAS y code des
  produits. « Communication et Promotion » et la famille vide ne sont jamais exclues.
- Les deux filtres s'appliquent après le test « déjà codé », ligne par ligne : un libellé
  présent dans une autre famille garde ses autres lignes.
- **Exclusion des J2C sans produit identifiable** (désactivable par `--keep-unidentified-j2c`) :
  un libellé J2C qui n'indique que la zone ou la TVA (« Prestations J2C France », « J2C -
  Ventes UE (exo TVA) ») ne peut recevoir aucun code. « J2C - Pub dans Catalogues » ou « J2C -
  Produits Internet » restent.

### 2.2 Un modèle, un lot

Chaque modèle traite les produits par lots, avec son propre débit, sa taille de lot et sa
concurrence. Les modèles de `--models` tournent en parallèle entre eux.

```mermaid
flowchart TD
    A["Produits à traiter"] --> CK{"Déjà dans le checkpoint<br/>de ce modèle ?"}
    CK -- oui --> REUSE["Verdict repris<br/>sans appel API"]
    CK -- non --> L["Découpage en lots<br/>large : 25, autres : 50"]
    L --> RL["Régulateur de débit<br/>85 % de la limite req/s"]
    RL --> API["Appel Mistral<br/>nomenclature + règles + lot"]
    API --> T{"Réponse"}
    T -- "429 / 5xx / réseau" --> RETRY["Nouvelle tentative<br/>backoff, Retry-After,<br/>budget 15 min"] --> RL
    T -- "tronquée ou JSON<br/>illisible 2 fois" --> SPLIT["Lot coupé en deux<br/>et rejoué"] --> RL
    T -- "JSON valide" --> ID["Rattachement par id<br/>pas par position"]
    ID --> V{"Code proposé"}
    V -- "hors nomenclature" --> NULL["Code rejeté<br/>= pas de code"]
    V -- "valide ou null" --> OK["Verdict du modèle"]
    NULL --> OK
    OK --> W["Écrit au checkpoint<br/>dès le retour du lot"]
    ID -- "produit sans réponse" --> MISS["Aucun verdict<br/>NON écrit au checkpoint"]
```

Règles imposées au modèle dans le prompt :

1. Construction et aménagement de stand (surface, mobilier, eau, assurance, forfaits
   d'inscription) ne sont **jamais** VAS, même si un mot ressemble à la nomenclature.
2. Un mot commun ne suffit pas : on juge le sens métier.
3. Un vrai match de sens sans mot commun est valide, avec une confiance basse ou moyenne.
4. Jamais de code hors de la liste fournie (et le script rejette ceux qui passeraient).
5. Seule une remise ou rétrocession explicitement VAS prend `REMISE` / `RETROCE`.

Garanties de robustesse :

- **Un échec technique n'est jamais un « non-VAS »** : un produit sans verdict n'est pas
  écrit au checkpoint, il sera retraité à la relance.
- **Un lot en anomalie n'emporte jamais le salon** : ses produits ressortent sans verdict.
- Le rattachement par `id` évite qu'un produit oublié par le modèle décale tous les
  suivants sur le code du voisin.

### 2.3 Consensus entre modèles

Une fois tous les modèles passés, chaque produit reçoit une confiance issue de **l'accord
entre modèles**, jamais de la confiance auto-déclarée par un modèle. Un modèle qui n'a pas
répondu s'abstient : il ne vote pas « non-VAS ».

```mermaid
flowchart TD
    A["Verdicts des modèles<br/>pour un produit"] --> Z{"Combien de modèles<br/>ont répondu ?"}
    Z -- aucun --> RT(["a_retraiter<br/>échec technique"])
    Z -- "au moins un" --> P{"Combien proposent<br/>un code ?"}
    P -- aucun --> NV(["non-vas<br/>consensus"])
    P -- "au moins un" --> D{"Tous les codes<br/>proposés sont identiques ?"}
    D -- non --> BA(["basse<br/>désaccord, pas de code"])
    D -- oui --> C{"Tous les modèles ont répondu<br/>et tous proposent ce code ?"}
    C -- oui --> HA(["haute<br/>consensus complet"])
    C -- "non : une partie dit non-VAS" --> MO1(["moyenne<br/>consensus partiel"])
    C -- "non : un modèle absent" --> MO2(["moyenne<br/>avis unique, non confirmé"])
```

### 2.4 Arbitrage (option `--tiebreak-model`)

L'arbitre ne voit **que** les produits en `moyenne` ou `basse`, en un seul passage groupé
à la fin, pour envoyer des lots pleins au modèle le plus bridé.

```mermaid
flowchart TD
    A["Produit après consensus"] --> Q{"Confiance ?"}
    Q -- "haute, non-vas,<br/>a_retraiter" --> KEEP(["Inchangé"])
    Q -- "moyenne ou basse" --> ARB["Avis de l'arbitre<br/>(lot groupé, checkpoint dédié)"]
    ARB --> VOTE["Vote : chaque modèle qui a répondu<br/>= 1 voix (un code ou non-VAS)"]
    VOTE --> N{"Une réponse obtient<br/>au moins 2 voix ?"}
    N -- non --> B(["basse<br/>arbitrage non concluant"])
    N -- "oui, non-VAS" --> NV(["non-vas<br/>majorité non-VAS"])
    N -- "oui, un code" --> U{"Unanimité des votants ?"}
    U -- oui --> H(["haute"])
    U -- non --> M(["moyenne"])
```

### 2.5 Fichier produit

Colonnes lisibles en tête (`Produit`, `VAS ?`, `Confiance`, `Code marketing`,
`Nomenclature (intitulé complet)`, `Détail du verdict`), puis la provenance (`Salon
d'origine`, `Dernière édition`, `Nb d'éditions`), le détail de la nomenclature, et enfin
le détail par modèle (code, confiance, justification de chacun).

## 3. Étape 2 : recalage sur le référentiel

Le matcher déduit un code de la seule nomenclature. Le datalake contient environ 2 400
libellés que Comexposium a lui-même codés : c'est de la donnée, et elle contredit le pipe
sur environ un tiers des libellés qu'elle couvre. `apply_referential.py` relit les
fichiers de l'étape 1 sans relancer les gros modèles.

### 3.1 Trouver le libellé de référence

```mermaid
flowchart TD
    A["Libellé produit"] --> N["Normalisation<br/>casse, accents, ponctuation, année"]
    N --> PF{"Un libellé du référentiel<br/>en est le début ?<br/>(3 mots min., moitié du libellé)"}
    PF -- oui --> EX["Correspondance EXACTE<br/>score 100"]
    PF -- non --> FZ{"Ressemblance<br/>token_sort_ratio"}
    FZ -- "100" --> EX
    FZ -- "90 à 99" --> NE["Correspondance PROCHE"]
    FZ -- "moins de 90" --> NO["Aucune"]
    EX --> AMB{"Ce libellé porte<br/>un seul code ?"}
    NE --> AMB2{"Ce libellé porte<br/>un seul code ?"}
    AMB -- non --> NO
    AMB2 -- non --> NO
    AMB -- oui --> DATA(["Exact : fait autorité,<br/>aucun appel LLM"])
    AMB2 -- oui --> SEM
    NO --> VAS{"Le pipe a jugé<br/>le produit VAS ?"}
    VAS -- non --> BLIND(["Rien : angle mort assumé"])
    VAS -- oui --> SEM["Couche sémantique<br/>mistral-small, lots de 25,<br/>dictionnaire complet en prompt"]
    SEM --> R{"Réponse du petit modèle"}
    R -- "proche : même code<br/>que le lexical" --> CONF(["Proche confirmé"])
    R -- "proche : autre code" --> SEMR(["Rapprochement sémantique<br/>(remplace le proche)"])
    R -- "proche : rien" --> NONE(["Proche rejeté,<br/>aucun rapprochement"])
    R -- "à ancrer : un code" --> SEMR
    R -- "à ancrer : rien" --> NONE2(["Aucun rapprochement"])
```

Avec `--no-semantic`, aucune couche sémantique : un libellé proche reste purement
informatif (« rapprochement non confirmé ») et ne change jamais le code.

### 3.2 Décider du code final

Un **petit modèle ne renverse jamais en silence le code du pipe** : il confirme, comble un
vide, ou signale un désaccord. Seul un libellé exact écrase le pipe, parce que c'est de la
donnée.

```mermaid
flowchart TD
    A["Code du pipe<br/>+ code du référentiel"] --> R{"Un code de<br/>référentiel ?"}
    R -- non --> P1(["Code du pipe<br/>IA (consensus de modèles)<br/>confiance du pipe"])
    R -- "oui, exact" --> E{"Même code<br/>que le pipe ?"}
    E -- oui --> C1(["Référentiel Comexposium<br/>certaine"])
    E -- non --> C2(["Code du référentiel<br/>Référentiel Comexposium<br/>certaine"])
    R -- "oui, proche confirmé<br/>ou sémantique" --> S{"Code du pipe ?"}
    S -- "identique" --> C3(["Référentiel Comexposium<br/>certaine ⚠️"])
    S -- "aucun" --> C4(["Code du référentiel<br/>Référentiel, rapproché par IA<br/>haute"])
    S -- "différent" --> C5(["Code du pipe conservé<br/>IA, contredite par le référentiel<br/>à vérifier"])
```

⚠️ **Cas C3, écart connu** : un accord obtenu via le petit modèle sort en `Référentiel
Comexposium` / `certaine`, comme un libellé identique, alors que le rattachement est une
déduction. Seule la colonne `Score de rapprochement` permet de les distinguer : `100`
pour un libellé identique ou un préfixe, `90` à `99` ou `sémantique` sinon.

Colonnes ajoutées : `Source du code`, `Confiance` (consolidée), `Origine du verdict`
(chemin exact suivi), `Confiance IA` (ce que les modèles seuls pensaient), `Libellé de
référence`, `Code selon référentiel`, `Score de rapprochement`. Un `_recapitulatif.csv`
compte chaque cas par salon.

## 4. Étape 3 : poids commercial

La classification dit ce qu'un produit **est**, jamais ce qu'il **pèse**. Cette passe
aide à prioriser la relecture : commencer par les produits qui ont du CA.

```mermaid
flowchart TD
    F["Fichier recalé<br/>ex. siec.csv"] --> MAP{"Préfixe fourni ?<br/>--prefixes siec=ASIEC"}
    MAP -- non --> SKIP(["Fichier ignoré<br/>avec avertissement"])
    MAP -- oui --> CAT["Catalogue : lignes de mvp_ai_vas_produit<br/>dont le code analytique sans l'année<br/>est égal au préfixe"]
    CAT --> SES["Libellés de session<br/>de ces éditions"]
    SES --> SAL["Ventes agrégées de mvp_ai_vas_ventes<br/>sur ces libellés de session"]
    CAT --> J["Jointure sur le libellé produit<br/>normalisé"]
    SAL --> J
    J --> OUT(["Nb lignes catalogue, Nb ventes,<br/>Quantité vendue, CA total HT"])
```

Règles et pièges :

- **Rattachement par libellé de session**, pas par code analytique : dans la table des
  ventes, le code analytique est un code de famille produit.
- **Aucune vérification** que les deux tables écrivent les sessions à l'identique : une
  divergence donnerait 0 vente sans alerte. Surveiller le log `N agrégats de vente`.
- **Préfixe comparé à l'identique** : `AAGRI` n'attrape pas `AAGRIPRO` (contrairement au
  filtre du matcher). Un salon qui a changé de code prend plusieurs préfixes
  (`AWWP,AWPVP`).
- **Totaux sur les libellés distincts** et sur les seules lignes VAS : deux orthographes
  d'un même produit portent chacune le CA complet.
- **Montants planchers** : environ 35 % du CA d'un salon ne se rattache à aucun libellé
  du catalogue.

## 5. Écarts connus entre intention et code

| Écart | Effet | Contournement |
|---|---|---|
| `--fresh` ne supprime pas le checkpoint de l'arbitre | après un changement de prompt, l'arbitrage réutilise d'anciens verdicts | supprimer `.{output}.checkpoint.arbitre-*.jsonl` à la main |
| `mistral-medium` absent de `MODEL_RPS` | medium bridé à ~0,21 req/s au lieu de sa limite de 16,67 | l'ajouter à `MODEL_RPS` |
| Accord via le petit modèle classé `certaine` | une déduction affichée comme une donnée | lire `Score de rapprochement` |
| Orthographe des sessions non vérifiée | 0 vente sans alerte | lire le log `N agrégats de vente` |
