-- pgvector must exist before `db:push` creates the embedding column/index.
create extension if not exists vector;
