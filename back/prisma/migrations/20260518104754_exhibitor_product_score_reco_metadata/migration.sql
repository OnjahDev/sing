/*
  Warnings:

  - You are about to drop the column `search_document` on the `expo_product` table. All the data in the column will be lost.
  - Added the required column `codeMarketingEnriched` to the `expo_exhibitor_product_score` table without a default value. This is not possible if the table is not empty.
  - Added the required column `logic` to the `expo_exhibitor_product_score` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "expo_exhibitor_search_document_idx";

-- DropIndex
DROP INDEX "expo_product_search_document_idx";

-- AlterTable
ALTER TABLE "expo_exhibitor" ALTER COLUMN "implantationSectors" DROP DEFAULT;

-- AlterTable
ALTER TABLE "expo_exhibitor_prio" ALTER COLUMN "caNonVasPrevious" DROP DEFAULT;

-- AlterTable
ALTER TABLE "expo_exhibitor_product_score" ADD COLUMN     "codeMarketingEnriched" TEXT NOT NULL,
ADD COLUMN     "frequency" DOUBLE PRECISION,
ADD COLUMN     "logic" TEXT NOT NULL,
ADD COLUMN     "recency" INTEGER;

-- AlterTable
ALTER TABLE "expo_product" DROP COLUMN "search_document";

-- RenameIndex
ALTER INDEX "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTier_f" RENAME TO "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTi_key";

-- RenameIndex
ALTER INDEX "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTier_i" RENAME TO "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTi_idx";

-- RenameIndex
ALTER INDEX "expo_vas_budget_tier_product_rollup_dataLakeSession_budgetTier_" RENAME TO "expo_vas_budget_tier_product_rollup_dataLakeSession_budgetT_idx";

-- RenameIndex
ALTER INDEX "expo_vas_budget_tier_product_rollup_dataLakeSession_catalogProd" RENAME TO "expo_vas_budget_tier_product_rollup_dataLakeSession_catalog_idx";

-- RenameIndex
ALTER INDEX "expo_vas_budget_tier_product_rollup_dataLakeSession_marketingCo" RENAME TO "expo_vas_budget_tier_product_rollup_dataLakeSession_marketi_idx";
