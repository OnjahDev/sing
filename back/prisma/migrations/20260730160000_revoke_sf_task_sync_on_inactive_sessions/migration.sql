-- Aligne l'état hérité sur la règle de fonctionnement : un salon retiré n'a pas
-- l'autorisation de pousser des tâches Salesforce.
--
-- `SessionService.update` révoque `sf_task_sync_enabled` dès qu'un salon passe à
-- `is_active = false`, précisément pour que le réactiver redevienne un geste anodin. Mais
-- le backfill de `20260730120000_add_sf_task_sync_opt_in` accordait l'autorisation à tout
-- salon possédant déjà des `TacheSF`, sans regarder `is_active` : un salon retiré AVANT ce
-- déploiement repartait donc autorisé, et « Réactiver » aurait poussé ses tâches au
-- recalcul suivant — sans dry-run pour rattraper en production.
--
-- On ne touche pas à la migration précédente (déjà appliquée, donc immuable) : on corrige
-- l'état par une migration additive. Après celle-ci, l'invariant « retiré ⇒ synchro coupée »
-- vaut sur tous les environnements, et seule une bascule explicite depuis
-- « Gérer les sessions » peut rouvrir la synchro.
--
-- SQL curaté à la main (pas la sortie brute de `migrate dev`) — voir convention équipe DB.

UPDATE "expo_session"
SET "sf_task_sync_enabled" = false,
    "sf_task_sync_enabled_at" = NOW()
WHERE "is_active" = false
  AND "sf_task_sync_enabled" = true;
