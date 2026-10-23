-- CreateTable
CREATE TABLE "expo_exhibitor_prio" (
    "id" TEXT NOT NULL,
    "dataLakeSession" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "exhibitorId" TEXT,
    "rank" INTEGER NOT NULL,
    "quartileCaNonVas" TEXT NOT NULL,
    "missingVasPotential" DECIMAL(18,4) NOT NULL,
    "caVas25" DECIMAL(18,4) NOT NULL,
    "caVas26" DECIMAL(18,4) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_exhibitor_prio_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expo_exhibitor_prio_dataLakeSession_companyName_key" ON "expo_exhibitor_prio"("dataLakeSession", "companyName");

-- CreateIndex
CREATE INDEX "expo_exhibitor_prio_dataLakeSession_exhibitorId_idx" ON "expo_exhibitor_prio"("dataLakeSession", "exhibitorId");

-- AddForeignKey
ALTER TABLE "expo_exhibitor_prio" ADD CONSTRAINT "expo_exhibitor_prio_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
