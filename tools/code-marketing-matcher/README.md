# code-marketing-matcher

Propose des `code_marketing` (nomenclature VAS) pour des produits qui n'en ont jamais eu,
en interrogeant l'API Mistral. Contexte complet et limites connues : voir la docstring en
tête de `match_code_marketing.py`, et `knowledge/marketing-code-predictions.md` pour le
pipeline existant que cet outil ne remplace pas (celui-ci alimente une revue humaine, pas
`prediction_codemarketing.csv` directement).

Les étapes et les règles de décision sont expliquées avec des schémas dans
[`docs/PIPELINE.md`](docs/PIPELINE.md).

**Ce script n'écrit jamais dans Salesforce, le datalake ou la base applicative.** Il
produit un CSV (et en option un `.xlsx`) à relire à la main.

## Installation

```bash
cd tools/code-marketing-matcher
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

Le mode `--datalake` a besoin des variables `DATALAKE_SQL_*`, absentes du poste local :
le faire tourner là où le moteur reco tourne (la VM), en pointant `--env-file` sur le
`back/.env` qui les contient (il porte aussi `MISTRAL_API_KEY`).

## Utilisation

```bash
python match_code_marketing.py \
  --datalake --session-code-prefix AECOONE \
  --env-file /srv/vas-staging/comexposium_vas/back/.env \
  --models mistral-large-latest,mistral-medium-latest \
  --tiebreak-model zai-glm-5-2 \
  --concurrency 8 \
  --output sortie.csv --xlsx
