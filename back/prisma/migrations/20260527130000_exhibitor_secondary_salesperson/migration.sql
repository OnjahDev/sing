-- Commercial secondaire SF : portefeuille app = primary OU secondary.
ALTER TABLE "expo_exhibitor"
  ADD COLUMN "secondarySalespersonId" TEXT;

CREATE INDEX "expo_exhibitor_secondarySalespersonId_idx" ON "expo_exhibitor"("secondarySalespersonId");

ALTER TABLE "expo_exhibitor"
  ADD CONSTRAINT "expo_exhibitor_secondarySalespersonId_fkey"
  FOREIGN KEY ("secondarySalespersonId") REFERENCES "expo_salesperson"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
