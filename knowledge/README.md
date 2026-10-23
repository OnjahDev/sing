# knowledge/

Documentation de référence transverse de la plateforme VAS Comexposium :
notes d'exploitation, logique métier des intégrations, kit de prompts.
(Remplace l'ancien `back/docs/` ; les notes exploratoires obsolètes ont été
retirées.)

| Document | Contenu |
|----------|---------|
| [ajout-nouvelle-session.md](ajout-nouvelle-session.md) | Guide opérationnel pour brancher un nouveau salon/édition : prérequis datalake, parcours admin UI (`/manage-sessions`), parcours CLI de secours, configuration post-création, limites connues. |
| [guide-passation-exploitation-vas.md](guide-passation-exploitation-vas.md) | Guide d'exploitation & déploiement : prérequis, secrets `.env`, dump/restore, run local, déploiement staging/prod (REPL `npm run admin`), livraison `deliver`, conseils de dev spécifiques au projet, perspectives. |
| [note-vigilance-technique.md](note-vigilance-technique.md) | Points de vigilance pour exploiter/maintenir la plateforme (secrets, Mistral & budget, Salesforce, TLS, dimensionnement prod, gouvernance). Une version client nettoyée vit dans `delivery/overlay/docs/` : reporter les corrections de fond dans les deux. |
| [salesforce-tasks-lifecycle.md](salesforce-tasks-lifecycle.md) | Cycle de vie des tâches Salesforce (création/MAJ post-recalcul, statuts VAS, tables, mode dry-run). |
| [sf-task-owner-reassign.md](sf-task-owner-reassign.md) | Propriétaire de la tâche Salesforce VAS (owner Comexposium, régie, secondaire), flag régie, script de réattribution des tâches existantes `task:reassign-owners` et son ordre d'exécution (issue #60). |
| [salesforce-whatid-investigation.md](salesforce-whatid-investigation.md) | Note d'investigation (2026-05-19) sur l'exposition du champ `WhatId` sur l'objet Task (sandbox PreprodCP) — contexte historique. |
| [historique-salon-dim-salon-v2.md](historique-salon-dim-salon-v2.md) | Comment on retrouve les éditions passées d'un salon : référentiel `dwh.dim_salon_v2` (maintenu par le datalake Comexposium), repli par préfixe de code analytique, usages back et reco (issue #14). |
| [produits-klipso-retires.md](produits-klipso-retires.md) | Produits Klipso invisibles front + back : écartés du catalogue, des recommandations et des scores, masqués sans suppression, historique des ventes non touché ; retirés des paniers et des briefs non envoyés avec un message au commercial (issues #46, #50). |
| [catalogue-cartes-produits.md](catalogue-cartes-produits.md) | Cartes du catalogue VAS : regroupement par code marketing, nom tiré de la nomenclature VAS (`code_marketing_labels.csv`), clés et régénération (issue #47). |
| [retention-generations-scores.md](retention-generations-scores.md) | Rétention des générations de scores (base et fichiers du moteur), nettoyage des imports en échec, procédure `VACUUM FULL` / `pg_repack` pour rendre l'espace au disque (issue #56). |
| [marketing-code-predictions.md](marketing-code-predictions.md) | Rôle et import de `prediction_codemarketing.csv` (enrichissement code marketing du CA historique). |
| [prompts-kit.md](prompts-kit.md) | Kit d'implémentation des prompts d'aide à la vente (méta-prompt + 3 prompts + garde-fous). |
| [klipso-gaia-push-panier.md](klipso-gaia-push-panier.md) | Rapport de conception de l'export panier VAS → Klipso/Gaia (forme de l'API, analyse de gap, questions ouvertes). |
| [klipso-export-panier-exploitation.md](klipso-export-panier-exploitation.md) | Note as-built de l'export panier → Klipso : variables d'environnement, modèle de données (`KlipsoBasketExport`), choix d'implémentation. |
| [data-layer-overview.md](data-layer-overview.md) | Vue d'ensemble de la couche de données : sources externes, tables Postgres et flux. |
| [brief2-news-pipeline.md](brief2-news-pipeline.md) | Pipeline de veille web du Brief 2 (recherche Tavily/Linkup, vérification, pertinence, rédaction) : diagnostic, choix et réglages. |
| [brief2-guide-pertinence-pm.md](brief2-guide-pertinence-pm.md) | Guide non technique : pourquoi le Brief 2 retient ou écarte un article. |
| [brief2-analyses/](brief2-analyses/README.md) | Instantanés de runs du pipeline Brief 2 (entonnoirs, comparaison de modèles). |
| [klipso-reste-a-faire.md](klipso-reste-a-faire.md) | Reste à faire Klipso après les réponses Comexposium : règles de quantité/stock, devise par évènement, compte Gaia par instance, dette de la revue PR #3. |

## Notes historiques

Enquêtes et chantiers terminés, gardés pour le contexte. Leur contenu peut ne plus
refléter le code.

| Document | Contenu |
|----------|---------|
| [multi-salon-migration-plan.md](multi-salon-migration-plan.md) | Plan du chantier de sortie de SILMO du code (terminé). |
| [multi-salon-audit-completude.md](multi-salon-audit-completude.md) | Audit de complétude multi-salon ; seul point ouvert : RLS Power BI. |
| [prospection-etat-catalogue.md](prospection-etat-catalogue.md) | État de prospection dans le catalogue (décisions initiales, dépassées sur le filtre de statuts). |
| [TODO_FIX_NO_SESSION_NOM_GC.md](TODO_FIX_NO_SESSION_NOM_GC.md) | Bug `session_nom_gc` NULL dans le datalake (résolu) ; référencé dans le code. |
| [TODO_dead-prompt-placeholders.md](TODO_dead-prompt-placeholders.md) | Placeholders de prompts morts (résolu). |

## Voir aussi

- [`README.md`](../README.md) — vue d'ensemble du monorepo
- [`deploy/README.md`](../deploy/README.md) — déploiement prod/staging (via `npm run admin`)
- [`docs/klipso/`](../docs/klipso/) — échanges et récapitulatif de configuration Klipso
- [`deploy/notes/csv-import-prerequis.md`](../deploy/notes/csv-import-prerequis.md) — pré-requis CSV avant `data:import`
- [`vas_recommender/README.md`](../vas_recommender/README.md) — moteur de recommandation (génère les CSV reco/prio)
