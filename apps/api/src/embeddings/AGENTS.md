# Embeddings Module Guide

## Scope
Extraction, chunking, embedding generation, and metadata persistence.

## Responsibilities
- Extract text from article/PDF/TXT/Markdown/CSV/YouTube transcript.
- Chunk text and generate embeddings.
- Upsert vectors to Pinecone and save chunk metadata in PostgreSQL.
- Support document extraction from both local file paths and S3-backed document locations (`s3://bucket/key`) for PDF and text-based documents (TXT/Markdown/CSV).
- Run ingestion in background mode with explicit item processing lifecycle states.
- Enqueue ingestion via Bull queue (`embeddings` queue) with two explicit job types:
  - `PROCESS_YOUTUBE_TRANSCRIPT` for YouTube resources
  - `PROCESS_RESOURCE_INGEST` for non-video resources (article/document)
- Keep transcript/embedding work out of request handlers; queue enqueue failure is surfaced as API failure (no inline fallback mode).
- Queue retry tuning is environment-driven (`TRANSCRIPT_JOB_MAX_ATTEMPTS`, `TRANSCRIPT_JOB_BACKOFF_MS`).
- Enforce strict YouTube transcript flow:
  - validate video existence via YouTube Data API
  - fetch transcript text through SerpApi `youtube_video_transcript` (ASR-first with non-ASR fallback) using `SERPAPI_API_KEY`
  - log raw SerpApi transcript API responses (JSON) per video/type request to aid key-shape debugging and parser validation
  - preserve SerpApi chapter timing metadata from `chapters[]` as `{ chapter, start_ms, end_ms }` in transcript utility results
  - normalize/de-duplicate overlapping snippet windows returned by SerpApi before downstream chunking
  - mark deterministic failure statuses (`failed_invalid_video`, `failed_no_transcript`, `failed_transcript_too_short`, `failed_embedding`).
- Persist transcript-driven study artifacts (`summary_text`, `highlights_json`, `keywords_json`) before marking item ready.
- Preserve meaningful line breaks during transcript/content normalization so markdown/text resources can be rendered in study view.
- Log stage checkpoints (`video_validation_success`, `captions_found`, `transcript_saved`, `summary_generated`, `embeddings_created`).

## Guardrails
- Keep extraction sanitization and failure handling explicit.
- Queue workers must be idempotent per item and safe for retry.
- Retryable transcript network failures should throw and be retried by Bull (bounded by configured attempts/backoff).
- Treat SerpApi network/rate-limit/server faults as retryable queue failures; treat empty/no-result transcript responses as deterministic `failed_no_transcript`.
- Remove stale vectors/metadata before re-ingesting an item.
- For S3-compatible document extraction, require storage endpoint/region/credentials configuration (`SUPABASE_STORAGE_*` or compatible fallback envs).
- Document extraction must stay aligned with upload MIME guardrails (currently PDF/TXT/Markdown/CSV-compatible types, including markdown/csv MIME aliases).
- Never generate synthetic transcript/summary/keywords content; all outputs must originate from extracted transcript text.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

