-- CreateTable
CREATE TABLE "expo_exhibitor_product_score" (
    "exhibitorId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_exhibitor_product_score_pkey" PRIMARY KEY ("exhibitorId","productId")
);

-- CreateIndex
CREATE INDEX "expo_exhibitor_product_score_exhibitorId_score_productId_idx" ON "expo_exhibitor_product_score"("exhibitorId", "score" DESC, "productId");

-- AddForeignKey
ALTER TABLE "expo_exhibitor_product_score" ADD CONSTRAINT "expo_exhibitor_product_score_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expo_exhibitor_product_score" ADD CONSTRAINT "expo_exhibitor_product_score_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
