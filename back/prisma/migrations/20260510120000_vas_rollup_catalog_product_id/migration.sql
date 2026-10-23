-- AlterTable
ALTER TABLE "expo_vas_budget_tier_product_rollup" ADD COLUMN "catalogProductId" TEXT;

-- CreateIndex
CREATE INDEX "expo_vas_budget_tier_product_rollup_dataLakeSession_catalogProductId_idx" ON "expo_vas_budget_tier_product_rollup"("dataLakeSession", "catalogProductId");
