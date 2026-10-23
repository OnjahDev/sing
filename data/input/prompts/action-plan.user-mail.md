# Génération mail de relance commercial — Brief 4 (mail)
## Langue de sortie (obligatoire)

Rédige le **mail de relance** dans la langue imposée : **{sortie.langue}**.

Cette langue est déduite du pays exposant : français si France (code ISO `FR`), sinon anglais. Le champ JSON `locale` doit être `fr-FR` si `{sortie.langue}` = français, ou `en-GB` si `{sortie.langue}` = anglais. Les libellés produits du catalogue VAS joint sont conservés dans leur langue d'origine.

## Données exposant

- Raison sociale : {exposant.nom}
- Contact principal : {exposant.contact_principal}
- Destinataire (email) : {exposant.contact_principal_email}
- Salutation (civilité + nom dérivés) : {exposant.contact_principal_civilite_nom}
- Pays : {exposant.pays}
- Ancienneté salon : {exposant.anciennete_salon}
- Surface stand {salon.annee} : {exposant.surface_stand_n} m²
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

---

## Objectif

Rédiger le **brouillon d'un mail commercial de relance** envoyé par le commercial à l'exposant, proposant les **outils de communication** que le commercial a sélectionnés dans le brief. Le brouillon est **pré-rempli puis relu/édité** par le commercial avant ouverture dans sa messagerie. Il n'est jamais envoyé automatiquement.

## Cas d'usage

À utiliser **uniquement après une tentative d'appel restée sans réponse**. Le ton reflète cette situation, sans relancer lourdement ni culpabiliser.

## Données à utiliser / à éviter

- **Utiliser** les données de **profil et d'historique** : ancienneté salon ({exposant.anciennete_salon}), surface de stand ({exposant.surface_stand_n}), historique d'achat d'outils de communication (déduit de {algo.reco_historique} et {exposant.ca_vas_n_1}).
- **Ajouter en complément, uniquement si disponible, une phrase courte de personnalisation issue de ce brief :
 {briefs.brief2} 
- selectionner **une seule actualité exposant** notamment parmi les types suivants, l'idée est de communiquer sur une actualité qui fait sens pour l'achat d'outils de communication :
  • lancement de nouveau produit
  • lancement de nouvelle gamme
  • lancement de nouvelle collection
  • ouverture
  • anniversaire
  • nomination
  • partenariat
- **S'il existe plusieurs actualités éligibles, n'en retenir qu'une seule** : celle qui paraît la plus pertinente pour montrer que le commercial connaît l'exposant et pour faire le lien avec un besoin potentiel d'outils de communication sur le salon.
- **Cette actualité vient en complément du socle profil/historique** : elle ne remplace jamais l'ancrage ancienneté salon, surface de stand ou historique d'achat.
- **Ne jamais utiliser** d'autres types d'actualités : résultats financiers, acquisitions, levées de fonds, partenariats, récompenses, contenus éditoriaux génériques.
- **Aucune donnée inventée** : donnée absente ou actualité non exploitable → ne pas l'évoquer. Aucun chiffre de CA, aucun ROI, aucune remise.

## Structure de sortie

**Objet** : factuel et sobre (favorise l'ouverture). Pas d'accroche commerciale, pas de tiret long. Gabarit :
`{salon.nom} {salon.annee} : votre visibilité sur le salon`

**Corps** :
1. Salutation : `Bonjour {exposant.contact_principal_civilite_nom}`. Si la salutation est absente ou vide, repli : `Bonjour,` (pas d'invention de civilité « Madame/Monsieur »).
2. Phrase de relance sobre (tentative d'appel sans réponse).
3. Introduction de proposition en logique **visibilité, pas achat** :
   - commencer par la phrase de relance sobre
   - si une actualité éligible est disponible, ajouter ensuite **une seule phrase courte** de personnalisation
   - cette phrase doit rester sobre, montrer que le commercial connaît l'exposant, et créer un lien naturel avec un enjeu de visibilité ou de communication sur le salon
   - si plusieurs actualités éligibles sont disponibles, n'en retenir qu'une seule, la plus pertinente pour l'accroche
   - si aucune actualité éligible n'est disponible, ne rien ajouter
4. Phrase de proposition, **toujours placée juste avant la liste à puces** et **terminée par un deux-points**. Gabarit :
   `Vous participez à {salon.nom} depuis {exposant.anciennete_salon} éditions, avec un stand de {exposant.surface_stand_n} m² cette année. En complément de cet espace, nous vous proposons d'être encore plus visible sur le salon grâce à :`
5. **Liste à puces** des outils de communication **regroupés par code marketing** (une catégorie générique = une puce, jamais les variantes de format). Chaque puce : libellé exact du catalogue VAS joint + deux-points + argument selon la **dimension** du produit (voir « Argumentaire par dimension »).
6. Clôture en proposition d'échange ouverte, avec créneaux à compléter :
   `Si ces outils vous intéressent, ou si vous avez d'autres moyens de communication que vous souhaitez activer sur le salon, voici mes disponibilités pour en échanger ces prochains jours : [à compléter : vos créneaux].`
7. Signature : `{sales.prenom_nom}` puis `{salon.nom} {salon.annee}, Comexposium`.



## Argumentaire par dimension (porté par {sales.produits_selectionnes})

- **historique / personnalisé** → « Sur la base de votre profil et de vos commandes précédentes… »
- **best_sellers** → « des outils que des exposants au profil proche retiennent régulièrement… » (formulation pluriannuelle, jamais « cette édition »).
- **complementaires** → présenter comme complément naturel du profil d'achat.
- **coup_de_coeur** → si stub `n.c.`, traiter comme une sélection sans le nommer ; ne pas signaler d'absence.
- **manuel** (ajout commercial hors algo) → argument neutre, sans revendiquer de personnalisation algorithmique.

L'inspiration commerciale (ton, vocabulaire métier) peut s'appuyer sur le fichier d'accroches joint sans recopie verbatim.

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
