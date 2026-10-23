-- Klipso export : champs session/exposant + historique des exports panier.

CREATE TYPE "KlipsoBasketExportStatus" AS ENUM ('SUCCESS', 'FAILED', 'SKIPPED');

ALTER TABLE "expo_session"
  ADD COLUMN "klipso_instance" TEXT,
  ADD COLUMN "gaia_event_id" TEXT;

ALTER TABLE "expo_exhibitor"
  ADD COLUMN "klipso_societe_id" TEXT,
  ADD COLUMN "klipso_individu_id" TEXT;

CREATE TABLE "expo_klipso_basket_export" (
  "id" TEXT NOT NULL,
  "session_id" TEXT,
  "exhibitor_id" TEXT,
  "salesperson_id" TEXT,
  "cart_id" TEXT,
  "status" "KlipsoBasketExportStatus" NOT NULL,
  "lines" JSONB NOT NULL,
  "id_societe_fact" TEXT,
  "id_individu" TEXT,
  "id_dossier_exp" TEXT,
  "gaia_panier_id" TEXT,
  "no_panier" TEXT,
  "etat" TEXT,
  "simulated" BOOLEAN NOT NULL DEFAULT false,
  "content_hash" TEXT NOT NULL,
  "total_amount" DECIMAL(18,4),
  "currency" TEXT,
  "request_payload" JSONB,
  "response_payload" JSONB,
  "error_message" TEXT,
  "exported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "superseded_by_export_id" TEXT,

  CONSTRAINT "expo_klipso_basket_export_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expo_klipso_basket_export_session_id_exhibitor_id_salesperson__idx"
  ON "expo_klipso_basket_export"("session_id", "exhibitor_id", "salesperson_id", "exported_at" DESC);
CREATE INDEX "expo_klipso_basket_export_cart_id_idx" ON "expo_klipso_basket_export"("cart_id");
CREATE INDEX "expo_klipso_basket_export_gaia_panier_id_idx" ON "expo_klipso_basket_export"("gaia_panier_id");

ALTER TABLE "expo_klipso_basket_export"
  ADD CONSTRAINT "expo_klipso_basket_export_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_klipso_basket_export"
  ADD CONSTRAINT "expo_klipso_basket_export_exhibitor_id_fkey"
  FOREIGN KEY ("exhibitor_id") REFERENCES "expo_exhibitor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_klipso_basket_export"
  ADD CONSTRAINT "expo_klipso_basket_export_salesperson_id_fkey"
  FOREIGN KEY ("salesperson_id") REFERENCES "expo_salesperson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_klipso_basket_export"
  ADD CONSTRAINT "expo_klipso_basket_export_cart_id_fkey"
  FOREIGN KEY ("cart_id") REFERENCES "expo_recommendation_cart"("id") ON DELETE SET NULL ON UPDATE CASCADE;
