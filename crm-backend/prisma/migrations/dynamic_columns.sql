-- Table pour stocker les colonnes SQL dynamiques créées
-- SOLUTION RADICALE : transformer custom_fields en colonnes SQL natives

CREATE TABLE IF NOT EXISTS "dynamic_columns" (
  "id" TEXT NOT NULL,
  "column_name" TEXT NOT NULL,
  "column_type" TEXT NOT NULL DEFAULT 'string',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "usage_count" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  
  CONSTRAINT "dynamic_columns_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "dynamic_columns_column_name_idx" ON "dynamic_columns"("column_name");
CREATE INDEX IF NOT EXISTS "dynamic_columns_usage_count_idx" ON "dynamic_columns"("usage_count" DESC);

-- Trigger pour maintenir le compteur d'utilisation automatiquement
CREATE OR REPLACE FUNCTION update_dynamic_column_usage()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE "dynamic_columns" 
  SET "usage_count" = "usage_count" + 1 
  WHERE "column_name" = NEW.column_name;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Commentaire pour documentation
COMMENT ON TABLE "dynamic_columns" IS 'Stocke les colonnes SQL dynamiques créées à partir des custom_fields';
COMMENT ON COLUMN "dynamic_columns"."column_name" IS 'Nom de la colonne SQL créée dynamiquement';
COMMENT ON COLUMN "dynamic_columns"."column_type" IS 'Type SQL de la colonne (string, number, boolean)';
COMMENT ON COLUMN "dynamic_columns"."usage_count" IS 'Nombre de fois que cette colonne est utilisée dans les mappings';
COMMENT ON COLUMN "dynamic_columns"."is_active" IS 'Indique si la colonne est active pour le filtrage/tri';
