-- Split PromptType USER_CONTEXT → USER_BRIEF1 + USER_BRIEF2
CREATE TYPE "PromptType_new" AS ENUM ('SYSTEM', 'USER_BRIEF1', 'USER_BRIEF2', 'USER_PITCH');

ALTER TABLE "expo_prompt"
  ALTER COLUMN "type" TYPE "PromptType_new"
  USING (
    CASE "type"::text
      WHEN 'USER_CONTEXT' THEN 'USER_BRIEF1'::"PromptType_new"
      ELSE "type"::text::"PromptType_new"
    END
  );

DROP TYPE "PromptType";
ALTER TYPE "PromptType_new" RENAME TO "PromptType";

-- ExhibitorBriefSet: split sourceUserContextPromptId into brief1/brief2 sources
ALTER TABLE "expo_exhibitor_brief_set"
  ADD COLUMN "sourceUserBrief1PromptId" TEXT,
  ADD COLUMN "sourceUserBrief2PromptId" TEXT;

UPDATE "expo_exhibitor_brief_set"
SET
  "sourceUserBrief1PromptId" = "sourceUserContextPromptId",
  "sourceUserBrief2PromptId" = "sourceUserContextPromptId"
WHERE "sourceUserContextPromptId" IS NOT NULL;

ALTER TABLE "expo_exhibitor_brief_set"
  ALTER COLUMN "sourceUserBrief1PromptId" SET NOT NULL,
  ALTER COLUMN "sourceUserBrief2PromptId" SET NOT NULL;

ALTER TABLE "expo_exhibitor_brief_set"
  DROP COLUMN "sourceUserContextPromptId";

-- Settings: activeUserContextPromptId → activeUserBrief1PromptId + activeUserBrief2PromptId
INSERT INTO "expo_setting" ("key", "value", "updatedAt")
SELECT 'activeUserBrief1PromptId', s."value", CURRENT_TIMESTAMP
FROM "expo_setting" s
WHERE s."key" = 'activeUserContextPromptId'
ON CONFLICT ("key") DO NOTHING;

DELETE FROM "expo_setting" WHERE "key" = 'activeUserContextPromptId';
