-- CreateEnum
CREATE TYPE "ExhibitorFidelity" AS ENUM ('ULTRA_LOYAL', 'NEW', 'LOYAL_FORMER_EXHIBITOR', 'CHURNED');

-- CreateEnum
CREATE TYPE "ExhibitorImplantationSector" AS ENUM (
  'DIVERS_OPTICS_H6',
  'STORES_OPTICS_CONNECTED',
  'POS_EQUIPMENT_CONNECTED',
  'FABRICATION_FRAMES_ABFAB',
  'FABRICATION_LENSES_ABFAB',
  'TOOLING_OPTICIAN',
  'FRAMES_LICENSE_FASHION',
  'FRAMES_SPORT',
  'FRAMES_OEM',
  'FRAMES_LINE_5',
  'FRAMES_FASHION_DESIGN',
  'FRAMES_ARTISAN',
  'FRAMES_LUXURY',
  'FRAMES_NICHE_DESIGN',
  'STARTUP',
  'LENSES_H7',
  'LENSES_H6'
);

-- CreateEnum
CREATE TYPE "ExhibitorActivityCategory" AS ENUM (
  'REFERENCE_NETWORKS',
  'POINT_OF_SALE_EQUIPMENT',
  'INSTRUMENTS_RETAIL_ACCESSORIES',
  'FRAMES_CATEGORY',
  'MANUFACTURING_COMPONENTS',
  'OPTICIAN_TOOLING',
  'PROFESSIONAL_ORGANIZATIONS',
  'OPTICIAN_SERVICES',
  'LENSES_CATEGORY'
);

-- CreateEnum
CREATE TYPE "ExhibitorActivityDomain" AS ENUM (
  'REFERENCE_NETWORKS_DOMAIN',
  'POINT_OF_SALE_EQUIPMENT_DOMAIN',
  'INSTRUMENTS_PUBLIC_RETAIL',
  'FRAMES_DOMAIN',
  'MANUFACTURING_COMPONENTS_DOMAIN',
  'OPTICIAN_TOOLING_DOMAIN',
  'PROFESSIONAL_ORGANIZATIONS_DOMAIN',
  'OPTICIAN_SERVICES_DOMAIN',
  'LENSES_DOMAIN'
);

-- CreateTable
CREATE TABLE "expo_exhibitor" (
  "id" TEXT NOT NULL,
  "companyName" TEXT NOT NULL,
  "fidelity" "ExhibitorFidelity" NOT NULL,
  "salesRepEmail" TEXT,
  "salesRepName" TEXT,
  "registrationDate" TIMESTAMP(3),
  "implantationSectors" "ExhibitorImplantationSector"[] NOT NULL DEFAULT ARRAY[]::"ExhibitorImplantationSector"[],
  "activityCategory" "ExhibitorActivityCategory",
  "activityDomain" "ExhibitorActivityDomain",
  "search_document" tsvector,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "expo_exhibitor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expo_exhibitor_search_document_idx" ON "expo_exhibitor" USING GIN ("search_document");
