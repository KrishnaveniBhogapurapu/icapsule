# Items Module Guide

## Scope
Capsule item management, storage URL signing, and ingestion trigger.

## Responsibilities
- Add/list/remove items under a capsule.
- Generate signed upload URLs for document ingestion workflow (Supabase Storage S3-compatible endpoint).
- Generate signed download URLs for stored document access.
- Trigger asynchronous/background ingestion pipeline when an ingestible item is created (`youtube`, `document`); URL/article items are treated as direct links and do not enqueue ingestion.
- Persist document metadata (`fileName`, `fileMimeType`, `fileSize`, S3 file path/url) on item creation.
- Forward document metadata to the ingestion queue so processors can choose the correct extraction strategy.
- Persist YouTube metadata (`videoId`, `thumbnailUrl`) for video items so downstream UI can reuse stable thumbnails/IDs.
- Validate YouTube URL/video ID during item creation and persist normalized `videoId`.
- Initialize deterministic processing state by type (`youtube`/`document` -> `processing`; `article` -> `ready` with no ingest/queue lifecycle).
- Emit structured item lifecycle logs for upload URL creation, item create/enqueue, download URL generation, and delete flows.

## Guardrails
- Validate capsule ownership before item operations.
- Validate ownership before issuing upload/download signed URLs.
- Restrict document upload MIME types and size bounds before signing upload URLs.
- Supported upload MIME types are `application/pdf`, `text/plain`, `text/markdown` (including `text/x-markdown`), and CSV MIME aliases (`text/csv`, `text/x-csv`, `application/csv`, `application/vnd.ms-excel`).
- Use `SUPABASE_STORAGE_*` envs for storage connectivity (with AWS-style fallback for compatibility).
- On delete, clean related vectors and metadata.
- Item creation must fail if queue enqueue fails; API success implies the background ingestion job was queued.
- Existing article rows listed from capsule endpoints should normalize to `ready` state to avoid stale/misleading processing indicators for redirect-only links.
- Avoid logging signed URL query parameters or storage secret values.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

