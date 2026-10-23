-- Prompts scopés par session (multi-tenant v2).

ALTER TABLE "expo_prompt" ADD COLUMN "session_id" TEXT;

UPDATE "expo_prompt"
SET "session_id" = 'silmo-paris-2026'
WHERE "session_id" IS NULL;

ALTER TABLE "expo_prompt"
ADD CONSTRAINT "expo_prompt_session_id_fkey"
FOREIGN KEY ("session_id") REFERENCES "expo_session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expo_prompt" ALTER COLUMN "session_id" SET NOT NULL;

DROP INDEX IF EXISTS "expo_prompt_type_idx";
CREATE INDEX "expo_prompt_session_id_type_idx" ON "expo_prompt"("session_id", "type");

-- Réglages actifs par session (clés préfixées par slug session).
INSERT INTO "expo_setting" ("key", "value", "updatedAt")
SELECT
  'silmo-paris-2026:' || s."key",
  s."value",
  s."updatedAt"
FROM "expo_setting" AS s
WHERE s."key" IN (
  'activeSystemPromptId',
  'activeUserBrief1PromptId',
  'activeUserBrief2PromptId',
  'activeUserPitchPromptId'
)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "expo_setting" ("key", "value", "updatedAt")
SELECT
  'silmo-paris-2025:' || s."key",
  s."value",
  s."updatedAt"
FROM "expo_setting" AS s
WHERE s."key" IN (
  'activeSystemPromptId',
  'activeUserBrief1PromptId',
  'activeUserBrief2PromptId',
  'activeUserPitchPromptId'
)
AND EXISTS (SELECT 1 FROM "expo_session" WHERE "id" = 'silmo-paris-2025')
ON CONFLICT ("key") DO NOTHING;
