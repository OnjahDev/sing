# Placeholders de prompts vivants mais jamais résolus — RÉSOLU

> **Statut (2026-07-24) : RÉSOLU.**
> - Lot du 2026-07-03 (commits `b14534f` + `76a8620`) : `{catalogue_vas_2026}`/`{catalogue_vas_comexposium}` → `{catalogue.descriptif}` (résolu depuis la table `Product`) ; source « accroche Marianne » retirée ; `{exposant.url_site}`, `{sales.fonction}`, `{sales.disponibilites}` nettoyés des templates ; `{catalogue_stock}` → `{catalogue.stock_disponible}`.
> - Fix du 2026-07-24 (commit `3784833`) : les 2 derniers tokens morts du Brief 1, `{objectifs_declares}` → `{exposant.objectifs_declares}` et `{valeur}` → `{exposant.domaine}`.
> - Contenu réaligné en base **prod + staging** (salons actifs) ; templates `data/input/prompts` + `back/prompts` à jour (défaut des futurs salons). silmo-2026 staging laissé intact (source de curation). Voir [[prompt-content-frozen-at-seed-prod-drift]].
>
> Diagnostic historique conservé ci-dessous.

## Contexte

La Plateforme VAS génère ses briefs (Brief 1, Brief 2, Brief 3/pitch, mail de relance) à partir de templates de prompts stockés en base (table `expo_prompt`, un prompt par défaut + des versions personnalisées éditables par salon depuis `/admin` → onglet Prompts). Ces templates contiennent des placeholders `{cle.imbriquee}` substitués au moment de la génération par `PromptTemplateService.applyTemplate()` (`back/src/commercial-action-plan/prompt-template.service.ts`).

**Mécanisme de substitution** (`applyTemplate`, ligne ~93) :
```ts
content.replace(PLACEHOLDER_RE, (_match, key) => {
  const value = vars[key];
  if (value === undefined || value.trim() === '') return 'n.c.';
  return value;
});
```
→ Tout placeholder dont la clé n'existe pas dans l'objet `vars` (ou dont la valeur est vide) est silencieusement remplacé par le texte littéral **"n.c."** dans le prompt envoyé au LLM. Pas d'erreur, pas de log — c'est ce qui rend ces bugs invisibles.

Les valeurs de `vars` sont construites par `PromptVariablesBuilder` (`back/src/commercial-action-plan/prompt-variables.builder.ts`), avec 3 méthodes principales : `buildForExhibitorContext` (contexte de base, utilisée aussi par la page admin "Placeholders disponibles" → bouton Simuler, pour prévisualiser), `buildForPitch` (Brief 3), `buildForMail` (mail de relance).

**Catalogue de doc** des placeholders : `back/src/commercial-action-plan/prompt-placeholders.catalog.ts` (alimente la page admin `/admin` → Prompts → "Placeholders disponibles"). Cette page a maintenant (juillet 2026) un bouton "Simuler" qui permet de choisir un exposant réel et de voir, pour chaque placeholder, la valeur simulée et s'il est résolu ou non — **outil de vérification à utiliser après chaque fix**.

## Comment on a détecté ces problèmes

Audit fait le 2026-07-03 en croisant :
1. Le code de résolution (`prompt-variables.builder.ts`) — pour savoir si un placeholder a une vraie logique de résolution ou non.
2. Le contenu réel des prompts en base sur **staging** (`comexposium_vas_staging`, table `expo_prompt`, colonnes `type`/`isDefault`/`session_id`/`content`) — pour savoir si un placeholder mort en code est quand même référencé dans un prompt actif (donc rendu en "n.c." littéral à chaque génération réelle).

