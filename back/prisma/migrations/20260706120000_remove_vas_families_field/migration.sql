-- Drop `ExpoSession.vasFamilies` (`vas_families`): the field never carried a useful
-- per-salon signal. Across every session (SILMO, RETROMOBILE, SIAL), it was either
-- left empty or set to the same universal Comexposium constant
-- ['BUSINESS','VISIBILITE','EXPERIENCE'] — a company-wide catalog taxonomy that is
-- already hardcoded as fixed bullet text in `back/prompts/system.md` regardless of
-- this field's content. See the companion migration
-- `20260706120001_cleanup_familles_vas_prompt_placeholder` for the matching cleanup
-- of the `{salon.familles_vas}` placeholder still present in already-seeded prompts.

-- AlterTable
ALTER TABLE "expo_session" DROP COLUMN "vas_families";
