# API Module Guide

## Scope
NestJS backend in `apps/api` for auth, search, capsules, ingestion, and RAG chat.

## Rules
- Keep TypeScript strict and avoid `any` unless unavoidable.
- Enforce user ownership checks on all user data reads/writes.
- Keep JWT in HTTP-only cookies and never expose secrets in responses.
- CORS origin allow-list is configured from `WEB_ORIGIN` and supports comma-separated origins for local dev.
- Local loopback aliases are treated equivalently in CORS checks (`localhost` <-> `127.0.0.1`) so either dev URL works when one is configured.
- Route-level validation uses DTOs with `class-validator`.
- Feature logic should stay in services; controllers stay thin.
- Global observability includes:
  - request lifecycle logging interceptor with `x-request-id`
  - centralized HTTP exception filter that logs failures and returns `requestId` in error payloads
- Search API contract is mode-based: `/search/query` defaults to `video`; `web` mode is explicit and returns a different response shape.
- Video search depends on `YOUTUBE_API_KEY`; web mode depends on `TAVILY_API_KEY`.
- YouTube transcript extraction depends on `SERPAPI_API_KEY` (SerpApi `youtube_video_transcript` engine) and still validates IDs via `YOUTUBE_API_KEY`.
- YouTube search supports development switch `YOUTUBE_FETCH_MODE` (`api`/`mock`) and `YOUTUBE_MOCK_FILE` for static file-based mock responses.
- Capsules API now supports presentation metadata (`coverImageUrl`, `tags`) and list aggregates (`itemCount`, `lastUpdatedAt`) for grid UX.
- Capsules API auto-fills `coverImageUrl` in responses when blank by using the first-added capsule item that can resolve a YouTube thumbnail (including video metadata or YouTube source URL).
- Public capsule discovery APIs include `GET /capsules/published` (with author metadata) and `GET /capsules/published/:capsuleId` (read-only detail + items).
- Capsules API supports cover upload signing via `POST /capsules/:capsuleId/cover-upload-url` and stores uploaded covers under a configurable prefix (`SUPABASE_CAPSULE_IMAGES_PREFIX`, default `capsule-images`).
- Items API supports document storage upload/download signing:
  - `POST /items/upload-url` for signed PUT URL generation
  - `GET /items/:itemId/download-url` for signed GET URL generation
  - signed document uploads are restricted to extraction-supported text formats (`application/pdf`, `text/plain`, `text/markdown`, `text/csv`, plus common CSV MIME aliases).
  - item create payload may include `fileName`, `fileMimeType`, `fileSize`, `videoId`, `thumbnailUrl`, and S3-compatible `filePath` (`s3://bucket/key`).
  - item response now includes processing/study fields (`processingStatus`, `processingError`, `transcriptText`, `summaryText`, `highlightsJson`, `keywordsJson`).
  - ingestion is asynchronous via Bull queue for ingestible types (`youtube`, `document`); direct URL/article items skip queue and default to `processingStatus='ready'`.
  - capsule item listing normalizes article/link items to `ready` so redirect-only resources do not show misleading processing states.
- Chat API includes item-scoped ask route `POST /chat/items/:itemId` gated on item readiness.
- Chat answers are returned as plain text without inline chunk/source markers; retrieval provenance remains available via structured `citations` in API responses.
- Chat prompts include explicit current date so relative date queries (for example "next month") resolve against server date rather than document month labels.
- Embeddings are stored in resource-scoped namespaces (`resource-{itemId}`) with deterministic status failures for transcript/embedding issues.
  - queue infrastructure requires Redis config (`REDIS_URL` or host/port envs).
  - queue connection behavior is configurable (`REDIS_MAX_RETRIES_PER_REQUEST`, `REDIS_CONNECT_TIMEOUT_MS`).
  - transcript/embedding processing is queue-only (no inline fallback in API request flow).
  - queue job types are explicit: `PROCESS_YOUTUBE_TRANSCRIPT` and `PROCESS_RESOURCE_INGEST`.
  - queue observability is exposed through Bull Board at `QUEUE_DASHBOARD_PATH` (default `/admin/queues`).
  - runtime storage config uses Supabase Storage S3-compatible envs (`SUPABASE_STORAGE_*`) with legacy AWS-style env fallback.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

