-- CreateTable
CREATE TABLE "expo_salesperson" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_salesperson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expo_salesperson_email_key" ON "expo_salesperson"("email");

-- AlterTable
ALTER TABLE "expo_exhibitor" ADD COLUMN "salespersonId" TEXT;

-- CreateIndex
CREATE INDEX "expo_exhibitor_salespersonId_idx" ON "expo_exhibitor"("salespersonId");

-- AddForeignKey
ALTER TABLE "expo_exhibitor" ADD CONSTRAINT "expo_exhibitor_salespersonId_fkey" FOREIGN KEY ("salespersonId") REFERENCES "expo_salesperson"("id") ON DELETE SET NULL ON UPDATE CASCADE;
