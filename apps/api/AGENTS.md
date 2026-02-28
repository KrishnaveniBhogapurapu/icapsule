# API Module Guide

## Scope
NestJS backend in `apps/api` for auth, search, capsules, ingestion, and RAG chat.

## Rules
- Keep TypeScript strict and avoid `any` unless unavoidable.
- Enforce user ownership checks on all user data reads/writes.
- Keep JWT in HTTP-only cookies and never expose secrets in responses.
- Route-level validation uses DTOs with `class-validator`.
- Feature logic should stay in services; controllers stay thin.
- Search API contract is mode-based: `/search/query` defaults to `video`; `web` mode is explicit and returns a different response shape.
- Video search depends on `YOUTUBE_API_KEY`; web mode depends on `TAVILY_API_KEY`.
- YouTube search supports development switch `YOUTUBE_FETCH_MODE` (`api`/`mock`) and `YOUTUBE_MOCK_FILE` for static file-based mock responses.
- Capsules API now supports presentation metadata (`coverImageUrl`, `tags`) and list aggregates (`itemCount`, `lastUpdatedAt`) for grid UX.
- Public capsule discovery APIs include `GET /capsules/published` (with author metadata) and `GET /capsules/published/:capsuleId` (read-only detail + items).
- Capsules API supports cover upload signing via `POST /capsules/:capsuleId/cover-upload-url` and stores uploaded covers under a configurable prefix (`SUPABASE_CAPSULE_IMAGES_PREFIX`, default `capsule-images`).
- Items API supports document storage upload/download signing:
  - `POST /items/upload-url` for signed PUT URL generation
  - `GET /items/:itemId/download-url` for signed GET URL generation
  - item create payload may include `fileName`, `fileMimeType`, `fileSize`, `videoId`, `thumbnailUrl`, and S3-compatible `filePath` (`s3://bucket/key`).
  - runtime storage config uses Supabase Storage S3-compatible envs (`SUPABASE_STORAGE_*`) with legacy AWS-style env fallback.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

