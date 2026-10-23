# Historique d'un salon : référentiel `dwh.dim_salon_v2`

> Comment la plateforme retrouve les éditions passées du salon d'une session
> (historique de participation, profil financier, référentiel produit, moteur
> reco). Issue GitHub #14 (Volvo / Intermat affichait « Interroute et ville 2016 »).

## La règle

La source unique pour savoir **de quel salon est une session** est la table
`dwh.dim_salon_v2` du datalake Comexposium. Le back et le moteur reco
appliquent exactement la même requête :

1. **Code exact** : on part du `codeAnalytique` de la session (ex. `AINTM27`),
   on lit son `salon_nom` (ex. `INTERMAT`), puis on prend tous les libellés de
   session de ce salon (`session_nom`, `session_nom_gc`, `session_nom_sf`).
2. **Repli par préfixe** : si la ligne du code n'a pas encore de `salon_nom`
   (cf. cycle de vie plus bas), on prend le salon de la session la plus récente
   qui a le même préfixe suivi d'exactement deux chiffres :
   `ASIAL28` → `ASIAL26` → `SIAL`. Les deux chiffres excluent les salons frères
   (`ASIALINDIA19`, `ASIALME16`).
3. **Session courante toujours incluse** : le libellé de la session courante
   est ajouté à la liste. Un salon inconnu du référentiel (ni code ni préfixe,
   ex. `BCSEOTO26`) ne voit donc que sa propre édition, jamais celle d'un autre
   salon.

Les libellés sont ensuite comparés aux colonnes texte du lake
(`[SESSION]` des ventes, `Session` de la prospection, `session_nom_gc` /
`session_nom` du référentiel produit) sans tenir compte de la casse ni des
accents (`COLLATE Latin1_General_CI_AI`), car les libellés dérivent
(`RETROMOBILE 2022` → `Rétromobile 2023`).

## Pourquoi pas un `LIKE '%marque%'`

L'ancien filtre (premier mot du nom du salon) se trompait dans les deux sens :

| Salon | Sessions avec `LIKE` | Sessions avec `dim_salon_v2` | Problème du `LIKE` |
|---|---|---|---|
| Intermat | 12 | 9 | attrapait INTERMAT ASEAN, Interroute et ville… |
| One to One | 45 | 16 | `%one%` matchait « Rhône » et d'autres salons |
| CSF (Créations & savoir-faire) | 1 | 22 | ratait les libellés « CSF 20xx » |
| Wine Paris | 10 | 8 | attrapait des salons frères |

Mesuré le 30-sept-2026 : les 1031 libellés `[SESSION]` de
`dwh.mvp_ai_vas_ventes` se rattachent tous à un salon de `dim_salon_v2`,
sans ambiguïté.

## Qui maintient la table

Ce n'est pas nous : `dim_salon_v2` appartient au datalake Comexposium et est
**alimentée en continu** par leur flux data (colonne `date_mod` : des lignes
modifiées presque chaque semaine). Elle croise plusieurs systèmes : un
identifiant par source (`session_id_gc` gestion commerciale, `session_id_sf`
Salesforce, `session_id_plc`, `session_id_hz`) plus le référentiel analytique.
Interlocuteur datalake : Moussa Cisse.

### Cycle de vie d'une session dans la table

1. La session naît avec son **code analytique et un libellé** seulement
   (ex. `ASIAL28` « SIAL Paris 2028 », créée le 30-sept-2026).
   `salon_nom` est NULL.
2. Quand elle est créée dans **GC ou Salesforce**, `salon_nom` est renseigné
   (ex. `APHOTO26` : id SF présent, pas encore d'id GC, `salon_nom` déjà rempli).

Entre les deux, c'est le repli par préfixe qui fait le lien. Le trou se comble
tout seul, sans rien demander à personne.

## Où c'est utilisé

| Côté | Fichier | Usage |
|---|---|---|
| back | `back/src/graphql-api/salon-session-labels.service.ts` | requête `SALON_SESSION_LABELS_SQL`, cache 1 h par code, prédicat `SALON_SESSIONS_FILTER_SQL` |
| back | `back/src/graphql-api/exhibitor-azure.service.ts` | historique de participation (graphique), profil financier (nb d'éditions, CA cumulé), lignes de commande, CA hors VAS |
| back | `back/src/graphql-api/marketing-code-prediction.sql.ts` | CTE `cat` : référentiel produit du salon pour la classification VAS |
| reco | `vas_recommender/vas_recommender/datalake.py` | `QUERY_SALON_SESSION_LABELS`, ventes, prospection, articles |

Le paramètre SQL est un tableau JSON de libellés (`@salonSessionsJson` côté
back, `?` côté reco) lu via `OPENJSON` : aucune concaténation.

## Ce qui reste hors de cette règle

- **Calypso** (`dwh.fact_ca_commande_kli`) : filtré sur le préfixe analytique
  (`ASILMO%`), pas sur les libellés.
- **Repli articles par préfixe analytique** (`QUERY_ARTICLES_BY_ANALYTIQUE`) :
  ne joue que si la requête par libellés ne renvoie rien (code analytique mal
  saisi, ex. `ATRUST26` au lieu de `ATRUSTECH26`).
- **`historyExcludePatterns`** (`groups-config.json`) : exclusions d'éditions
  sœurs (ISTANBUL, SINGAPORE…) devenues redondantes avec le référentiel, mais
  conservées sans risque.
- La vue `dwh.v_dim_salon_v2` est cassée (colonne `ProjectStatus` invalide) :
  utiliser la table.
- Bizarrerie connue du référentiel : « World of Pizza, Abu Dhabi » est
  rattaché au salon `SIAL`. Sans effet tant qu'il n'a pas de ventes
  sous ce libellé.
