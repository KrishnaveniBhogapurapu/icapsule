# Repository Agent Rules

## Mandatory Documentation Discipline
- Any code change must update the relevant `AGENTS.md` in the impacted module(s) in the same task.
- Any new module/folder that contains implementation code must include its own `AGENTS.md` at creation time.
- Any refactor/move/rename must update affected `AGENTS.md` files to reflect new paths and ownership.

## What Must Be Updated In AGENTS
- Scope and responsibilities of the module.
- Public/API contract changes (routes, DTO shape, request/response behavior).
- Cross-module dependencies and boundaries.
- Security, data isolation, and operational guardrails if affected.

## Completion Checklist (Required)
- Code changed.
- Relevant `AGENTS.md` updated.
- If not updated, provide explicit justification.

## Workspace Fixture Notes
- `.mock/youtube-search-response.json` is the canonical local fixture for API mock mode and must stay aligned with the search video response contract.
- Fixture can be either:
- Raw YouTube API `searchListResponse` payload (`kind/etag/items/pageInfo/...`) for realistic mock inspection.
- Normalized app contract payload `{ mode: 'video', query, results[], nextPageToken? }` where each result contains `videoId`, `title`, `channel`, `thumbnailUrl`, `embedUrl`, `watchUrl`, and `publishedAt`.
- If fixture content changes (query dataset, result shape, pagination token), update this file and `apps/api/src/search/AGENTS.md` in the same task.
