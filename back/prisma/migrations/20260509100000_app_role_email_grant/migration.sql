-- CreateEnum
CREATE TYPE "AppRole" AS ENUM ('MANAGER', 'SALES', 'ADMIN');

-- AlterTable
ALTER TABLE "expo_salesperson" ADD COLUMN "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "expo_salesperson_userId_key" ON "expo_salesperson"("userId");

-- AddForeignKey
ALTER TABLE "expo_salesperson" ADD CONSTRAINT "expo_salesperson_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "expo_email_role_grant" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "AppRole" NOT NULL,
    "userId" TEXT,
    "salespersonId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_email_role_grant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expo_email_role_grant_email_key" ON "expo_email_role_grant"("email");

-- CreateIndex
CREATE UNIQUE INDEX "expo_email_role_grant_userId_key" ON "expo_email_role_grant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "expo_email_role_grant_salespersonId_key" ON "expo_email_role_grant"("salespersonId");

-- AddForeignKey
ALTER TABLE "expo_email_role_grant" ADD CONSTRAINT "expo_email_role_grant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expo_email_role_grant" ADD CONSTRAINT "expo_email_role_grant_salespersonId_fkey" FOREIGN KEY ("salespersonId") REFERENCES "expo_salesperson"("id") ON DELETE SET NULL ON UPDATE CASCADE;
