-- Aligne le nom de l'index composite de `expo_klipso_basket_export` sur celui
-- attendu par Prisma. La migration `20260625103000_klipso_basket_export` le crée
-- sous un littéral de 66 caractères que PostgreSQL tronque à 63
-- (`…_salesperson__`), alors que le schéma attend `…_salespers_idx` : sans ce
-- renommage, chaque `migrate dev` régénère un RENAME INDEX (drift permanent
-- propre à cette branche, à ne pas confondre avec le drift hérité du dépôt).
--
-- Conditionnel : rien à renommer sur une base où l'index porte déjà le bon nom.
-- SQL curaté à la main (pas la sortie brute de `migrate dev`).

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'i'
      AND c.relname = 'expo_klipso_basket_export_session_id_exhibitor_id_salesperson__'
  ) THEN
    ALTER INDEX "expo_klipso_basket_export_session_id_exhibitor_id_salesperson__"
      RENAME TO "expo_klipso_basket_export_session_id_exhibitor_id_salespers_idx";
  END IF;
END $$;
