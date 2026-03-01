# Lib Guide

## Scope
Frontend API client, shared types, and hooks.

## Responsibilities
- Keep transport logic in `api.ts`.
- Maintain client-side contracts/types aligned with backend responses.
- Search contracts are discriminated by `mode` and must stay aligned with backend (`video` default, `web` explicit).
- Capsule contracts must include visual metadata used by grid UI (`coverImageUrl`, `tags`, `itemCount`, `lastUpdatedAt`).
- Published capsule contracts must include author metadata and read-only detail payloads for explore public views.
- Item contracts must include storage metadata for document items (`fileName`, `fileMimeType`, `fileSize`) and YouTube metadata (`videoId`, `thumbnailUrl`), plus signed URL flows.
- Item contracts must include ingestion/study metadata (`processingStatus`, `processingError`, `transcriptText`, `summaryText`, `highlightsJson`, `keywordsJson`).
- Capsule cover upload contract must include signed upload URL flow (`POST /capsules/:capsuleId/cover-upload-url`).
- Chat contracts include item-level ask route (`POST /chat/items/:itemId`) used by capsule video study view.

## Guardrails
- Keep auth calls cookie-aware (`credentials: include`).
- Network failures from API transport should surface explicit base-URL context to speed up local debugging.
- API error surfaces should include route/status context and propagate backend `requestId` when available.
- Avoid leaking secret values into client code.
- Do not collapse video and web search payloads into a single ambiguous type.
- Avoid `any` in API wrappers for capsule endpoints; keep typed request/response models.
- Keep signed upload/download URL usage server-issued; do not hardcode S3 credentials in client.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

