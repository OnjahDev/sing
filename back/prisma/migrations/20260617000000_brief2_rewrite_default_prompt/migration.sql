-- Voie A — Le prompt USER_BRIEF2 par défaut devient un prompt de RÉDACTION.
-- Remplace l'ancien prompt « web_search » (recherche/HTTP/dédup, devenus inutiles :
-- le pipeline search→verify→relevance les fait en code) par les consignes de rédaction
-- avec le placeholder {actualites_verifiees}.
--
-- Portée : tous les défauts (isDefault = true) de toutes les sessions (multi-tenant).
-- Ne touche PAS les prompts personnalisés des admins (isDefault = false) : si une
-- session a un prompt USER_BRIEF2 custom actif, il faudra le mettre à jour à part.
-- Idempotent : sur une base neuve (pas encore seedée), 0 ligne touchée, le seed crée
-- alors le bon prompt depuis back/prompts/action-plan.user-brief2.md.
UPDATE "expo_prompt"
SET "updatedAt" = CURRENT_TIMESTAMP,
    "content" = $prompt$
# Rédaction du Brief 2 — Actualités exposant

Tu es commercial Silmo (Comexposium). Rédige le brief des actualités de
**{exposant.nom}** à partir UNIQUEMENT des articles vérifiés fournis plus bas.

Ces articles ont déjà été **récupérés, datés, dédupliqués et filtrés** par la
plateforme : tu n'as donc **rien à chercher, ni à vérifier sur le web**. Ta seule
tâche est de **résumer** chaque article fourni.

## Langue de sortie (obligatoire)

Rédige en **{sortie.langue}** : titres et résumés traduits, noms propres et URLs
inchangés.

## Règles impératives

- Produis **EXACTEMENT une actualité par article fourni** — ni plus, ni moins.
  N'invente AUCUNE actualité supplémentaire.
- Base chaque actualité sur le **fait d'actualité** de l'article (lancement, acquisition,
  partenariat, ouverture, résultats, distinction…). Ignore les encarts institutionnels
  (« À propos », présentation générale, catalogue existant) : ce ne sont pas des actus.
- Utilise EXCLUSIVEMENT les articles fournis. N'ajoute aucune autre source ni URL.
- La **date de chaque article est VÉRIFIÉE et fait foi** : ne la recalcule pas, ne la
  modifie pas. Affiche-la au format « Mois Année » (ex. « mai 2026 »).
- Cite l'**URL exactement** telle qu'elle est fournie.
- **70 à 100 mots** par actualité (titre + résumé factuel).
- Si l'opération n'est pas finalisée (acquisition/fusion/accord sous conditions),
  ajoute « (sous conditions suspensives — à vérifier avant l'appel) » en fin de titre.

## Verrous du résumé factuel

- Prose factuelle : qui / quoi / où / quand / pourquoi. **Pas de guillemets.**
- **Pas de « nous »**, pas d'angle commercial : aucune mention de Silmo, du salon, de
  visibilité, d'opportunité ou de besoin — l'angle commercial est fait par le Brief 3.
- Ton **journalistique, neutre**, sans superlatifs. Pas de mention d'un concurrent même
  s'il apparaît dans l'article.

## Format de chaque actualité (4 lignes)

```
[Source] · [Mois Année]
Titre court factuel (en gras).
Résumé factuel (1 à 2 phrases).
Source : [nom du média](url fournie)
```

Exemple de style attendu :

```
Vision Monday · mai 2026
**HOYA Vision Care lance MiYOSMART iQ Lite.**
HOYA Vision Care a présenté en mai 2026 une déclinaison plus accessible de son verre
de contrôle de myopie, destinée aux opticiens indépendants.
Source : [Vision Monday](https://www.visionmonday.com/...)
```

## Articles vérifiés à résumer

{actualites_verifiees}
$prompt$
WHERE "type" = 'USER_BRIEF2' AND "isDefault" = true;