Requête type utilisée (à adapter) :
```sql
SELECT type, "isDefault", session_id, name
FROM expo_prompt
WHERE content ILIKE '%<placeholder>%'
ORDER BY type, "isDefault" DESC;
```
(Connexion : `DATABASE_URL` dans `/srv/vas-staging/comexposium_vas/back/.env` sur `cxpm-vm`. Attention à ne jamais faire apparaître le mot de passe en clair dans un log/transcript — extraire uniquement la valeur nécessaire, ne jamais `cat`/`source` le fichier entier.)

## Problèmes confirmés (placeholder vivant + zéro résolution réelle)

### 1. `{catalogue_vas_2026}` — jamais résolu, nulle part
- **Utilisé dans** : SYSTEM (défaut, tous les salons), USER_PITCH (défaut + versions perso, tous les salons), USER_MAIL (défaut + versions perso).
- **Résolution actuelle** : aucune. La clé n'apparaît dans aucune fonction de `PromptVariablesBuilder`.
- **Hypothèse à vérifier en premier** : ce placeholder référence peut-être un document (catalogue produit officiel) censé être fourni via le système de pièces jointes LLM (`LlmAttachment` / `back/src/commercial-action-plan` attachments, upload Mistral Files API) plutôt que par substitution de texte — comme c'est déjà le cas pour `{actualites_verifiees}` (cf. `renderBrief2Editorial` dans `prompt-template.service.ts`, qui a un traitement spécial). Si c'est le cas, la vraie question n'est pas "comment le résoudre en texte" mais "est-ce que le fichier catalogue est bien attaché et enabled pour chaque salon, et faut-il retirer le placeholder texte du prompt (il ne sert à rien s'il n'est jamais résolu, le fichier attaché suffit)".
- Voir aussi `knowledge/catalogue-vas-data-availability.md` (déjà existant) pour l'état des données catalogue.

### 2. `{accroches_vas}` — jamais résolu, nulle part
- **Utilisé dans** : SYSTEM (défaut), USER_MAIL (défaut + versions perso). **Pas** utilisé dans USER_PITCH.
- Même situation que #1 (probablement même hypothèse "pièce jointe" — le "Catalogue officiel des accroches (Excel)" mentionné dans `prompt-placeholders.catalog.ts`).

