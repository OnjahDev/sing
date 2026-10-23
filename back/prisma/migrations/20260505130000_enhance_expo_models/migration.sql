/*
  Warnings:

  - A unique constraint covering the columns `[orderId,productId]` on the table `expo_order_item` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `updatedAt` to the `expo_event` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `expo_order` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `expo_order_item` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `expo_recommendation` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "expo_event" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "expo_order" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "expo_order_item" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "expo_recommendation" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "expo_order_item_orderId_productId_key" ON "expo_order_item"("orderId", "productId");
