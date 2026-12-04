# VAS Comexposium : avancement, passation et points ouverts

04/12/2026 · onjah

## Résumé

La plateforme tourne en local, entièrement dans Docker, mais toujours sans données : les accès demandés le 23/10 ne sont pas arrivés. Le datalake Azure reste le seul blocage pour commencer l'audit.

Le guide de passation hérité suppose un accès à la VM et au dépôt du client, que nous n'avons pas. Il faut donc redéfinir qui déploie, qui exploite et comment nos livraisons arrivent en production.

## Avancement

- 22/10 : j'ai récupéré le projet et fait un tour d'ensemble du code et de la stack (NestJS, GraphQL, Prisma, React, moteur Python).
- 23/10 :
  - Environnement local dockerisé : Postgres, back, front et Adminer, avec un `Makefile` (`make setup`, `make up`).
  - Base locale prête : 83 migrations appliquées, comptes de test créés, connexion vérifiée.
  - `CLAUDE.md` ajouté.
  - Commit initial du dépôt fait.
- 04/12 :
  - Configuration Docker versionnée dans le dépôt.
  - Relecture de la documentation de passation et des sujets laissés ouverts, pour préparer ce point.

## Demandes d'accès : état au 04/12

| Accès | Pour quoi | Priorité | État |
|---|---|---|---|
| Datalake Azure SQL (serveur, base, utilisateur en lecture seule) | Salons, exposants, catalogue, calcul des recommandations | **Bloquant** | En attente |
| Droits d'écriture sur notre dépôt interne (copie du code client) | Pousser le travail et le partager avec l'équipe | Haute | À confirmer |
| Clé API Mistral (+ Tavily pour le Brief 2) | Briefs, pitchs et mails générés par LLM | Haute | En attente |
| Microsoft Entra ID (client ID, secret, tenant ID) | Connexion SSO des utilisateurs | Moyenne | En attente |
| Salesforce sandbox (Connected App JWT, clé privée) | Synchronisation des tâches Salesforce | Moyenne | En attente |
| Jeton Klipso Gaia par salon | Export des paniers vers Klipso | Basse | En attente |
| Power BI (ID du workspace et du rapport, licence) | Rapports intégrés | Basse | En attente |
| Optionnel : dump de la base de staging | Avoir de vraies données en local sans attendre le datalake | — | En attente |

Le dépôt du client et la VM de déploiement (`cxpm-vm-ai-dev`) ne sont pas demandés : le client ne veut pas qu'on y travaille directement. Les modifications lui sont livrées sous forme d'archive (`npm run deliver`, voir `delivery/README.md`).

## Questions de passation

1. **Déploiement et livraison.** Le guide de passation (`knowledge/guide-passation-exploitation-vas.md`) suppose un compte sur la VM, l'accès à `/srv/vas-secrets` et l'outil `npm run admin > deploy`. Nous n'avons ni la VM ni le dépôt du client. Qui déploie aujourd'hui ? À qui remettre nos archives, qui les applique et qui valide ?
2. **Exploitation.** Qui surveille la production, le recalcul quotidien des recommandations et la synchronisation Salesforce ? Qui suit les dates d'expiration du certificat Salesforce (JWT), du certificat Cloudflare et de l'App Registration Entra ?
3. **Historique git.** Notre copie part d'un commit unique. La documentation cite des commits et des MR GitLab que nous ne pouvons pas retrouver. Peut-on obtenir l'historique complet (`git bundle`), ou au minimum le commit d'où vient notre copie et celui qui tourne en production ?
4. **Synchronisation.** Le dépôt du client continue-t-il d'évoluer ? Si oui, comment récupérer ces changements avant chaque livraison ?
5. **Écart entre le code et la production.** D'après la documentation, deux lots sont codés mais leur mise en production n'est pas confirmée :
   - Klipso : contrôle du stock, quantité maximale par produit et devise dynamique (codés le 14/09) ;
   - corrections multi-salon (MR !31), notées « reste à déployer sur staging ».

## Points ouverts hérités

- **Sécurité (audit du 01/06, ancien ticket GitLab #23) : prioritaire.**
  - Le mot de passe du datalake est en clair dans l'historique git. A-t-il été changé depuis ?
  - Des données personnelles d'exposants sont présentes dans le dépôt (RGPD).
  - Côté GraphQL, rien n'est refusé par défaut : le contrôle des droits doit être ajouté resolver par resolver. L'introspection est active en production.
  - Les comptes de démonstration `admin@vascockpit.com` et `manager@vascockpit.com` ont un mot de passe trivial. Sont-ils encore actifs en production ?
- **Power BI.** L'application affiche un rapport global, sans filtre par salon. Si le rapport ne filtre pas lui-même, un utilisateur peut voir les chiffres d'un autre salon que le sien. À vérifier dans le rapport.
- **Klipso.**
  - Le 11/09, LENI n'avait pas encore répondu sur la quantité maximale côté Gaia. La réponse est-elle arrivée depuis ?
  - Marie Dartigues demandait le 03/09 qui serait son interlocuteur pour avoir de la visibilité sur les projets à venir. Avec la passation, la réponse change.
- **Dette technique (ancien ticket GitLab #24), non bloquant.** La CI ne lance pas les tests, le contrôle des droits n'est pas testé, et l'export Klipso fait une requête au datalake par exposant.
- Les tickets #23 et #24 n'ont pas été repris lors du passage de GitLab à GitHub : il faut les recréer dans l'outil de suivi actuel et leur attribuer un responsable.

## Attendus de la réunion

1. Une date pour l'accès au datalake en lecture seule, et une personne pour la suivre (Moussa Cisse d'après la documentation).
2. Le circuit de livraison : destinataire, format, validation.
3. En attendant le datalake, un dump de la base de staging pour avancer.
4. Un responsable pour les points de sécurité.

## Prochaines étapes, dès l'accès au datalake

1. Créer le salon SILMO Paris 2026 en local.
2. Lancer le moteur de recommandation, puis importer les données.
3. Commencer l'audit du projet.
