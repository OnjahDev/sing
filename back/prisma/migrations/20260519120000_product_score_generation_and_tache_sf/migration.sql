-- ProductScoreGeneration + historisation ExhibitorProductScore + TacheSF

CREATE TABLE "expo_product_score_generation" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recommendationCount" INTEGER NOT NULL,

    CONSTRAINT "expo_product_score_generation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expo_product_score_generation_createdAt_idx" ON "expo_product_score_generation"("createdAt" DESC);

DROP TABLE "expo_exhibitor_product_score";

CREATE TABLE "expo_exhibitor_product_score" (
    "productScoreGenerationId" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "productCode" TEXT NOT NULL,
    "codeMarketingEnriched" TEXT NOT NULL,
    "frequency" DOUBLE PRECISION,
    "recency" INTEGER,
    "logic" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_exhibitor_product_score_pkey" PRIMARY KEY ("productScoreGenerationId","exhibitorId","productId")
);

CREATE INDEX "expo_exhibitor_product_score_productScoreGenerationId_exhib_idx" ON "expo_exhibitor_product_score"("productScoreGenerationId", "exhibitorId", "score" DESC, "productId");

ALTER TABLE "expo_exhibitor_product_score" ADD CONSTRAINT "expo_exhibitor_product_score_productScoreGenerationId_fkey" FOREIGN KEY ("productScoreGenerationId") REFERENCES "expo_product_score_generation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_exhibitor_product_score" ADD CONSTRAINT "expo_exhibitor_product_score_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_exhibitor_product_score" ADD CONSTRAINT "expo_exhibitor_product_score_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "expo_tache_sf" (
    "id" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "sfTaskId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "firstProductScoreGenerationId" TEXT NOT NULL,
    "lastProductScoreGenerationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_tache_sf_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_tache_sf_exhibitorId_key" ON "expo_tache_sf"("exhibitorId");

CREATE UNIQUE INDEX "expo_tache_sf_sfTaskId_key" ON "expo_tache_sf"("sfTaskId");

ALTER TABLE "expo_tache_sf" ADD CONSTRAINT "expo_tache_sf_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_tache_sf" ADD CONSTRAINT "expo_tache_sf_firstProductScoreGenerationId_fkey" FOREIGN KEY ("firstProductScoreGenerationId") REFERENCES "expo_product_score_generation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expo_tache_sf" ADD CONSTRAINT "expo_tache_sf_lastProductScoreGenerationId_fkey" FOREIGN KEY ("lastProductScoreGenerationId") REFERENCES "expo_product_score_generation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
