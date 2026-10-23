-- CreateEnum
CREATE TYPE "TaxonomyDimension" AS ENUM ('IMPLANTATION', 'ACTIVITY_CATEGORY', 'ACTIVITY_DOMAIN');

-- CreateTable
CREATE TABLE "expo_taxonomy_term" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "dimension" "TaxonomyDimension" NOT NULL,
    "code" TEXT NOT NULL,
    "label_fr" TEXT NOT NULL,
    "label_en" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "source" TEXT,
    "needs_review" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_taxonomy_term_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expo_taxonomy_term_session_id_dimension_idx" ON "expo_taxonomy_term"("session_id", "dimension");

-- CreateIndex
CREATE UNIQUE INDEX "expo_taxonomy_term_session_id_dimension_code_key" ON "expo_taxonomy_term"("session_id", "dimension", "code");

-- AddForeignKey
ALTER TABLE "expo_taxonomy_term" ADD CONSTRAINT "expo_taxonomy_term_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Convert exhibitor taxonomy columns from enum to text (repeuplement par réimport)
ALTER TABLE "expo_exhibitor"
  ALTER COLUMN "implantationSectors" DROP DEFAULT,
  ALTER COLUMN "implantationSectors" TYPE TEXT[] USING "implantationSectors"::TEXT[],
  ALTER COLUMN "implantationSectors" SET DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "expo_exhibitor"
  ALTER COLUMN "activityCategory" TYPE TEXT USING "activityCategory"::TEXT;

ALTER TABLE "expo_exhibitor"
  ALTER COLUMN "activityDomain" TYPE TEXT USING "activityDomain"::TEXT;

-- DropEnum
DROP TYPE "ExhibitorImplantationSector";
DROP TYPE "ExhibitorActivityCategory";
DROP TYPE "ExhibitorActivityDomain";
