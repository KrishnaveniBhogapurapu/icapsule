# Database Module Guide

## Scope
Drizzle schema and DB service wiring.

## Responsibilities
- Maintain schema definitions and relations.
- Keep migration lifecycle consistent with Drizzle.
- Keep capsule schema fields aligned with UX metadata needs (`cover_image_url`, `tags_json`).
- Keep item schema fields aligned with storage/document UX (`file_name`, `file_mime_type`, `file_size`).
- Keep item processing fields aligned with ingestion guarantees (`processing_status`, `processing_error`, `transcript_text`, `summary_text`, `highlights_json`, `keywords_json`, `updated_at`).

## Guardrails
- Schema changes require migration updates.
- Preserve referential integrity and cascade rules intentionally.
- When UI contracts depend on derived metadata, coordinate query-layer mapping with schema changes.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

