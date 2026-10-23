-- Data-migration : nettoie le placeholder `{salon.familles_vas}` laissé dans les
-- prompts SYSTEM déjà seedés, suite à la suppression de `ExpoSession.vasFamilies`
-- (cf. migration `20260706120000_remove_vas_families_field`). Sans ce nettoyage, ces
-- prompts afficheraient "n.c." à la place du placeholder devenu non résolu.
--
-- Confirmé en base (dev, 2026-07-06) : exactement 4 lignes `expo_prompt` de
-- `type = 'SYSTEM'` (toutes `isDefault = true`, une par salon ayant un prompt système
-- seedé), toutes identiques et contenant littéralement la ligne
-- " **Familles VAS {salon.nom}** (3 bénéfices officiels — {salon.familles_vas}) :".
-- Aucune variante éditée/personnalisée constatée.
--
-- Sûr et idempotent :
--   - `replace()` scopé à la sous-chaîne exacte du placeholder, ne touche à rien
--     d'autre dans le contenu (ex. le `{salon.nom}` juste avant reste intact) ;
--   - filtré par `type = 'SYSTEM'` + `content LIKE '%{salon.familles_vas}%'` → no-op
--     sur toute ligne ne contenant pas (ou plus) le placeholder.

UPDATE "expo_prompt"
SET "content" = replace(
  "content",
  '(3 bénéfices officiels — {salon.familles_vas})',
  '(3 bénéfices officiels)'
)
WHERE "type" = 'SYSTEM'
  AND "content" LIKE '%{salon.familles_vas}%';
