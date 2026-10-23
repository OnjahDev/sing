-- Provisioning USER_MAIL : prompt par défaut + réglage actif pour les sessions
-- déjà en base. À déployer avec le code de la feature « email de relance » (Brief 4).
--
-- Pourquoi cette migration de données :
-- Le déploiement prod ne lance jamais le seed (prod existante : dump → restore →
-- `prisma migrate deploy`, sans `--reset`). Or le type de prompt USER_MAIL, son
-- prompt par défaut et le réglage activeUserMailPromptId (non-nullable) ne sont
-- créés que par le seed / à la création d'une session (cf. seedPromptsForSession,
-- back/src/app-settings/session-prompt-seed.service.ts).
--
-- Sans cette migration, sur les sessions déjà en base :
-- getActivePromptId('USER_MAIL') ne trouve ni la clé "<sessionId>:activeUserMailPromptId"
-- ni la clé legacy, jette NotFoundException, et la query AppSettings/AppPrompts plante
-- → /admin inaccessible (y compris l'édition du prompt Brief 2 livré dans cette MR).
--
-- Cette migration reproduit en SQL ce que fait seedPromptsForSession, pour CHAQUE
-- session existante :
--   1) Prompt USER_MAIL par défaut (isDefault=true, contenu = back/prompts/action-plan.user-mail.md),
--   2) Setting "<sessionId>:activeUserMailPromptId" pointant sur ce prompt.
--
-- Idempotente (gardes NOT EXISTS + ON CONFLICT) : sur une base déjà seedée
-- (dev/CI), 0 ligne touchée ; sur une prod existante, seules les lignes manquantes
-- sont créées. Repose sur le type d'enum USER_MAIL ajouté par
-- 20260615120000_prompt_type_user_mail (antérieure).

-- 1. Prompt USER_MAIL par défaut pour chaque session qui n'en a pas déjà un.
--    L'id est déterministe ("usermail-default-<sessionId>") : unique globalement car
--    "expo_session"."id" l'est, et stable si la migration est rejouée.
INSERT INTO "expo_prompt" (
  "id",
  "session_id",
  "type",
  "name",
  "description",
  "content",
  "isDefault",
  "createdAt",
  "updatedAt"
)
SELECT
  'usermail-default-' || s."id",
  s."id",
  'USER_MAIL',
  'Default user mail prompt',
  'Prompt utilisateur mail de relance par défaut, seedé depuis data/input/prompts/action-plan.user-mail.md',
  $usermail$# Génération mail de relance commercial — Brief 4 (mail)

## Langue de sortie (obligatoire)

Rédige le **mail de relance** dans la langue imposée : **{sortie.langue}**.

Cette langue est déduite du pays exposant : français si France (code ISO `FR`), sinon anglais. Le champ JSON `locale` doit être `fr-FR` si `{sortie.langue}` = français, ou `en-GB` si `{sortie.langue}` = anglais. Les libellés produits du `{catalogue_vas_2026}` sont conservés dans leur langue d'origine.

## Données exposant

- Raison sociale : {exposant.nom}
- Contact principal : {exposant.contact_principal}
- Destinataire (email) : {exposant.contact_principal_email}
- Salutation (civilité + nom dérivés) : {exposant.contact_principal_civilite_nom}
- Pays : {exposant.pays}
- Ancienneté salon : {exposant.anciennete_silmo}
- Surface stand 2026 : {exposant.surface_stand_n} m²
- Fidélité salon : {exposant.fidelite_salon}
- CA outils de communication N-1 : {exposant.ca_vas_n_1}

## Dimensions algo (origine de chaque produit sélectionné)

- Historique / personnalisé : {algo.reco_historique}
- Best-sellers : {algo.reco_best_sellers}
- Coup de cœur : {algo.reco_coup_de_coeur}
- Complémentaires : {algo.reco_complementaires}

## Sélection commerciale (panier)

{sales.produits_selectionnes}

## Signataire

- Commercial : {sales.prenom_nom}
- Fonction : {sales.fonction}
- Disponibilités : {sales.disponibilites}

---

## Objectif

Rédiger le **brouillon d'un mail commercial de relance** envoyé par le commercial à l'exposant, proposant les **outils de communication** que le commercial a sélectionnés dans le brief. Le brouillon est **pré-rempli puis relu/édité** par le commercial avant ouverture dans sa messagerie. Il n'est jamais envoyé automatiquement.

## Cas d'usage

À utiliser **uniquement après une tentative d'appel restée sans réponse**. Le ton reflète cette situation, sans relancer lourdement ni culpabiliser.

## Données à utiliser / à éviter

- **Utiliser** uniquement des données de **profil et d'historique** : ancienneté salon ({exposant.anciennete_silmo}), surface de stand ({exposant.surface_stand_n}), historique d'achat d'outils de communication (déduit de {algo.reco_historique} et {exposant.ca_vas_n_1}).
- **Ne PAS** mentionner d'actualités de l'exposant (news, filiale, lancement produit) : ce prompt n'utilise jamais le Brief 2.
- **Aucune donnée inventée** : donnée absente → ne pas l'évoquer (pas de `n.c.` visible dans un mail). Aucun chiffre de CA, aucun ROI, aucune remise.

## Structure de sortie

