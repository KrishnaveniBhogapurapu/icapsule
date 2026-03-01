# iCapsule

Search-first AI-native personal knowledge system.

## Stack

- Monorepo: Turborepo + pnpm workspaces
- Frontend: Next.js App Router + TailwindCSS + TypeScript
- Backend: NestJS + TypeScript
- Database: PostgreSQL + Drizzle ORM
- Queue: Bull + Redis (background ingestion jobs)
- Vectors: Pinecone (namespace per resource/item)
- AI: LangChain + OpenAI
- Search: YouTube Data API (default) + Tavily (web mode)

## Repo Layout

- `apps/web` Next.js frontend
- `apps/api` NestJS backend

## Implemented Features

### Auth

- Email/password signup/login
- JWT access + refresh in HTTP-only cookies
- Refresh rotation with hashed refresh token storage
- Protected route guard (`JwtAuthGuard`)
- Logout endpoint
- Google OAuth intentionally deferred for phase 1 simplicity

### Search (Priority Feature)

- `POST /search/query`
- Default mode: YouTube video search (`mode: "video"` or omitted)
- Secondary mode: Tavily web search (`mode: "web"`)
- Strict mode separation (no mixed video + web payload in one response)
- Video mode response:
  - `mode`, `query`, `results[]`, `nextPageToken?`
  - each result includes `videoId`, `title`, `channel`, `thumbnailUrl`, `embedUrl`, `watchUrl`, `publishedAt`
- Development mock switch:
  - `YOUTUBE_FETCH_MODE=api`: call real YouTube API
  - `YOUTUBE_FETCH_MODE=mock`: always read a local sample JSON response (no external API calls)
  - sample file path configurable via `YOUTUBE_MOCK_FILE`
- Web mode response preserves structured Tavily+LLM payload:
  - `title`, summary bullets, key concepts, related topics, sources, raw sources
- Search endpoint rate-limited

### Capsules / Items / Progress

- Capsules CRUD + published listing
- Capsule visual metadata support (`coverImageUrl`, `tags`)
- Capsule list aggregates (`itemCount`, `lastUpdatedAt`) for UI cards
- Signed cover upload URL support:
  - `POST /capsules/:capsuleId/cover-upload-url` for direct-to-storage cover uploads
  - cover keys stored under configurable prefix (`SUPABASE_CAPSULE_IMAGES_PREFIX`, default `capsule-images`)
- Ownership enforcement on all capsule mutations
- Items add/list/delete by capsule
- Document item metadata persisted (`fileName`, `fileMimeType`, `fileSize`)
- Item ingestion lifecycle persisted per item:
  - `processingStatus`, `processingError`
  - `transcriptText`, `summaryText`, `highlightsJson`, `keywordsJson`
- YouTube ingestion is strict and deterministic:
  - validate video via YouTube Data API
  - fetch transcript via SerpApi (`engine: "youtube_video_transcript"`, ASR-first with fallback)
  - fail with explicit status (`failed_invalid_video`, `failed_no_transcript`, `failed_transcript_too_short`, `failed_embedding`)
- Item ingestion runs in background after create (create is non-blocking).
- Ingestion jobs are persisted in Bull queue (Redis-backed) with retry/backoff.
- Signed storage URL support:
  - `POST /items/upload-url` for direct-to-storage uploads
  - `GET /items/:itemId/download-url` for signed open/download links
- Ingestion auto-triggers on item creation
- Resume tracking (`progress` table)

### Ingestion + Embeddings

- Article extraction via Readability
- YouTube transcript extraction via SerpApi `youtube_video_transcript` in queue worker jobs
- PDF extraction from local file path or S3-compatible document location (`s3://bucket/key`)
- Token-estimated transcript chunking (~500-900 token windows with overlap)
- Embedding with OpenAI embeddings
- Pinecone upsert with metadata
- PostgreSQL embedding metadata storage

### Observability

- Global HTTP request lifecycle logs (`request_started`, `request_completed`) with `x-request-id`.
- Centralized exception logging with structured context (`method`, `path`, `status`, `userId`, `requestId`).
- API error payloads include `requestId`, `path`, and `timestamp` to speed up debugging from frontend/network traces.

### Capsule RAG Chat

- `POST /chat/capsules/:capsuleId`
- `POST /chat/items/:itemId` (item-level ask)
- Ownership-checked capsule chat
- Ownership-checked item-level ask (enabled only when resource processing status is `ready`)
- Pinecone retrieval with strict `user_id` + `capsule_id` filter
- Context-injected LLM response
- Citation metadata returned
- Chat endpoint rate-limited

