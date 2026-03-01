# Search Module Guide

## Scope
Dual-mode search orchestration with video-first behavior.

## Responsibilities
- Serve `POST /search/query` requests through mode-separated service functions.
- Default to YouTube video search (`video` mode) and return paginated video cards.
- Run Tavily + LLM structuring only for explicit `web` mode.
- Keep video and web payload contracts structurally isolated.
- Support a development switch between live YouTube API and file-based mock response.

## Guardrails
- Never silently fall back from video mode to web mode on failure.
- Keep YouTube API and Tavily integrations independent to avoid conditional coupling.
- Validate mode via DTO and keep controller thin; branching belongs at module boundary only.
- If `YOUTUBE_API_KEY` is missing, return explicit service-unavailable error for video mode.
- In `mock` mode, never call YouTube API; always return data from `YOUTUBE_MOCK_FILE`.

## API Contract Notes
- Request DTO: `query`, optional `mode: 'video' | 'web'` (default `video`), optional `pageToken` (video only).
- Video response: `{ mode: 'video', query, results[], nextPageToken? }`.
- Web response: `{ mode: 'web', query, title, summaryBullets, keyConcepts, relatedTopics, sources, rawSources }`.

## Operational Notes
- `YOUTUBE_FETCH_MODE=api` uses live YouTube API.
- `YOUTUBE_FETCH_MODE=mock` serves a static local sample response.
- `YOUTUBE_MOCK_FILE` controls the sample JSON path.
- Mock loader accepts both payload shapes:
- Raw YouTube `searchListResponse` payload for full-field visibility.
- Normalized video contract payload `{ mode: 'video', query, results[], nextPageToken? }`.
- Current default fixture (`.mock/youtube-search-response.json`) is seeded with raw `system design` YouTube API response fields.
- Relative `YOUTUBE_MOCK_FILE` paths are resolved with fallback roots (`cwd`, parent, grandparent) to support different API start directories.
- Full upstream payload logging should use safe serialization (JSON first, `inspect` fallback) instead of template-literal object interpolation, which collapses to `[object Object]`.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

