-- CreateTable
CREATE TABLE "expo_llm_attachment" (
    "id" TEXT NOT NULL,
    "mistralFileId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimetype" TEXT,
    "bytes" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "ocrMarkdown" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_llm_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expo_llm_attachment_mistralFileId_key" ON "expo_llm_attachment"("mistralFileId");
