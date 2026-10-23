-- Panier de recommandation et plans d'action commerciale

CREATE TABLE "expo_recommendation_cart" (
    "id" TEXT NOT NULL,
    "salespersonId" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_recommendation_cart_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_recommendation_cart_salespersonId_exhibitorId_key" ON "expo_recommendation_cart"("salespersonId", "exhibitorId");

CREATE INDEX "expo_recommendation_cart_exhibitorId_idx" ON "expo_recommendation_cart"("exhibitorId");

CREATE TABLE "expo_recommendation_cart_item" (
    "id" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_recommendation_cart_item_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_recommendation_cart_item_cartId_productId_key" ON "expo_recommendation_cart_item"("cartId", "productId");

CREATE TABLE "expo_commercial_action_plan" (
    "id" TEXT NOT NULL,
    "salespersonId" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_commercial_action_plan_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expo_commercial_action_plan_exhibitorId_salespersonId_creat_idx" ON "expo_commercial_action_plan"("exhibitorId", "salespersonId", "createdAt" DESC);

CREATE TABLE "expo_commercial_action_plan_product" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "nameFr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,

    CONSTRAINT "expo_commercial_action_plan_product_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "expo_commercial_action_plan_product_planId_idx" ON "expo_commercial_action_plan_product"("planId");

ALTER TABLE "expo_recommendation_cart" ADD CONSTRAINT "expo_recommendation_cart_salespersonId_fkey" FOREIGN KEY ("salespersonId") REFERENCES "expo_salesperson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_recommendation_cart" ADD CONSTRAINT "expo_recommendation_cart_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_recommendation_cart_item" ADD CONSTRAINT "expo_recommendation_cart_item_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "expo_recommendation_cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_recommendation_cart_item" ADD CONSTRAINT "expo_recommendation_cart_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_commercial_action_plan" ADD CONSTRAINT "expo_commercial_action_plan_salespersonId_fkey" FOREIGN KEY ("salespersonId") REFERENCES "expo_salesperson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_commercial_action_plan" ADD CONSTRAINT "expo_commercial_action_plan_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_commercial_action_plan_product" ADD CONSTRAINT "expo_commercial_action_plan_product_planId_fkey" FOREIGN KEY ("planId") REFERENCES "expo_commercial_action_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_commercial_action_plan_product" ADD CONSTRAINT "expo_commercial_action_plan_product_productId_fkey" FOREIGN KEY ("productId") REFERENCES "expo_product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
