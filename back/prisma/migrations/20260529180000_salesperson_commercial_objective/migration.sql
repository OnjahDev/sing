-- CreateTable
CREATE TABLE "expo_salesperson_commercial_objective" (
    "session" TEXT NOT NULL,
    "salespersonId" TEXT NOT NULL,
    "revenueTargetHt" DECIMAL(18,4) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_salesperson_commercial_objective_pkey" PRIMARY KEY ("session","salespersonId")
);

-- CreateIndex
CREATE INDEX "expo_salesperson_commercial_objective_salespersonId_idx" ON "expo_salesperson_commercial_objective"("salespersonId");

-- AddForeignKey
ALTER TABLE "expo_salesperson_commercial_objective" ADD CONSTRAINT "expo_salesperson_commercial_objective_salespersonId_fkey" FOREIGN KEY ("salespersonId") REFERENCES "expo_salesperson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
