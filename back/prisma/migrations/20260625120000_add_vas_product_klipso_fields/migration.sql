-- Champs VAS Klipso créés côté Klipso (2026-06) et exposés dans la vue `mvp_ai_vas_produit`
-- pour tous les salons, câblés sur `Product` pour la refonte de la page catalogue VAS :
--   - x_DatelimitecommandeVAS → date_limite_commande_vas (DLC, date)
--   - x_KPIdigitaux           → kpi_digitaux           (texte libre)
--   - x_MargeinterneVAS       → marge_interne_vas      (texte libre)
-- Colonnes nullables : un produit sans valeur Klipso reste NULL (pas de défaut métier).

-- AlterTable
ALTER TABLE "expo_product"
  ADD COLUMN "date_limite_commande_vas" DATE,
  ADD COLUMN "kpi_digitaux" TEXT,
  ADD COLUMN "marge_interne_vas" TEXT;
