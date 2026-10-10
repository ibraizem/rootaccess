-- RAG corpus privé : tables `corpora`, `corpus_documents`, `corpus_chunks`.
--
-- Requiert l'extension `vector` (pgvector). Si l'extension n'est pas installée
-- sur le cluster Postgres, cette migration échouera — installer via :
--     apt-get install postgresql-XX-pgvector
-- ou compiler depuis https://github.com/pgvector/pgvector.
--
-- Pipeline d'ingestion :
--   1. POST /v1/corpus/:id/documents → upload PDF/MD/text.
--   2. Extraction texte (lopdf pour PDFs, raw pour MD/text).
--   3. Chunking : ~512 tokens, overlap ~64. Stocké dans `corpus_chunks`.
--   4. Embedding : Engine::embed → vector(384). Truncate/pad si dim ≠ 384.
--   5. Index HNSW pour cosine similarity.
--
-- Pipeline de search hybride (deep_research) :
--   1. pgvector cosine top-K sur corpus_chunks.embedding.
--   2. Meili BM25 top-K via index Meili `corpus_chunks` (optionnel).
--   3. Fusion RRF (Reciprocal Rank Fusion) côté Rust.
--   4. Sources retournées avec `source: "private"` pour distinction visuelle UI.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS corpora (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id    UUID NOT NULL,
    name             TEXT NOT NULL,
    description      TEXT,
    embedding_model  TEXT NOT NULL DEFAULT 'local-engine-384',
    embedding_dim    INTEGER NOT NULL DEFAULT 384,
    document_count   INTEGER NOT NULL DEFAULT 0,
    chunk_count      INTEGER NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (owner_user_id, name)
);
CREATE INDEX IF NOT EXISTS idx_corpora_owner ON corpora(owner_user_id);

CREATE TABLE IF NOT EXISTS corpus_documents (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    corpus_id       UUID NOT NULL REFERENCES corpora(id) ON DELETE CASCADE,
    filename        TEXT NOT NULL,
    mime_type       TEXT NOT NULL,
    content_hash    TEXT NOT NULL,
    content_text    TEXT NOT NULL,
    token_count     INTEGER,
    status          TEXT NOT NULL DEFAULT 'ready',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (corpus_id, content_hash)
);
CREATE INDEX IF NOT EXISTS idx_documents_corpus ON corpus_documents(corpus_id);

CREATE TABLE IF NOT EXISTS corpus_chunks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id     UUID NOT NULL REFERENCES corpus_documents(id) ON DELETE CASCADE,
    corpus_id       UUID NOT NULL REFERENCES corpora(id) ON DELETE CASCADE,
    chunk_index     INTEGER NOT NULL,
    content         TEXT NOT NULL,
    embedding       vector(384),
    char_start      INTEGER,
    char_end        INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_chunks_corpus_doc ON corpus_chunks(corpus_id, document_id);
-- Index HNSW pour cosine similarity. Requiert pgvector ≥ 0.5.
CREATE INDEX IF NOT EXISTS idx_chunks_embedding ON corpus_chunks
    USING hnsw (embedding vector_cosine_ops);
-- Index GIN pour fallback BM25 (utilisé quand Meili n'est pas dispo).
CREATE INDEX IF NOT EXISTS idx_chunks_content_fts ON corpus_chunks
    USING gin(to_tsvector('simple', content));

COMMENT ON TABLE corpora IS 'Collections RAG privées : chaque corpus a un owner + un embedder fixe.';
COMMENT ON TABLE corpus_chunks IS 'Chunks vectorisés (~512 tok, 64 overlap). Index HNSW + GIN.';
