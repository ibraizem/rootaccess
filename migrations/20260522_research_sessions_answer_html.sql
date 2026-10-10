-- Migration : ajoute `answer_html` à `research_sessions`.
--
-- La synthèse LLM est persistée à la fois en markdown brut (`answer`) et en
-- HTML inline pré-rendu (`answer_html`) via pulldown-cmark côté backend.
-- Le HTML est servi tel quel aux clients (dashboard) ce qui évite de
-- dupliquer la conversion markdown → HTML côté front et garantit un rendu
-- 1:1 entre l'export et l'affichage.

ALTER TABLE research_sessions
    ADD COLUMN IF NOT EXISTS answer_html TEXT;

COMMENT ON COLUMN research_sessions.answer_html IS 'HTML inline pré-rendu depuis `answer` (markdown) via pulldown-cmark. NULL si synthèse pas encore produite ou pré-migration.';
