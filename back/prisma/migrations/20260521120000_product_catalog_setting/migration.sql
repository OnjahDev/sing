-- CreateTable
CREATE TABLE "expo_product_catalog_setting" (
    "productId" TEXT NOT NULL,
    "availableForAnalysis" BOOLEAN NOT NULL DEFAULT false,
    "availableForSalonPriorities" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_product_catalog_setting_pkey" PRIMARY KEY ("productId")
);

-- AddForeignKey
ALTER TABLE "expo_product_catalog_setting" ADD CONSTRAINT "expo_product_catalog_setting_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
