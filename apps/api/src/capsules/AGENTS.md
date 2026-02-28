# Capsules Module Guide

## Scope
Capsule CRUD and publication state.

## Responsibilities
- Create/list/update/delete capsules.
- Enforce user ownership for private capsule operations.
- Persist visual metadata (`coverImageUrl`, `tags`) for capsule presentation.
- Expose list aggregates (`itemCount`, `lastUpdatedAt`) to support grid-based UI.
- Expose public discovery contracts for published capsules, including author metadata and read-only detail payloads.
- Generate signed storage upload URLs for capsule cover images (`POST /capsules/:capsuleId/cover-upload-url`).

## Guardrails
- Any mutation must verify `userId` ownership first.
- Public listing should only expose published capsules.
- Published detail reads must only return capsules where `isPublished=true`.
- Sanitize tags before persistence and avoid leaking raw JSON storage fields in API responses.
- Store cover uploads under a dedicated storage prefix for operational separation from item documents.
- Prefix comes from `SUPABASE_CAPSULE_IMAGES_PREFIX` (default `capsule-images`).
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