### 3. `{sales.fonction}` — hardcodé à `''`, aucune donnée modèle
- **Utilisé dans** : USER_MAIL (défaut, tous les salons + quasi toutes les versions personnalisées actives sur retromobile-2027 aujourd'hui).
- **Résolution actuelle** : `prompt-variables.builder.ts` (méthode `buildForMail`) → `'sales.fonction': ''` en dur.
- **Cause racine** : le modèle Prisma `Salesperson` (`back/prisma/schema.prisma`, ligne ~329) n'a **aucun champ** fonction/titre de poste. Il faudrait soit ajouter ce champ (+ UI admin pour le renseigner par commercial), soit retirer le placeholder du prompt mail (`back/prompts/action-plan.user-mail.md` ligne 35 : `- Fonction : {sales.fonction}`).
- **Impact réel** : chaque mail de relance généré aujourd'hui affiche "Fonction : n.c." dans les données internes (visible pour le commercial, pas forcément dans le mail final si le LLM sait ignorer du n.c. — à vérifier concrètement sur un mail généré).

### 4. `{exposant.url_site}` — hardcodé à `'n.c.'`, aucune donnée modèle
- **Utilisé dans** : USER_BRIEF1 (défaut, tous les salons) + 5 versions personnalisées de USER_BRIEF2 sur silmo-paris-2026.
- **Résolution actuelle** : `prompt-variables.builder.ts` (méthode `loadExhibitorBaseVars`) → `'exposant.url_site': 'n.c.'` en dur.
- **Contexte utile** : `knowledge/brief2-news-pipeline.md` documente déjà ce manque (« levier "recall site officiel" implémenté et testé mais inactif en prod car pas d'URL en base »). Le modèle `Exhibitor` n'a pas de champ `urlSite`.
- Le prompt `back/prompts/action-plan.user-brief1.md` (lignes 56-66, section "Sources optionnelles") contient toute une instruction conditionnelle bâtie autour de ce placeholder ("à mobiliser SEULEMENT si le site contient un fait commercialement utile…") — si on décide de l'abandonner, il faut retirer tout ce bloc d'instruction, pas juste le token.

### 5. `{sales.disponibilites}` — hardcodé à `''`, aucune donnée modèle
- **Utilisé dans** : USER_MAIL (défaut, tous les salons + quasi toutes les versions personnalisées actives sur retromobile-2027 aujourd'hui).
- **Résolution actuelle** : `prompt-variables.builder.ts` (méthode `buildForMail`) → `'sales.disponibilites': ''` en dur.
- **Contexte utile** : le prompt `action-plan.user-mail.md` ligne 67 a déjà un garde-fou textuel : *"(Si `{sales.disponibilites}` est fourni, l'injecter à la place du crochet.)"* avec un fallback `[à compléter : vos créneaux]` — donc le prompt gère déjà correctement l'absence de valeur, ce n'est pas cassé, juste jamais rempli automatiquement. Décision à prendre : ajouter un vrai champ (où le commercial saisirait ses dispos ?) ou laisser tel quel (le commercial complète le brouillon à la main de toute façon).

### 6. `{catalogue_vas_comexposium}` — jamais résolu, nulle part
- **Utilisé dans** : SYSTEM (défaut, tous les salons).
- Même hypothèse "pièce jointe" que #1/#2 — c'est le "référentiel transverse Comexposium" (par opposition à `catalogue_vas_2026`, le catalogue officiel du salon en cours). Le prompt système (`system.md` ligne 70) explique déjà la hiérarchie entre les deux : `catalogue_vas_2026` fait toujours foi en cas de divergence.

## Statut administratif (fait le 2026-07-03) — décision à prendre pour 3 d'entre eux

`exposant.url_site`, `sales.disponibilites` et `catalogue_vas_comexposium` ont été **retirés de la page doc admin** "Placeholders disponibles" (`prompt-placeholders.catalog.ts`) le 2026-07-03, car ils n'ont jamais de résolution réelle. **Mais ils sont toujours présents tels quels dans les vrais templates de prompts** (repo + DB staging, défaut et versions personnalisées) — donc la doc admin ne reflète plus 100% ce qui est réellement envoyé au LLM. C'est un état transitoire, pas un état final : il reste incohérent tant qu'on n'a pas tranché entre les deux issues possibles, pour CHACUN des 3, indépendamment :

- **Issue « Générer »** — si on implémente une vraie résolution (nouveau champ modèle + éventuelle UI admin, scraping, pièce jointe…) : remettre l'entrée correspondante dans `back/src/commercial-action-plan/prompt-placeholders.catalog.ts` (elle a été retirée, pas archivée — il faut la réécrire depuis l'historique git si besoin) une fois la résolution en place et vérifiée via la simulation admin.
- **Issue « Nettoyer »** — si on décide de ne jamais résoudre ce placeholder : le retirer **partout où il apparaît réellement**, pas juste dans le catalogue de doc (déjà fait). Ça veut dire toucher à la fois le repo (source des futurs seeds) et les lignes déjà en base sur staging (le repo seul ne suffit pas, un prompt une fois seedé en DB ne se remet pas à jour tout seul).

Détail « Nettoyer » par placeholder, cibles exactes trouvées lors de l'audit du 2026-07-03 :

| Placeholder | Repo (templates par défaut) | DB staging (`expo_prompt`) |
|---|---|---|
| `exposant.url_site` | `back/prompts/action-plan.user-brief1.md` lignes 14 et 60 — attention, tout le bloc "Sources optionnelles" (lignes 54-66) est construit autour, pas juste le token | `USER_BRIEF1` défaut (sial-paris-2026, silmo-paris-2026, retromobile-2026, retromobile-2027) + 1 version perso `USER_BRIEF1` (retromobile-2027, `user-brief1-prompt-2026-07-02-19-06`) + 5 versions perso `USER_BRIEF2` (silmo-paris-2026) |
| `sales.disponibilites` | `back/prompts/action-plan.user-mail.md` lignes 36 et 67 — le fallback `[à compléter : vos créneaux]` doit rester, seul le "si fourni, l'injecter à la place" devient obsolète | `USER_MAIL` défaut (les 5 salons) + quasi toutes les versions perso `USER_MAIL` sur retromobile-2027 (~11 versions au 2026-07-03) |
| `catalogue_vas_comexposium` | `back/prompts/system.md` ligne 70 — c'est toute la section "4. Hiérarchie catalogues" qui compare `catalogue_vas_comexposium` vs `catalogue_vas_2026` ; si on nettoie, il faut réécrire ce paragraphe (ne plus comparer, juste dire "se référer à `catalogue_vas_2026`") | `SYSTEM` défaut (les 4 salons) + 1 version perso `USER_MAIL` (retromobile-2027, `user-mail-prompt-2026-07-03-09-41`) |

Par cohérence, la même question (Générer vs Nettoyer) se pose pour `catalogue_vas_2026` et `accroches_vas` (problèmes #1 et #2 ci-dessus) — eux n'ont jamais été dans la doc admin sous cette forme "retirée", ils y sont toujours listés alors qu'ils ne résolvent jamais rien non plus. Cohérence à vérifier une fois la décision prise sur l'hypothèse "pièce jointe".

## Ce qui N'EST PAS un problème (pour ne pas perdre de temps dessus)

- `{sales.produits_selectionnes}` : résolu correctement par `buildForPitch`/`buildForMail`. Apparaît "non simulable" sur la page admin uniquement parce que la simulation "exposant seul" n'a pas de panier associé — comportement normal, pas un bug.
- `{algo.reco_coup_de_coeur}` : stub volontaire (`'n.c.'` en dur), documenté comme tel tant que l'algo dédié n'est pas livré. Les prompts savent déjà l'ignorer silencieusement (cf. `system.md` ligne 55 et `action-plan.user-mail.md` ligne 75).
- `{briefs.brief1}`/`{briefs.brief2}` : viennent d'être corrigés (2026-07-03) — résolus via `ExhibitorBriefSetService.findByExhibitorAndLocale`, apparaissent "n.c." seulement si le brief correspondant n'a pas encore été généré pour cet exposant précis (comportement attendu, pas un bug).

## Contraintes / points d'attention pour l'agent qui reprendra ce chantier

- **Ne pas toucher aux versions de prompts personnalisées en cours d'édition** sans consulter Xavier — il a créé une dizaine de versions de `USER_MAIL`/`USER_PITCH` sur `retromobile-2027` le 2026-07-02/03 (itération en cours), certaines très rapprochées dans le temps (WIP actif).
- App **intranet only**, jamais exposée sur Internet (cf. `knowledge/deploiement-intranet.md`) — pondère le modèle de menace pour tout ce qui touche à du scraping externe (ex. si on implémente vraiment `exposant.url_site` avec un fetch réel d'URL fournie par l'exposant, valider/sanitizer l'URL malgré tout).
- Toujours vérifier une correction avec la page admin `/admin` → Prompts → "Placeholders disponibles" → bouton "Simuler" sur un exposant réel qui a les données attendues, avant de considérer le problème résolu.
- Ne jamais faire de `git checkout .`/`reset --hard`/reset de DB staging sans confirmation explicite (cf. `knowledge/no-staging-db-reset.md`, `knowledge/no-db-migrations.md`).
- Toute modification du contenu réel des prompts (repo `back/prompts/*.md` **ou** lignes DB) est une modification métier sensible (impacte directement ce qui est envoyé au LLM pour de vrais exposants) — à faire avec relecture soignée du prompt entier autour du placeholder retiré/ajouté, pas juste un remplacement mécanique du token.
