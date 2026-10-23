-- AlterTable
ALTER TABLE "expo_reco_job" ADD COLUMN "sfSyncStatus" TEXT,
ADD COLUMN "sfSyncMessage" TEXT,
ADD COLUMN "sfSyncStartedAt" TIMESTAMP(3),
ADD COLUMN "sfSyncFinishedAt" TIMESTAMP(3),
ADD COLUMN "sfTasksCreated" INTEGER,
ADD COLUMN "sfTasksUpdated" INTEGER,
ADD COLUMN "sfTasksSkipped" INTEGER;
