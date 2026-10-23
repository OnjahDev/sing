CREATE INDEX IF NOT EXISTS "expo_exhibitor_search_document_idx" ON "expo_exhibitor" USING GIN ("search_document");
