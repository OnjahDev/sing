-- Owner opportunité SF (réel) + flag régie/agent pour affectation commerciale MVP.
ALTER TABLE "expo_exhibitor"
  ADD COLUMN "opportunity_owner_email" TEXT,
  ADD COLUMN "opportunity_owner_name" TEXT,
  ADD COLUMN "opportunity_owner_sf_user_id" TEXT,
  ADD COLUMN "managed_by_agency" BOOLEAN NOT NULL DEFAULT false;