```

Commencer par `--limit 50` pour valider la qualité avant un run complet.

`--session "Wine Paris 2027"` restreint le run à une seule édition exacte, au lieu de tout
l'historique du salon.

Sans `--models`, un seul modèle tourne (`--model`, sinon `MISTRAL_MODEL`, sinon
`mistral-large-latest`) : pas de consensus, et la colonne `Confiance` est alors
l'auto-évaluation du modèle.

## Délimiter le périmètre d'un salon

C'est l'étape qui demande le plus de soin, et la plus facile à rater.

- `--session-code-prefix` (recommandé) filtre sur `session_code_analytique`, ex. `AECOONE`.
  C'est le seul critère fiable : un salon **change de nom** au fil des éditions
  (`CARTES & IT SECURITY` devient `TRUSTECH`, `EMBALLAGE` devient `ALLforPACK`), et aucun
  mot-clé de libellé ne couvre alors tout son historique. Le préfixe s'obtient en retirant
  l'année du code analytique de l'édition cible, comme `analytique_prefix()` du moteur reco.
- `--brand` reproduit `salon_label_like()` : LIKE large sur le libellé. Utile quand un salon
  a plusieurs préfixes (Wine Paris : `AWWP` pour 2019-2022 puis `AWPVP` ensuite), mais
  dangereux sur un mot court. `--brand one` ramène une trentaine de salons sans rapport,
  jusqu'au « Salon de l'Immobilier Rhône-Alpes » via la sous-chaîne de « rhÔNE ».
- `--exclude-editions` retire des faux positifs par regex sur le libellé.

**Toujours vérifier le périmètre avant un run complet** en listant les éditions et leur
taux de codification, plutôt que de supposer qu'un filtre suffit. Attention aussi aux
collisions de préfixe : `AAGRI` attrape `AAGRIPRO`, `AMILP` attrape `AMILPC`.

## Débit et taille des lots

Les limites du compte se lisent dans la console Mistral. Ce qui mord n'est pas toujours
ce qu'on croit :

| Modèle | Tokens/min | Requêtes/s | Ce qui limite |
|---|---|---|---|
| `mistral-large` | 400 000 | 0,25 | les requêtes |
| `mistral-medium` | 500 000 | 16,67 | les tokens |
| `zai-glm-5-2` | 50 000 | 0,08 | les requêtes, sévèrement |

Ce tableau décrit le **compte**, pas ce que le script applique. Le script ne régule que
les requêtes, jamais les tokens, et ne connaît qu'une limite spécifique : `MODEL_RPS`
ne contient que `zai-glm-5-2`. Tout autre modèle, `mistral-medium` compris, retombe sur
`DEFAULT_RPS` (0,25 req/s), soit environ 0,21 req/s une fois appliqué `RPS_SAFETY`.
Medium tourne donc très en dessous de ce que le compte autorise ; pour le libérer, il
faut l'ajouter à `MODEL_RPS`.

Conséquences pratiques :

- **Gros lots plutôt que nombreux appels.** Le prompt système et la nomenclature pèsent
  ~4 900 tokens, réexpédiés à chaque appel. En lots de 15 ça fait 380 tokens par produit,
  en lots de 50 seulement 154. Quand la contrainte porte sur les requêtes, un appel coûte
  pareil qu'il porte 1 ou 50 produits.
- `MODEL_RPS` plafonne le débit par modèle, à 85 % de la limite annoncée
  (`RPS_SAFETY`). Viser pile la limite produit quand même des 429, et une fois bloqué les
  retries entretiennent le blocage. `--rps`, lui, remplace la valeur de **tous** les
  modèles à la fois, arbitre compris : `--rps 1` ferait tirer `zai-glm-5-2` douze fois
  au-dessus de sa limite.
- La taille de lot se règle par modèle (`MODEL_BATCH_SIZE`) : 25 pour `mistral-large`,
  qui tronque parfois son JSON sur des lots de 50, 50 pour les autres. `--batch-size`
  écrase ce réglage pour tous les modèles, d'où son absence dans l'exemple ci-dessus.
- `--concurrency` doit être assez haut pour occuper le quota : un appel de 50 produits met
  une trentaine de secondes à revenir, donc à concurrence 3 (la valeur par défaut) on
  plafonne bien en dessous de la limite autorisée. Exception : `zai-glm-5-2` est bridé à
  une seule requête en vol (`MODEL_CONCURRENCY`), quelle que soit la valeur passée.

Mesuré sur 300 produits, les lots de 50 coûtent environ 2 points de stabilité de plus que
le bruit du modèle (98 % d'accord entre deux runs identiques, 95,7 % entre lots de 15 et
de 50), sans aucune perte structurelle. La confiance auto-déclarée par le modèle est bien
plus instable que le code qu'il propose, raison de plus pour ne pas s'y fier : la colonne
`Confiance` du fichier final vient de l'accord entre modèles, pas de cette auto-évaluation.

## Consensus et arbitrage

`--models` lance plusieurs modèles **en parallèle** sur tous les produits et croise leurs
avis :

- tous ceux qui proposent un code proposent le même, et tous ont répondu : `haute` ;
- tous disent non-VAS : `non-vas` ;
- les uns proposent un code, les autres disent non-VAS : `moyenne` ;
- un seul modèle a répondu (l'autre a échoué) : `moyenne`, jamais `haute`, un avis unique
  n'est pas un consensus ;
- deux codes différents : `basse`, sans code retenu.

`--tiebreak-model` ajoute un troisième avis **uniquement sur les produits en `moyenne` ou
`basse`** (désaccords, accords partiels et avis uniques), et en **un seul passage groupé à
la fin**, une fois la liste complète connue. Arbitrer au fil de l'eau enverrait des lots
d'un seul produit, ce qui est ruineux sur le modèle le plus bridé : 229 produits tranchés
en 5 appels et 1 minute, contre 229 appels et près d'une heure autrement. La majorité de 2
voix tranche (`haute` si tous les votants sont d'accord, `moyenne` sinon, `non-vas` si la
majorité dit non-VAS) ; sans majorité, le produit reste en `basse`.

## Reprise après interruption

Chaque lot terminé est écrit dans un checkpoint (`checkpoints/{output}.checkpoint.{modèle}.jsonl`,
à côté du script et **pas** à côté de `--output`, modifiable via `--checkpoint-dir`). Les runs
multi-salons du 18-sept-2026 écrivaient dans `/tmp/salons/` sur la VM, vidé au redémarrage : les
verdicts payés de 41 000 produits ont disparu au reboot du 22-sept. Le script prévient désormais
si la sortie ou les checkpoints sont sous `/tmp`, et déplace un ancien checkpoint trouvé à
côté de la sortie vers le dossier durable. Le checkpoint est indexé par le nom de fichier de
sortie (sans le dossier) : deux runs avec le même nom de sortie partagent leurs verdicts.

Une coupure ne fait perdre au pire que le lot en cours, et relancer **la même commande**
reprend où ça s'était arrêté. `--fresh` supprime les checkpoints des modèles de
`--models` (ou `--model`) avant de repartir, ce qu'il faut faire après toute modification
du prompt, sans quoi le run mélange des verdicts produits par deux versions différentes.

⚠️ `--fresh` **ne supprime pas** le checkpoint de l'arbitre
(`.{output}.checkpoint.arbitre-{modèle}.jsonl`). Après une modification du prompt, le
supprimer à la main, sinon l'arbitrage réutilise les verdicts de l'ancienne version.

Un produit dont aucun verdict n'a pu être obtenu n'est **pas** écrit au checkpoint : une
relance le rattrapera. C'est délibéré, un échec technique ne doit jamais se confondre avec
un vrai « non-VAS ». En mode consensus, un produit dont **aucun** modèle n'a répondu
ressort en `a_retraiter` (si un seul a répondu, voir « avis unique » plus haut). En mode
un seul modèle, il ressort avec une `Confiance` vide et `VAS ?` à `Non` : c'est la
confiance vide qui le distingue d'un vrai non-VAS, et les logs le signalent en erreur.

## Recaler les résultats sur le référentiel (`apply_referential.py`)

Le pipe déduit un code à partir de la seule nomenclature. Le datalake contient par
ailleurs environ 2 400 libellés que Comexposium a lui-même codés depuis 2024 : c'est de
la vérité terrain, pas une inférence, et elle contredit le pipe sur à peu près un tiers
des libellés qu'elle couvre.

`apply_referential.py` est une passe de **post-traitement sur les fichiers déjà
produits**. Elle ne relance jamais les 2 ou 3 modèles du pipe, donc régénérer tous les
salons ne coûte aucun appel large/medium/GLM.

```bash
.venv/bin/python apply_referential.py "/tmp/resultats/*.csv" \
  --out-dir /tmp/resultats_recales \
  --env-file /srv/vas-staging/comexposium_vas/back/.env --xlsx