### Frontend

- Signup/Login pages
- Authenticated app shell with sidebar navigation (Explore, My Capsules, Create, Logout)
- Dashboard focused on capsule grid, quick actions, and modal create/edit flows
- Explore page for search/discovery
- Explore search UI with tabs:
  - `Videos` tab (default): video card grid, modal playback, pagination via load more
  - `Web` tab: structured summary/concepts/sources view
- Add-to-capsule from explore search stores source links (including YouTube watch URLs), not video files
- Capsule workspace page:
  - content-first item grid (YouTube/Web/Document cards)
  - modal `+ Add Content` flow with options (YouTube URL, Web link, Upload Document)
  - direct-to-Supabase Storage upload and signed open/download handling
  - expanded video study modal with full/half view, stored summary/highlights/keywords
  - item-level Ask section backed by item embeddings
  - sequential autoplay for adjacent video resources on ended event
- Settings placeholder page (for upcoming preferences)

## Environment

Copy `.env.example` to `.env` and fill values.

Required keys include:

- `DATABASE_URL`
- `REDIS_URL` (or `REDIS_HOST`/`REDIS_PORT` + optional auth/tls vars)
- `REDIS_MAX_RETRIES_PER_REQUEST` (default `1`)
- `REDIS_CONNECT_TIMEOUT_MS` (default `5000`)
- `TRANSCRIPT_JOB_MAX_ATTEMPTS` (default `3`)
- `TRANSCRIPT_JOB_BACKOFF_MS` (default `2000`)
- `QUEUE_DASHBOARD_PATH` (default `/admin/queues`)
- `WEB_ORIGIN` supports comma-separated allowed origins (for example `http://localhost:3000,http://127.0.0.1:3000`)
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- `OPENAI_API_KEY`
- `YOUTUBE_API_KEY`
- `SERPAPI_API_KEY`
- `YOUTUBE_FETCH_MODE` (`api` or `mock`)
- `YOUTUBE_MOCK_FILE` (local sample JSON path for mock mode)
- `TAVILY_API_KEY`
- `PINECONE_API_KEY`, `PINECONE_INDEX`
- `SUPABASE_STORAGE_ENDPOINT`, `SUPABASE_STORAGE_REGION`, `SUPABASE_STORAGE_BUCKET`
- `SUPABASE_CAPSULE_IMAGES_PREFIX` (default `capsule-images`)
- `SUPABASE_STORAGE_ACCESS_KEY_ID`, `SUPABASE_STORAGE_SECRET_ACCESS_KEY`
- `NEXT_PUBLIC_API_URL`

## Local Run

1. Install deps

```bash
pnpm install
```

3. Generate + run migrations

```bash
pnpm db:generate
pnpm db:migrate
```

4. Start apps

```bash
pnpm dev
```

Default ports:

- Web: `3000`
- API: `3001`
- Postgres: `5432`

Queue dashboard:

- `http://localhost:3001/admin/queues` (or `API_PORT + QUEUE_DASHBOARD_PATH`)

## API Surface (Core)

- Auth: `/auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`
- Capsules: `/capsules`, `/capsules/mine`, `/capsules/published`, `/capsules/:capsuleId` (`coverImageUrl`, `tags`, `itemCount`, `lastUpdatedAt`)
- Capsule cover storage: `/capsules/:capsuleId/cover-upload-url`
- Items: `/items`, `/items/capsule/:capsuleId`, `/items/:itemId`
- Items storage: `/items/upload-url`, `/items/:itemId/download-url`
- Progress: `/progress`, `/progress/mine`
- Search: `/search/query` (`mode: "video" | "web"`, default `video`, optional `pageToken` for video pagination)
- Chat: `/chat/capsules/:capsuleId`
- Chat (item-level): `/chat/items/:itemId`

## Security Notes

- HTTP-only cookies for JWT tokens
- Per-user ownership checks before data access
- Pinecone namespace isolation per user + metadata filters
- Rate limiting on search and chat endpoints

## Next Recommended Steps

- Add Google OAuth module (currently skipped by request)
- Add streaming chat responses (SSE/websocket)
- Add robust file upload pipeline for PDF items
- Add tests (unit + integration + e2e)
- Add observability/logging and retry policies
