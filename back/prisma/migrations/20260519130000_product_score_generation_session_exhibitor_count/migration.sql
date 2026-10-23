-- AlterTable
ALTER TABLE "expo_product_score_generation" ADD COLUMN "dataLakeSession" TEXT NOT NULL DEFAULT '';
ALTER TABLE "expo_product_score_generation" ADD COLUMN "exhibitorCount" INTEGER NOT NULL DEFAULT 0;
