-- CreateTable
CREATE TABLE "expo_image" (
    "id" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_product_group" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT,
    "descriptionFr" TEXT,
    "descriptionEn" TEXT,
    "descriptionSource" TEXT,
    "familyShort" TEXT,
    "sousFamille" TEXT,
    "sousSousFamille" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "imageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_product_group_pkey" PRIMARY KEY ("id")
);

-- Migrate product images into shared image pool (reuse existing image row id per storageKey)
INSERT INTO "expo_image" ("id", "storageKey", "createdAt")
SELECT MIN(pi."id"), pi."storageKey", CURRENT_TIMESTAMP
FROM "expo_product_image" pi
GROUP BY pi."storageKey";

-- Add image FK on products
ALTER TABLE "expo_product" ADD COLUMN "imageId" TEXT;
ALTER TABLE "expo_product" ADD COLUMN "productGroupId" TEXT;

UPDATE "expo_product" p
SET "imageId" = (
    SELECT i."id"
    FROM "expo_product_image" pi
    INNER JOIN "expo_image" i ON i."storageKey" = pi."storageKey"
    WHERE pi."productId" = p."id"
    ORDER BY pi."position" ASC
    LIMIT 1
);

-- Drop legacy product-image join table
DROP TABLE "expo_product_image";

-- CreateIndex
CREATE UNIQUE INDEX "expo_image_storageKey_key" ON "expo_image"("storageKey");

CREATE UNIQUE INDEX "expo_product_group_key_key" ON "expo_product_group"("key");

CREATE INDEX "expo_product_imageId_idx" ON "expo_product"("imageId");

CREATE INDEX "expo_product_productGroupId_idx" ON "expo_product"("productGroupId");

-- AddForeignKey
ALTER TABLE "expo_product" ADD CONSTRAINT "expo_product_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "expo_image"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_product" ADD CONSTRAINT "expo_product_productGroupId_fkey" FOREIGN KEY ("productGroupId") REFERENCES "expo_product_group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_product_group" ADD CONSTRAINT "expo_product_group_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "expo_image"("id") ON DELETE SET NULL ON UPDATE CASCADE;