**Objet** : factuel et sobre (favorise l'ouverture). Pas d'accroche commerciale, pas de tiret long. Gabarit :
`Silmo 2026 : votre visibilité sur le salon`

**Corps** :
1. Salutation : `Bonjour {exposant.contact_principal_civilite_nom}`. Si la salutation est absente ou vide, repli : `Bonjour,` (pas d'invention de civilité « Madame/Monsieur »).
2. Phrase de relance sobre (tentative d'appel sans réponse).
3. Phrase de proposition en logique **visibilité, pas achat**, terminée par un deux-points. Gabarit :
   `Vous participez à Silmo depuis {exposant.anciennete_silmo} éditions, avec un stand de {exposant.surface_stand_n} m² cette année. En complément de cet espace, nous vous proposons d'être encore plus visible sur le salon grâce à :`
4. **Liste à puces** des outils de communication **regroupés par code marketing** (une catégorie générique = une puce, jamais les variantes de format). Chaque puce : libellé exact du `{catalogue_vas_2026}` + deux-points + argument selon la **dimension** du produit (voir « Argumentaire par dimension »).
5. Clôture en proposition d'échange ouverte, avec créneaux à compléter :
   `Si ces outils vous intéressent, ou si vous avez d'autres moyens de communication que vous souhaitez activer sur le salon, voici mes disponibilités pour en échanger ces prochains jours : [à compléter : vos créneaux].`
   *(Si {sales.disponibilites} est fourni, l'injecter à la place du crochet.)*
6. Signature : `{sales.prenom_nom}` puis `Silmo 2026, Comexposium`.

## Argumentaire par dimension (porté par {sales.produits_selectionnes})

- **historique / personnalisé** → « Sur la base de votre profil et de vos commandes précédentes… »
- **best_sellers** → « des outils que des exposants au profil proche retiennent régulièrement… » (formulation pluriannuelle, jamais « cette édition »).
- **complementaires** → présenter comme complément naturel du profil d'achat.
- **coup_de_coeur** → si stub `n.c.`, traiter comme une sélection sans le nommer ; ne pas signaler d'absence.
- **manuel** (ajout commercial hors algo) → argument neutre, sans revendiquer de personnalisation algorithmique.

L'inspiration commerciale (ton, vocabulaire métier) peut s'appuyer sur les `{accroches_vas}` sans recopie verbatim.

## Règles de rédaction (héritées du méta-prompt)

- Externe : **« outils de communication »** uniquement. Bannir : VAS, services à valeur ajoutée, goodies, cadeau, options, extras, plus-value.
- « Nous » pour la proposition de valeur ; le « je » est toléré pour la ligne de disponibilités et la signature (mail nominatif du commercial).
- Phrases courtes, verbes d'action. Pas d'emoji.
- **Texte brut uniquement** : aucun markdown (pas de `**gras**`, pas de titres `#`, pas de liens `[texte](url)`). Le mail est lu dans un client de messagerie qui n'interprète pas le markdown. Pour les listes, utiliser des puces simples « • ».
- **Aucun tiret long** (« — ») dans l'objet ni le corps : utiliser deux-points, virgules ou points.
- Adjectifs interdits : dynamique, incontournable, leader, innovant, stratégique.
- Formules creuses interdites : « nous serions ravis », « n'hésitez pas », « bien cordialement ».
- Longueur cible : 120–180 mots.

## Cas limites

- Si {sales.produits_selectionnes} est vide : rédiger l'objet + salutation + relance + proposition d'échange ouverte, sans liste de produits.

---

## Consignes de sortie JSON

Produis le mail de relance **exclusivement** en **{sortie.langue}**. Réponds **uniquement** avec un objet JSON valide (sans markdown, sans commentaire) :

{
  "schemaVersion": 1,
  "locale": "fr-FR si {sortie.langue} = français, en-GB si {sortie.langue} = anglais",
  "mail": {
    "subject": "objet du mail, factuel et sobre",
    "body": "corps complet du mail (salutation, relance, proposition, puces produits, clôture, signature), sauts de ligne inclus"
  }
}

Le `body` contient des sauts de ligne réels (`\n`) entre les paragraphes et les puces. N'inclus pas l'objet dans le `body`. Le destinataire n'est pas à produire : il est ajouté par la plateforme depuis la fiche exposant.
$usermail$,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "expo_session" s
WHERE NOT EXISTS (
  SELECT 1
  FROM "expo_prompt" p
  WHERE p."session_id" = s."id"
    AND p."type" = 'USER_MAIL'
    AND p."isDefault" = true
);

-- 2. Réglage activeUserMailPromptId par session, pointant sur le prompt par défaut
--    (celui créé à l'étape 1 ou un éventuel défaut préexistant).
INSERT INTO "expo_setting" ("key", "value", "updatedAt")
SELECT
  s."id" || ':activeUserMailPromptId',
  p."id",
  CURRENT_TIMESTAMP
FROM "expo_session" s
JOIN "expo_prompt" p
  ON p."session_id" = s."id"
  AND p."type" = 'USER_MAIL'
  AND p."isDefault" = true
WHERE NOT EXISTS (
  SELECT 1
  FROM "expo_setting" st
  WHERE st."key" = s."id" || ':activeUserMailPromptId'
)
ON CONFLICT ("key") DO NOTHING;
