-- CreateTable
CREATE TABLE "marketing_code_predictions" (
    "product_name" TEXT NOT NULL,
    "marketing_code" TEXT NOT NULL,
    "method" TEXT,
    "vote" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketing_code_predictions_pkey" PRIMARY KEY ("product_name")
);
