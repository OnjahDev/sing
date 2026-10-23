-- CreateTable
CREATE TABLE "expo_vas_budget_tier_product_rollup" (
    "id" TEXT NOT NULL,
    "dataLakeSession" TEXT NOT NULL,
    "budgetTier" TEXT NOT NULL,
    "fidelityLabel" TEXT NOT NULL,
    "marketingCode" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "buyerExhibitorCount" INTEGER NOT NULL,
    "vasRevenueHt" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_vas_budget_tier_product_rollup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_vas_budget_tier_fidelity_stat" (
    "id" TEXT NOT NULL,
    "dataLakeSession" TEXT NOT NULL,
    "budgetTier" TEXT NOT NULL,
    "fidelityLabel" TEXT NOT NULL,
    "exhibitorCount" INTEGER NOT NULL,
    "avgTotalRevenue" DECIMAL(18,4) NOT NULL,
    "avgNonVasRevenue" DECIMAL(18,4) NOT NULL,
    "avgVasRevenue" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_vas_budget_tier_fidelity_stat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expo_vas_budget_tier_product_rollup_dataLakeSession_budgetTier_idx" ON "expo_vas_budget_tier_product_rollup"("dataLakeSession", "budgetTier");

-- CreateIndex
CREATE INDEX "expo_vas_budget_tier_product_rollup_dataLakeSession_marketingCode_idx" ON "expo_vas_budget_tier_product_rollup"("dataLakeSession", "marketingCode");

-- CreateIndex
CREATE INDEX "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTier_idx" ON "expo_vas_budget_tier_fidelity_stat"("dataLakeSession", "budgetTier");

-- CreateIndex
CREATE UNIQUE INDEX "expo_vas_budget_tier_fidelity_stat_dataLakeSession_budgetTier_fidelityLabel_key" ON "expo_vas_budget_tier_fidelity_stat"("dataLakeSession", "budgetTier", "fidelityLabel");
