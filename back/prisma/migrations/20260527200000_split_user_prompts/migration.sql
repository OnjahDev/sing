-- Split PromptType USER → USER_CONTEXT + USER_PITCH
CREATE TYPE "PromptType_new" AS ENUM ('SYSTEM', 'USER_CONTEXT', 'USER_PITCH');

ALTER TABLE "expo_prompt"
  ALTER COLUMN "type" TYPE "PromptType_new"
  USING (
    CASE "type"::text
      WHEN 'USER' THEN 'USER_CONTEXT'::"PromptType_new"
      ELSE "type"::text::"PromptType_new"
    END
  );

DROP TYPE "PromptType";
ALTER TYPE "PromptType_new" RENAME TO "PromptType";

-- ExhibitorBriefSet (briefs 1+2 réutilisables par exposant × locale)
CREATE TABLE "expo_exhibitor_brief_set" (
    "id" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "brief1" TEXT NOT NULL,
    "brief2" TEXT NOT NULL,
    "sourceSystemPromptId" TEXT NOT NULL,
    "sourceUserContextPromptId" TEXT NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_exhibitor_brief_set_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "expo_exhibitor_brief_set_exhibitorId_locale_key"
  ON "expo_exhibitor_brief_set"("exhibitorId", "locale");

CREATE INDEX "expo_exhibitor_brief_set_exhibitorId_idx"
  ON "expo_exhibitor_brief_set"("exhibitorId");

ALTER TABLE "expo_exhibitor_brief_set"
  ADD CONSTRAINT "expo_exhibitor_brief_set_exhibitorId_fkey"
  FOREIGN KEY ("exhibitorId") REFERENCES "expo_exhibitor"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- FK briefSetId sur CommercialActionPlan
ALTER TABLE "expo_commercial_action_plan"
  ADD COLUMN "briefSetId" TEXT;

CREATE INDEX "expo_commercial_action_plan_briefSetId_idx"
  ON "expo_commercial_action_plan"("briefSetId");

ALTER TABLE "expo_commercial_action_plan"
  ADD CONSTRAINT "expo_commercial_action_plan_briefSetId_fkey"
  FOREIGN KEY ("briefSetId") REFERENCES "expo_exhibitor_brief_set"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Migrate settings: activeUserPromptId → activeUserContextPromptId
INSERT INTO "expo_setting" ("key", "value", "updatedAt")
SELECT 'activeUserContextPromptId', s."value", CURRENT_TIMESTAMP
FROM "expo_setting" s
WHERE s."key" = 'activeUserPromptId'
ON CONFLICT ("key") DO NOTHING;

DELETE FROM "expo_setting" WHERE "key" = 'activeUserPromptId';

-- activeUserPitchPromptId sera initialisé par le seed (prompt USER_PITCH par défaut)
