# Cartes du catalogue VAS : regroupement et nom

Comment les produits d'un salon sont regroupés en cartes dans l'onglet Catalogue, et d'où vient le nom de chaque carte.

> À jour au 2026-10-15 (29309d2).

## Regroupement : une carte par code marketing

- Une carte regroupe tous les produits du salon qui ont le même `code_marketing` dans le datalake (`dwh.mvp_ai_vas_produit`). Pas d'IA, pas de rapprochement par nom ni par préfixe de code produit.
- Les produits d'une carte sont ses « formats » (tailles, emplacements, options).
- Si une carte mélange des produits sans rapport, c'est le code marketing saisi dans Klipso qui est trop large ou mal posé : la correction se fait dans Klipso (décision métier, issue #47).
- Code : `buildProductGroupSeedFromDatalake` dans `back/src/data-import/build-product-group-seed-from-datalake.ts`, appelé par `provisionGroupsForSession` (`back/src/session/provisioning/group-provisioning.service.ts`).

## Nom de la carte : le produit générique, jamais un format

Ordre de priorité, par code marketing :

1. **Libellé curé** de la session : clé `nomGroupeMap` de `data/input/sessions/<slug>/groups-config.json` (seul SILMO Paris 2026 en a un ; ses libellés sont génériques, par exemple « Kakémono au dessus du stand » pour les trois tailles).
2. **Libellé de la nomenclature VAS** : `data/input/code_marketing_labels.csv`.
3. **Le code marketing lui-même** quand il est absent de la nomenclature. Jamais le nom d'un format.

Le même ordre s'applique dans le moteur reco (colonne `nom_groupe` de `recommendations.csv`, `vas_recommender/vas_recommender/recommendation.py`) et dans le back (`resolveGroupName`, `back/src/lib/code-marketing-labels.ts`).

### Le fichier de libellés

- Source : `tools/code-marketing-matcher/nomenclature_vas.csv` (fichier VAS CXPM de mai 2024, complété par l'onglet « CODES MKT » du tableau Wine Paris 2027 ; 143 codes).
- Fichier dérivé, versionné : `data/input/code_marketing_labels.csv` (`code_marketing,label,label_from`). Le back et le moteur le lisent tel quel ; la règle de dérivation n'existe qu'à un endroit, `vas_recommender/vas_recommender/group_labels.py`.
- Régénérer après toute modification de la nomenclature (un test vérifie que le fichier versionné est à jour) :

```bash
cd vas_recommender
python -m vas_recommender.group_labels \
  --nomenclature ../tools/code-marketing-matcher/nomenclature_vas.csv \
  --out ../data/input/code_marketing_labels.csv
```

### Règle de dérivation

1. On part du « TYPE DE PRODUIT » (la « SOUS-SOUS FAMILLE » s'il est vide).
2. Tant que ce libellé est partagé par plusieurs codes, on ajoute le niveau suivant (« PRODUIT », puis « DECLINAISON PRODUIT »), séparé par « – ».
3. Un libellé encore partagé reçoit sa sous-sous-famille entre parenthèses.
4. Pour les familles « Catalogue digital », « Lecteur de Badge » et « Market Place », le type seul ne dit rien (« Licence », « Home Page ») : la sous-sous-famille passe devant.
5. Les cellules vides héritées de cellules fusionnées sont reprises de la ligne précédente du même code famille (5 premiers caractères).

| Code | Libellé |
|---|---|
| `VOPEM01` | Exposition matériel |
| `VSPESAT` | Sponsoring autres espaces ou évènements |
| `VOBGV04` | Guide de visite – Publicité – 2ème de couverture du guide du visiteur : pub/encart (tous format) |
| `BLBLC01` | Lecteur de Badge – Licence |

### Codes absents de la nomenclature

- `VCPPP05`, `VCPPP06`, `VCPPP07`, `VCPPP09` prennent le libellé de `VCPPP01` ; `VCPPX05` celui de `VCPPX01` (déclinaisons du programme officiel papier ; `LABEL_ALIASES` dans `group_labels.py`). Ce sont des cartes distinctes qui portent le même nom.
- Tout autre code inconnu : la carte affiche le code marketing, en attendant que la nomenclature soit complétée.

## Clé de la carte

- Clé `ProductGroup.key` : slug du libellé curé quand il existe (clés SILMO et caches de description inchangés), sinon slug du code marketing (`vopem01`). Deux codes au même libellé restent donc deux cartes.
- La description LLM d'une carte est mise en cache par clé dans `data/input/sessions/<slug>/groups/`.

## Mise à jour des cartes en base

Les noms sont recalculés à chaque provisioning des groupes, qui tourne après chaque recalcul du moteur reco réussi (`reprovisionGroupsAfterImport`, `back/src/reco/reco-job.service.ts`). Pour forcer sur un environnement de dev :

```bash
cd back
npm run data:provision-session -- --session <slug> --steps=groups
```

Les cartes dont la clé change sont recréées (descriptions LLM régénérées une fois) ; les anciennes sont désactivées par `deactivateAbsentGroups`.
