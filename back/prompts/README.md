# back/prompts/

Templates des prompts LLM par défaut. Ils servent à créer les prompts d'une
session au seed (`seedPromptsForSession`) quand `data/input/prompts/` ne les
fournit pas. Les prompts réellement utilisés vivent en base, par session, et se
modifient depuis `/admin` (onglet Prompts).

| Fichier | Sujet |
|---|---|
| [system.md](system.md) | Prompt système commun : rôle, salon, ton, garde-fous. |
| [action-plan.user-brief1.md](action-plan.user-brief1.md) | Brief 1 : préparation d'appel (profil, historique, recommandations). |
| [action-plan.user-brief2.md](action-plan.user-brief2.md) | Brief 2 : actualités de l'exposant issues de la veille web. |
| [action-plan.user-pitch.md](action-plan.user-pitch.md) | Pitch par catégorie de produit VAS. |
| [action-plan.user-mail.md](action-plan.user-mail.md) | Mail de suivi au client. |
| [product-group-system.md](product-group-system.md) | Description catalogue d'un groupe de produits (provisioning des groupes). |
| `brief2-news-defaults.json` | Réglages par défaut de la recherche d'actualités du Brief 2. |

Les cinq premiers fichiers sont aussi copiés dans `data/input/prompts/`, lu en
premier au seed. Toute modification doit être faite dans les deux dossiers.
Pousser un nouveau contenu vers les prompts par défaut déjà en base :
`npm run data:refresh-prompts -w back`.
