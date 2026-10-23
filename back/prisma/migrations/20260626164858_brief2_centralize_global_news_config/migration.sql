-- Centralisation des défauts GLOBAUX du Brief 2 dans `back/prompts/brief2-news-defaults.json`
-- (mêmes valeurs pour tous les salons, éditées par un dev, hors popup de config salon) :
--   - mots-clés d'enrichissement de la requête news (passe #2) ;
--   - taxonomie des catégories de signaux du classifieur ;
--   - socle universel de stopwords du garde-fou nom.
-- Ces trois listes ne sont donc plus configurables par salon.
--
-- Reste propre au salon : la presse pro (`news_search_domains`), les AJOUTS de stopwords
-- sectoriels (`news_name_stopwords`), les seuils et le palier de modèle.

-- 1) SILMO : `news_name_stopwords` ne conserve que la part sectorielle optique ; le socle
--    universel (the/and/group/sa/inc/club...) vit désormais dans le JSON et est uni au
--    runtime. Scopé SILMO (no-op si la session n'existe pas).
UPDATE "expo_session" SET
  "news_name_stopwords" = ARRAY[
    'vision', 'care', 'optical', 'optic', 'optics', 'optique',
    'eyewear', 'eye', 'lens', 'lenses', 'verre', 'verres'
  ]
WHERE "id" = 'silmo-paris-2026';

-- 2) Retrait des colonnes devenues globales (valeurs reprises dans brief2-news-defaults.json).
ALTER TABLE "expo_session" DROP COLUMN "news_search_keywords";
ALTER TABLE "expo_session" DROP COLUMN "news_signal_categories";
