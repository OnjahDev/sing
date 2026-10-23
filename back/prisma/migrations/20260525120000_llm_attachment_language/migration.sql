-- CreateEnum
CREATE TYPE "LlmAttachmentLanguage" AS ENUM ('FR', 'EN');

-- AlterTable
ALTER TABLE "expo_llm_attachment" ADD COLUMN "language" "LlmAttachmentLanguage" NOT NULL DEFAULT 'FR';
