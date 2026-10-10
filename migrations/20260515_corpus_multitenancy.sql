-- Multi-tenancy organisations sur les corpora RAG.
--
-- Modèle d'accès :
--   - `owner_user_id`        : créateur (toujours set). Seul à pouvoir modify/delete.
--   - `organization_id`      : scope de partage. Set automatiquement depuis le
--                              `Claims.organization_id` au moment de la création.
--   - `visibility` ∈ {private, organization, public} :
--       - private      : visible uniquement par l'owner.
--       - organization : visible + searchable par tous les membres de l'org.
--       - public       : visible par tout utilisateur authentifié.
--
-- Le DROP/UPLOAD reste réservé à l'owner pour V1 (admin-of-org en V2).

ALTER TABLE corpora
    ADD COLUMN IF NOT EXISTS organization_id UUID,
    ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private';

-- Owner_user_id ne devient pas nullable — il reste obligatoire.
-- Le couple (owner_user_id, name) unique reste, mais on assouplit pour permettre
-- aux orgs d'avoir plusieurs corpus du même nom : drop l'unique, recrée plus permissif.
ALTER TABLE corpora DROP CONSTRAINT IF EXISTS corpora_owner_user_id_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS corpora_owner_name_uniq
    ON corpora(owner_user_id, name);

CREATE INDEX IF NOT EXISTS idx_corpora_org_vis
    ON corpora(organization_id, visibility)
    WHERE organization_id IS NOT NULL;

COMMENT ON COLUMN corpora.organization_id IS 'Org snapshot à la création — détermine qui voit ce corpus.';
COMMENT ON COLUMN corpora.visibility IS 'private | organization | public.';
