-- CreateTable
CREATE TABLE "expo_session_commercial_objective" (
    "session" TEXT NOT NULL,
    "revenueTargetHt" DECIMAL(18,4) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_session_commercial_objective_pkey" PRIMARY KEY ("session")
);

-- Plus d'objectif commercial pilote hardcodé : les objectifs sont posés par
-- session via l'UI/CLI une fois la session créée (`npm run data:create-session`).
