# Questions à Comexposium — Export panier VAS vers Klipso (Gaia)

> **Interlocuteurs (mise à jour du 03/09/2026).** Ce document date d'avant la mise en
> place de l'organisation actuelle et cite Franck Tardy (LENI) comme contact. Les
> points d'entrée sont désormais Marie Dartigues (écriture / processus Klipso) et
> Moussa Cisse (accès API et datalake), qui font le lien avec LENI si nécessaire.
> Voir la section « Interlocuteurs » de [recap-config-et-devis.md](recap-config-et-devis.md).

Contexte : intégration de l'API Gaia/Klipso pour pousser les paniers VAS construits
dans l'application vers Klipso, à l'état Devis (flux `Basket/Valorize` puis
`Entity/Save`). Ce document ne porte que sur les **points à clarifier / confirmer**
(et non sur les demandes d'accès API ni sur le mapping des identifiants produits,
que nous traitons de notre côté).

> Important — application multi-session : notre application est multi-salon /
> multi-édition. Elle ne travaille pas uniquement sur SILMO26 mais sur la base de
> **n'importe quelle session** (chaque session = un couple salon × année, identifié
> chez nous par un `code analytique`, ex. `ASILMO26`). Nos questions visent donc à
> savoir **comment obtenir, de façon générique et par session**, les valeurs
> nécessaires (instance, GUID évènement…), SILMO26 n'étant que le premier cas concret.

---

## E-mail prêt à envoyer

**Objet : Intégration API Klipso/Gaia — points à confirmer pour l'export des paniers VAS (multi-session)**

Bonjour,

Dans le cadre de l'intégration de l'API Gaia/Klipso pour pousser vers Klipso les
paniers de produits VAS constitués par les commerciaux dans notre application (flux
en deux appels `Basket/Valorize` puis `Entity/Save`, à l'état Devis), il nous reste
quelques points à clarifier avec vous, qui dépendent de la façon dont vous avez monté
l'environnement Klipso. Franck Tardy (LENI) nous a d'ailleurs orientés vers vous pour
la plupart d'entre eux.

Précision importante : notre application est **multi-session** (multi-salon /
multi-édition). Elle travaille sur la base de n'importe quelle session, identifiée
chez nous par un code analytique (ex. `ASILMO26` pour SILMO 2026). Nos questions
visent donc à comprendre **comment récupérer ces éléments par session de façon
générique**, et pas seulement pour SILMO26 (qui est notre premier cas).

Voici nos questions, regroupées par thème.

### 1. Environnement de test

D'après nos échanges (et Franck), nous comprenons que CMXP n'utilise pas le « mode
test » de Klipso et qu'il n'y a actuellement aucune donnée en test (ex. SILMO26). Nous
partons donc du principe qu'il **n'y a pas d'environnement de test réellement
exploitable**, et que nous validerons nos requêtes en **simulation
(`savePanier:false`) directement sur la base de production**, sans rien créer.

1. Pouvez-vous confirmer ce fonctionnement (pas d'env de test exploitable →
   validation en simulation `savePanier:false` sur la prod) ?
2. Y a-t-il des limites de débit / précautions particulières à respecter lors de ces
   appels de simulation ?

### 2. Instance par session

3. Comment déterminer l'`{host}` / l'`{instance}` Gaia à utiliser **pour une session
   donnée** ? (Pour SILMO, Franck cite `cmxpsilmo`, d'où
   `https://cmxpsilmo.svc.calypso-event.net/cmxpsilmo/...` — à confirmer et à
   généraliser aux autres salons.)
4. Existe-t-il une règle de nommage / une table de correspondance entre nos codes
   session (ex. `ASILMO26`) et l'`{instance}` Klipso correspondante ?

### 3. Identifiant d'évènement (`X-GAIA-EventId`), par session

5. Comment obtenir le `X-GAIA-EventId` (GUID) **pour une session donnée**, de façon
   générique (pas seulement SILMO26) ? Y a-t-il un service Gaia (ex. entité
   « Evenement » via `entity/get`) permettant de lister les évènements et leurs `Id`
   pour les mapper à nos codes session ?
6. Ce GUID évènement est-il **présent dans le datalake** ? Si oui, dans quelle
   table / colonne (ex. une dimension évènement, ou une colonne de
   `fact_ca_commande_kli`), et comment le relier à notre `code analytique`
   (ex. `ASILMO26`) ?
7. Pour SILMO26, Franck indique `462c91f2-844b-f011-a8d8-005056ace99d` :
   pouvez-vous le confirmer, et préciser l'évènement réellement ciblé ?

### 4. Société facturée & individu porteur (résolution depuis le dossier)

8. Société facturée (`IdSocieteFact`) : comment obtenir le GUID `Societe` Gaia à
   partir d'un exposant / de son dossier ? Quel lien utilisez-vous (dossier → société
   facturée) ?
9. Individu porteur (`IdIndividu`) : confirmez-vous qu'il s'agit du responsable de
   participation du dossier exposant, et quel est le lien/propriété exact pour le
   récupérer depuis le dossier ?
