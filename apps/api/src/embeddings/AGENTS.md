# Embeddings Module Guide

## Scope
Extraction, chunking, embedding generation, and metadata persistence.

## Responsibilities
- Extract text from article/PDF/YouTube transcript.
- Chunk text and generate embeddings.
- Upsert vectors to Pinecone and save chunk metadata in PostgreSQL.
- Support document extraction from both local file paths and S3-backed document locations (`s3://bucket/key`).

## Guardrails
- Keep extraction sanitization and failure handling explicit.
- Remove stale vectors/metadata before re-ingesting an item.
- For S3-compatible document extraction, require storage endpoint/region/credentials configuration (`SUPABASE_STORAGE_*` or compatible fallback envs).
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

