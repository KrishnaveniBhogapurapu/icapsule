# Items Module Guide

## Scope
Capsule item management, storage URL signing, and ingestion trigger.

## Responsibilities
- Add/list/remove items under a capsule.
- Generate signed upload URLs for document ingestion workflow (Supabase Storage S3-compatible endpoint).
- Generate signed download URLs for stored document access.
- Trigger ingestion pipeline when an item is created.
- Persist document metadata (`fileName`, `fileMimeType`, `fileSize`, S3 file path/url) on item creation.
- Persist YouTube metadata (`videoId`, `thumbnailUrl`) for video items so downstream UI can reuse stable thumbnails/IDs.

## Guardrails
- Validate capsule ownership before item operations.
- Validate ownership before issuing upload/download signed URLs.
- Restrict document upload MIME types and size bounds before signing upload URLs.
- Use `SUPABASE_STORAGE_*` envs for storage connectivity (with AWS-style fallback for compatibility).
- On delete, clean related vectors and metadata.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