10. Noms d'entités/liens Gaia : quel est le nom exact de l'entité dossier exposant
    (`DossierExp` ? `V3EVT_DossierExp` ?) et des liens vers la société facturée et le
    responsable de participation, pour construire la requête `entity/get` ? Ces noms
    sont-ils **stables d'une instance/session à l'autre** ?

### 5. Lignes de panier & paramètres

11. `IdDossierExp` : notre UUID de dossier Calypso (`V3EVT_DossierExp`) est-il bien la
    valeur attendue dans `Lignes[].IdDossierExp` ?
12. Ce `IdDossierExp` est-il requis pour tous les produits, ou seulement certains ?
13. Confirmez-vous `TiersFacture = Societe` pour notre cas d'usage ?
14. Nos paniers n'ont pas de quantité : envoyer `Qte1 = 1` convient-il ?
15. Confirmez-vous la devise `DevFact = EUR` (cas général / par session si différent) ?

### 6. Mise à jour d'un panier

16. Pour refléter une modification d'un panier déjà exporté : existe-t-il un moyen de
    mettre à jour les lignes (produits) d'un panier existant via son `Id` (verbe
    dédié / `Entity/Save` sur les lignes) ?
17. Si non, quelle est la procédure recommandée pour annuler/supprimer un devis
    existant afin d'éviter les doublons quand on recrée le panier ?
18. Un nouvel appel `Basket/Valorize` crée-t-il systématiquement un nouveau panier
    (donc un doublon si on rejoue le même panier) ?

### 7. Consultation d'un panier créé (deep-link)

19. Existe-t-il une page / URL de back-office Calypso permettant d'**ouvrir un panier
    (devis) créé**, afin que le commercial puisse le consulter depuis notre plateforme
    (sur le modèle du lien dossier
    `.../commerciaux/dossiers.htm?V3EVT_DossierExp=...`) ? Si oui, quel est le motif
    d'URL et quel identifiant utiliser (le `Id` GUID du panier ou le `NoPanier`
    renvoyés par `Basket/Valorize`) ?

Nous restons à votre disposition pour un échange si cela facilite les réponses.

Merci d'avance pour votre aide.

Bien cordialement,

---

## Liste de référence (suivi interne)

Légende : *[F→CMXP]* = point explicitement renvoyé vers CMXP par Franck ;
*[OUVERT]* = point technique ouvert non tranché par la doc ;
*[MULTI]* = point lié à l'aspect multi-session de l'app.

### Environnement de test
- [ ] Q1. Confirmer : pas d'env de test exploitable → simulation `savePanier:false` sur prod *[F→CMXP]*
- [ ] Q2. Limites de débit / précautions sur les appels de simulation *[OUVERT]*

### Instance par session
- [ ] Q3. `{host}` / `{instance}` par session, règle de détermination *[F→CMXP][MULTI]*
- [ ] Q4. Correspondance code session (`ASILMO26`) → instance Klipso *[MULTI]*

### Identifiant d'évènement (`X-GAIA-EventId`)
- [ ] Q5. Obtention du GUID évènement par session (service Gaia / entité Evenement) *[F→CMXP][MULTI]*
- [ ] Q6. GUID évènement présent dans le datalake ? table/colonne + lien au code analytique *[F→CMXP][MULTI]*
- [ ] Q7. Confirmation SILMO26 = `462c91f2-844b-f011-a8d8-005056ace99d` *[F→CMXP]*

### Société facturée & individu porteur
- [ ] Q8. `IdSocieteFact` : lien dossier exposant → société Gaia *[F→CMXP]*
- [ ] Q9. `IdIndividu` = responsable de participation + lien de récupération *[F→CMXP]*
- [ ] Q10. Noms entité dossier + liens, stabilité inter-instances *[OUVERT][MULTI]*

### Lignes de panier & paramètres
- [ ] Q11. `IdDossierExp` = `calypsoDossierId` (V3EVT_DossierExp) attendu ? *[F→CMXP]*
- [ ] Q12. `IdDossierExp` requis pour tous les produits ? *[F→CMXP]*
- [ ] Q13. `TiersFacture = Societe` confirmé ? *[F→CMXP]*
- [ ] Q14. `Qte1 = 1` acceptable (paniers sans quantité) ? *[F→CMXP]*
- [ ] Q15. `DevFact = EUR` confirmé (par session si variable) ? *[OUVERT][MULTI]*

### Mise à jour d'un panier — RÉSOLU (Franck, retour dev 24/06/2026)
- [x] Q16. Mettre à jour les lignes d'un panier existant -> **`Entity/Save` sur l'entité `PanierLigne`**.
- [x] Q17. (Sans objet) — pas besoin d'annuler/recréer : on met à jour les lignes via `PanierLigne`.
- [x] Q18. Oui, `Basket/Valorize` **crée systématiquement un nouveau panier** (doublon si on rejoue le même).

### Consultation d'un panier créé
- [x] Q19. Onglet Devis du dossier : `…/dossiers/devis.htm?V3EVT_DossierExp=<IdDossierExp>` (confirmé CmxpSilmoTest ; le GUID panier / `NoPanier` ne sont pas dans l’URL). *[RÉSOLU]*