```

Deux couches :

1. **Lexicale**, gratuite et déterministe (`rapidfuzz`). Un libellé identique après
   normalisation (casse, accents, ponctuation, année), ou un libellé du référentiel qui
   est un **préfixe** du libellé produit (« Soirée de gala - Individuel » face à « Soirée
   de gala - Individuel - Lundi 18/09/2023 », au moins 3 mots et la moitié du libellé),
   fait autorité et écrase le verdict du pipe, y compris un verdict non-VAS. C'est de la
   donnée, pas un avis de modèle. Seule exception : un libellé qui porte plusieurs codes
   dans le référentiel n'est jamais appliqué.
2. **Sémantique**, bon marché (`mistral-small-latest`). Elle traite les libellés VAS que
   la couche lexicale n'a pas ancrés, plus les rapprochements approchants (score 90 à 99)
   qu'elle doit confirmer avant qu'ils ne changent quoi que ce soit. Elle attrape les
   reformulations qu'aucune distance de chaînes n'atteint (« Additional exhibitor pass »
   vers « Badge exposant supplémentaire »).

Le dictionnaire complet (environ 41 000 tokens) est envoyé à chaque appel, mais il est
identique d'un appel à l'autre : le cache de prompt Mistral en sert plus de 99 %.

### Distinguer ce qui vient du référentiel de ce qui vient des modèles

Un code repris du référentiel n'a pas le même statut qu'un code sur lequel les modèles se
sont mis d'accord : dans un cas Comexposium vend déjà ce produit sous ce code, dans
l'autre c'est une déduction. Les deux ne doivent donc pas se retrouver sous la même
étiquette `haute`. Trois colonnes le disent :

- **`Source du code`** et **`Confiance`**, qui vont ensemble :

  | Cas | `Source du code` | `Confiance` |
  |---|---|---|
  | Cas | `Source du code` | `Confiance` |
  |---|---|---|
  | libellé identique au référentiel (le pipe n'avait rien ou un autre code) | `Référentiel Comexposium` | `certaine` |
  | référentiel et pipe donnent le même code | `Référentiel Comexposium` | `certaine` |
  | le pipe n'avait rien, un rapprochement (proche confirmé ou sémantique) donne un code | `Référentiel, rapproché par IA` | `haute` |
  | un rapprochement (proche confirmé ou sémantique) donne un autre code que le pipe, qui est conservé | `IA, contredite par le référentiel` | `à vérifier` |
  | aucun rapprochement, ou libellé proche non confirmé (`--no-semantic`) | `IA (consensus de modèles)` | celle du pipe |

  ⚠️ Le deuxième cas couvre aussi un accord obtenu via le **petit modèle** (libellé
  proche ou rapprochement sémantique) : la ligne sort alors en `Référentiel Comexposium`
  / `certaine` alors que son rattachement au référentiel est une déduction. `Origine du
  verdict` ne les distingue pas non plus (« pipe confirmé par le référentiel » dans les
  deux cas). Seul `Score de rapprochement` le permet : 100 pour un libellé identique ou
  un préfixe, 90 à 99 ou `sémantique` pour une déduction.
- **`Confiance IA`** : ce que les modèles seuls en pensaient, conservé tel quel.
- **`Libellé de référence`**, **`Code selon référentiel`**, **`Score de
  rapprochement`** : le libellé du référentiel retenu, son code, et comment il a été
  trouvé.

`Origine du verdict` garde le détail exact du chemin suivi, pour qui veut remonter au cas
par cas.

**Un petit modèle ne renverse jamais un consensus à 3 modèles en silence** : quand les
deux proposent un code différent, le code du pipe est conservé et la ligne est signalée,
avec les deux codes visibles côté métier.

Le dictionnaire est mis en cache en local (`coded_dictionary.csv`) ; `--refresh-dict` le
requête à nouveau, `--no-semantic` s'arrête à la couche lexicale.

## Ajouter le poids commercial (`enrich_with_sales.py`)

La classification dit ce qu'un produit EST, jamais ce qu'il PÈSE. Pour arbitrer 500
désaccords, il faut commencer par les produits qui comptent. Cette passe joint deux
informations que la classification n'a jamais regardées : la présence au référentiel
(`dwh.mvp_ai_vas_produit`) et les ventes réelles (`dwh.mvp_ai_vas_ventes`).

```bash
.venv/bin/python enrich_with_sales.py "/tmp/resultats/*.csv" \
  --out-dir /tmp/resultats_volumes --xlsx \
  --env-file /srv/vas-staging/comexposium_vas/back/.env \
  --prefixes siec=ASIEC --prefixes wine_ALL_consensus=AWWP,AWPVP
