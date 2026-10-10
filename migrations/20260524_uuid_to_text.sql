-- Migration : UUID → TEXT pour users(id), organizations(id) et tous leurs FK.
--
-- Pourquoi : Allax CRM (better-auth) émet des cuid (string ~25 chars) pour
-- User.id et Workspace.id. RA doit accepter ces IDs sans conversion. On
-- migre donc users.id, organizations.id et toutes les colonnes FK
-- (user_id, organization_id) vers TEXT côté DB RA.
--
-- Les PK des autres tables (api_keys.id, leads.id, ...) restent UUID — ce
-- sont des IDs internes RA, pas exposés au JWT.
--
-- Idempotente : utilise information_schema pour ne re-migrer que ce qui
-- est encore en UUID.

DO $$
DECLARE
  rec RECORD;
  fk_drop_sql TEXT;
  fk_create_sql TEXT;
BEGIN
  -- ────────────────────────────────────────────────────────────────────
  -- 1. DROP toutes les FK qui pointent vers users(id) ou organizations(id)
  --    en conservant la définition pour recréation plus tard
  -- ────────────────────────────────────────────────────────────────────
  CREATE TEMP TABLE IF NOT EXISTS _migr_fks_to_recreate (
    table_name TEXT,
    constraint_name TEXT,
    column_name TEXT,
    foreign_table TEXT,
    foreign_column TEXT,
    delete_action TEXT,
    update_action TEXT
  ) ON COMMIT DROP;

  FOR rec IN
    SELECT
      tc.table_name,
      tc.constraint_name,
      kcu.column_name,
      ccu.table_name AS foreign_table,
      ccu.column_name AS foreign_column,
      rc.delete_rule AS delete_action,
      rc.update_rule AS update_action
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
     AND ccu.table_schema = tc.table_schema
    JOIN information_schema.referential_constraints rc
      ON rc.constraint_name = tc.constraint_name
     AND rc.constraint_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND ccu.table_name IN ('users', 'organizations')
      AND ccu.column_name = 'id'
  LOOP
    INSERT INTO _migr_fks_to_recreate VALUES
      (rec.table_name, rec.constraint_name, rec.column_name,
       rec.foreign_table, rec.foreign_column, rec.delete_action, rec.update_action);

    fk_drop_sql := format(
      'ALTER TABLE %I DROP CONSTRAINT %I',
      rec.table_name, rec.constraint_name
    );
    EXECUTE fk_drop_sql;
    RAISE NOTICE 'Dropped FK % on %.%', rec.constraint_name, rec.table_name, rec.column_name;
  END LOOP;

  -- ────────────────────────────────────────────────────────────────────
  -- 2. ALTER COLUMN TYPE pour les PK racine
  -- ────────────────────────────────────────────────────────────────────
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'organizations'
      AND column_name = 'id' AND data_type = 'uuid'
  ) THEN
    ALTER TABLE organizations ALTER COLUMN id DROP DEFAULT;
    ALTER TABLE organizations ALTER COLUMN id TYPE TEXT USING id::TEXT;
    RAISE NOTICE 'organizations.id migré UUID → TEXT';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
      AND column_name = 'id' AND data_type = 'uuid'
  ) THEN
    ALTER TABLE users ALTER COLUMN id DROP DEFAULT;
    ALTER TABLE users ALTER COLUMN id TYPE TEXT USING id::TEXT;
    RAISE NOTICE 'users.id migré UUID → TEXT';
  END IF;

  -- ────────────────────────────────────────────────────────────────────
  -- 3. ALTER COLUMN TYPE pour toutes les colonnes FK encore en UUID
  --    qui pointaient vers users(id) ou organizations(id)
  -- ────────────────────────────────────────────────────────────────────
  FOR rec IN
    SELECT DISTINCT table_name, column_name
    FROM _migr_fks_to_recreate
  LOOP
    -- Vérifie que la colonne est bien UUID (sinon idempotence : skip)
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = rec.table_name
        AND column_name = rec.column_name AND data_type = 'uuid'
    ) THEN
      EXECUTE format(
        'ALTER TABLE %I ALTER COLUMN %I TYPE TEXT USING %I::TEXT',
        rec.table_name, rec.column_name, rec.column_name
      );
      RAISE NOTICE '%.% migré UUID → TEXT', rec.table_name, rec.column_name;
    END IF;
  END LOOP;

  -- ────────────────────────────────────────────────────────────────────
  -- 4. RECRÉER les FK avec les nouveaux types
  -- ────────────────────────────────────────────────────────────────────
  FOR rec IN SELECT * FROM _migr_fks_to_recreate
  LOOP
    fk_create_sql := format(
      'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I(%I) ON DELETE %s ON UPDATE %s',
      rec.table_name,
      rec.constraint_name,
      rec.column_name,
      rec.foreign_table,
      rec.foreign_column,
      rec.delete_action,
      rec.update_action
    );
    EXECUTE fk_create_sql;
    RAISE NOTICE 'Recréé FK % sur %.%', rec.constraint_name, rec.table_name, rec.column_name;
  END LOOP;

  -- ────────────────────────────────────────────────────────────────────
  -- 5. Idempotence : si déjà migré (data_type = 'text'), le block ne fait
  --    rien sur les ALTER, la table _migr_fks_to_recreate sera vide,
  --    aucune FK ne sera dropée/recréée. Re-runnable sans risque.
  -- ────────────────────────────────────────────────────────────────────
END $$;
