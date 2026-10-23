-- AlterTable
ALTER TABLE "expo_klipso_basket_export" ADD COLUMN "commercial_action_plan_id" TEXT;

-- CreateIndex
CREATE INDEX "expo_klipso_basket_export_commercial_action_plan_id_idx" ON "expo_klipso_basket_export"("commercial_action_plan_id");

-- AddForeignKey
ALTER TABLE "expo_klipso_basket_export" ADD CONSTRAINT "expo_klipso_basket_export_commercial_action_plan_id_fkey" FOREIGN KEY ("commercial_action_plan_id") REFERENCES "expo_commercial_action_plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