```

Quatre colonnes : `Nb lignes catalogue`, `Nb ventes`, `Quantité vendue`, `CA total HT`.
Aucun appel LLM, c'est une jointure.

Le rattachement se fait sur le **libellé de session**, pas sur le code analytique : dans
la table des ventes, `code analytique du produit` est un code de famille produit (BOA07)
et non un code de session. Les deux tables orthographient les sessions à l'identique
(« SIEC 2022 »). Le script **ne le vérifie pas** : si une orthographe divergeait, la
jointure rendrait simplement 0 vente, sans alerte. Le log `N agrégats de vente` par
fichier est le seul garde-fou ; un 0 à cet endroit signale ce cas.

Chaque fichier doit recevoir son préfixe via `--prefixes STEM=PREFIXE`, où `STEM` est
le nom du fichier sans extension. Un fichier sans préfixe est ignoré (avec un
avertissement), pas traité. Le préfixe est comparé à l'identique au code analytique
privé de son année : `AAGRI` n'attrape pas `AAGRIPRO`, contrairement au filtre
`--session-code-prefix` du matcher.

**Deux pièges de lecture**, tous deux traités :

- Deux lignes du fichier peuvent être le même produit sous deux orthographes (« Echange -
  Visibilité » et « Echange/Visibilité »). Chacune porte le CA complet du produit, ce qui
  est juste quand on lit une ligne mais double le total. Les totaux sont donc sommés sur
  les libellés distincts, et ne portent que sur les lignes VAS.
- Environ 35 % du CA d'un salon ne se rattache à aucun libellé du catalogue, très
  majoritairement des surfaces nues et des libellés datés. Les montants affichés sont donc
  un plancher, pas un total exact.

## Proposer un code sur tout un catalogue Klipso (`build_catalogue_proposal.py`)

Pour un salon dont le catalogue VAS n'a jamais été rattaché à la nomenclature, le métier
part de son propre export Klipso. Le script produit un classeur Excel d'une feuille de
travail : les lignes Klipso dans leur ordre d'origine, le code proposé, sa fiabilité, les
autres codes candidats, et une colonne « Code retenu » en liste déroulante sur la
nomenclature, préremplie avec la proposition. Une seconde feuille contient la nomenclature.

Les produits VAS sont ceux dont la colonne Klipso « Catégorie » commence par `VAS` (option
`--vas-prefix`) : le script ne rejuge pas le caractère VAS. Règle de proposition :

- le pipe a classé le produit VAS : son code, fiable en `certaine`/`haute`, à vérifier sinon ;
- le pipe l'a classé non-VAS : le code le plus proposé par les modèles, toujours à vérifier ;
- aucun modèle n'a proposé de code : pas de proposition, choix dans la liste.

```bash
python build_catalogue_proposal.py "Listedesproduits Klipso - REC-1281294.xlsx" \
    --lake-input inputs_one_to_one/one_to_one_2027.csv \
    --results results/one_to_one_2027/final/one_to_one_2027.csv \
    --label "One to One 2027" --out proposition_codes_one_to_one_2027.xlsx
```

`--results` est le CSV final du pipe (après `apply_referential.py` et
`enrich_with_sales.py`). Le classeur de sortie n'est jamais écrasé.

## Limites connues

- Un LLM se trompe dans les deux sens : faux positifs sur des mots génériques, faux
  négatifs sur des synonymes sans recouvrement lexical. Ce script réduit le travail de
  relecture, il ne le supprime pas.
- `confiance: haute` signifie que les modèles sont d'accord, pas qu'ils ont raison.
- Les codes hors nomenclature sont rejetés après coup, mais un code valide appliqué au
  mauvais produit ne peut pas être détecté automatiquement.
- La couche référentiel ne regarde pas les produits jugés non-VAS **sans** ressemblance
  lexicale : les passer au modèle coûterait le catalogue entier pour quelques produits.
  C'est un angle mort assumé.
- Le référentiel lui-même n'est pas parfait : 2,7 % de ses libellés portent plusieurs
  codes selon le salon. Ces cas là ne sont jamais arbitrés automatiquement.
