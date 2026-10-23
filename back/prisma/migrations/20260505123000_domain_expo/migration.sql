-- Domaine exposition / catalogue (tables expo_*)

CREATE TYPE "Industry" AS ENUM ('AGRICULTURE', 'EDUCATION', 'TECH', 'HEALTH', 'OTHER');

CREATE TYPE "ProductType" AS ENUM ('STAND', 'SPONSORSHIP', 'SERVICE', 'MEDIA', 'OTHER');

CREATE TYPE "OrderStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TYPE "RecommendationSource" AS ENUM ('RULE_BASED', 'BAYESIAN', 'ML_MODEL');

CREATE TABLE "expo_client" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "industry" "Industry" NOT NULL,
    "size" INTEGER,
    "country" TEXT,
    "city" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_client_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expo_event" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "industry" "Industry" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_event_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_event_slug_key" ON "expo_event"("slug");

CREATE TABLE "expo_product_category" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_product_category_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expo_product" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "descriptionFr" TEXT,
    "descriptionEn" TEXT,
    "familyShort" TEXT,
    "categoryPath" TEXT,
    "basePrice" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "type" "ProductType" NOT NULL DEFAULT 'OTHER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "hiddenInBackOffice" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "categoryId" TEXT,
    "eventId" TEXT NOT NULL,

    CONSTRAINT "expo_product_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_product_eventId_code_key" ON "expo_product"("eventId", "code");

CREATE INDEX "expo_product_eventId_idx" ON "expo_product"("eventId");

CREATE INDEX "expo_product_categoryId_idx" ON "expo_product"("categoryId");

CREATE TABLE "expo_product_image" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "expo_product_image_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_product_image_productId_storageKey_key" ON "expo_product_image"("productId", "storageKey");

CREATE INDEX "expo_product_image_productId_idx" ON "expo_product_image"("productId");

CREATE TABLE "expo_order" (
    "id" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'CONFIRMED',
    "clientId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_order_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expo_order_clientId_idx" ON "expo_order"("clientId");

CREATE INDEX "expo_order_eventId_idx" ON "expo_order"("eventId");

CREATE TABLE "expo_order_item" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "productNameSnapshot" TEXT NOT NULL,
    "productTypeSnapshot" "ProductType" NOT NULL,
    "priceSnapshot" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "expo_order_item_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expo_order_item_productId_idx" ON "expo_order_item"("productId");

CREATE INDEX "expo_order_item_orderId_idx" ON "expo_order_item"("orderId");

CREATE TABLE "expo_recommendation" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "rank" INTEGER,
    "source" "RecommendationSource" NOT NULL,
    "reason" TEXT,
    "batchId" TEXT NOT NULL,
    "exportedToSalesforce" BOOLEAN NOT NULL DEFAULT false,
    "exportedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_recommendation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_recommendation_clientId_productId_eventId_batchId_key" ON "expo_recommendation"("clientId", "productId", "eventId", "batchId");

CREATE INDEX "expo_recommendation_clientId_idx" ON "expo_recommendation"("clientId");

CREATE INDEX "expo_recommendation_eventId_idx" ON "expo_recommendation"("eventId");

CREATE INDEX "expo_recommendation_batchId_idx" ON "expo_recommendation"("batchId");

ALTER TABLE "expo_product_category" ADD CONSTRAINT "expo_product_category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "expo_product_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_product" ADD CONSTRAINT "expo_product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "expo_product_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expo_product" ADD CONSTRAINT "expo_product_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "expo_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_product_image" ADD CONSTRAINT "expo_product_image_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_order" ADD CONSTRAINT "expo_order_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "expo_client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_order" ADD CONSTRAINT "expo_order_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "expo_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_order_item" ADD CONSTRAINT "expo_order_item_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "expo_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_order_item" ADD CONSTRAINT "expo_order_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "expo_recommendation" ADD CONSTRAINT "expo_recommendation_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "expo_client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_recommendation" ADD CONSTRAINT "expo_recommendation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_recommendation" ADD CONSTRAINT "expo_recommendation_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "expo_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
