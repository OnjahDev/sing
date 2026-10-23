-- Backfill data-migration : ré-injecte la configuration salon de SILMO Paris 2026 dans
-- `expo_session`, à partir des valeurs historiquement codées en dur (constantes `DEFAULT_*` :
-- brief2-search-specs.ts, article-relevance.classifier.ts, exhibitor-name-match.util.ts) +
-- identité salon (plan multi-salon §170-257, §266, §296-298).
--
-- But : éviter une re-saisie manuelle de la config SILMO dans chaque environnement (dev, staging,
-- prod). Via `migrate deploy` elle se propage partout automatiquement.
--
-- Sûr et idempotent :
--   - scopé `id = 'silmo-paris-2026'` (no-op si la session n'existe pas) ;
--   - guard « fill-only-if-empty » (sector NULL + domaines vides) → n'écrase JAMAIS une config
--     déjà saisie via l'admin, ne s'exécute qu'une fois sur la ligne vierge.
-- Non couvert volontairement : `news_max_age_days`/`news_max_articles`/`news_min_confidence`
-- (déjà à leurs défauts 365/3/0.5 via la colonne) et `news_model_tier` (vide = MEDIUM).
-- Les futurs salons (RETROMOBILE, SIAL…) se configurent via le dialog admin, pas ici.

UPDATE "expo_session" SET
  "sector"                   = 'mondial de l''optique',
  "vas_families"             = ARRAY['BUSINESS','VISIBILITE','EXPERIENCE'],
  "salon_website_url"        = 'https://www.silmoparis.com',
  "calypso_dossier_base_url" = 'https://a2601.atlas.calypso-event.net/cmxpsilmo/SILMO26/commerciaux/dossiers.htm',
  "news_search_domains"      = ARRAY['acuite.fr','frequenceoptic.fr','eyewire.news','eyesoneyecare.com','ophthalmologytimes.com','reviewofoptometry.com','opticianonline.net'],
  "news_search_keywords"     = ARRAY['new product launch','acquisition','partnership','opening'],
  "news_signal_categories"   = ARRAY['nouveau_produit','fusion_acquisition','nouveau_marche','changement_strategie','levee_de_fonds','ouverture','partenariat','distinction','bad_buzz','autre'],
  "news_name_stopwords"      = ARRAY['the','and','of','le','la','les','de','du','des','group','groupe','vision','care','optical','optic','optics','optique','eyewear','eye','lens','lenses','verre','verres','sa','sas','inc','ltd','llc','gmbh','co','company','corporation','corp','international','france','europe','global','holding','holdings','club','association','exhibition','exhibitions','service','services','limited']
WHERE "id" = 'silmo-paris-2026'
  AND "sector" IS NULL
  AND ("news_search_domains" IS NULL OR cardinality("news_search_domains") = 0);
