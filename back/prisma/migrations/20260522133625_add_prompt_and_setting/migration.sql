-- CreateEnum
CREATE TYPE "PromptType" AS ENUM ('SYSTEM', 'USER');

-- AlterTable
ALTER TABLE "expo_exhibitor_prio" ALTER COLUMN "caHorsVas" DROP DEFAULT,
ALTER COLUMN "caVas" DROP DEFAULT,
ALTER COLUMN "surfaceStandNu" DROP DEFAULT,
ALTER COLUMN "surfaceStandNuPrec" DROP DEFAULT,
ALTER COLUMN "caHorsVasPrec" DROP DEFAULT,
ALTER COLUMN "caVasPrec" DROP DEFAULT,
ALTER COLUMN "potentielVas" DROP DEFAULT,
ALTER COLUMN "incrementVas" DROP DEFAULT;

-- AlterTable
ALTER TABLE "expo_product_score_generation" ALTER COLUMN "dataLakeSession" DROP DEFAULT,
ALTER COLUMN "exhibitorCount" DROP DEFAULT;

-- CreateTable
CREATE TABLE "expo_prompt" (
    "id" TEXT NOT NULL,
    "type" "PromptType" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "content" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_prompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "expo_prompt_type_idx" ON "expo_prompt"("type");
