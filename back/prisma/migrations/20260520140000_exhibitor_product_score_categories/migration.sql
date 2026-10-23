-- Catégorisation produit sur les scores recommandations (CSV sous_famille / sous_sous_famille)

ALTER TABLE "expo_exhibitor_product_score" ADD COLUMN "sousFamille" TEXT;
ALTER TABLE "expo_exhibitor_product_score" ADD COLUMN "sousSousFamille" TEXT;
