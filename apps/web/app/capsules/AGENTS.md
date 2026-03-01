# Capsules Route Guide

## Scope
Authenticated capsule workspace routes under `app/capsules/*`.

## Responsibilities
- Render study-focused capsule workspace views with content-first hierarchy.
- Keep add-content UX modal-driven (YouTube URL, web link, document upload) instead of inline admin-style forms.
- Document add flow should support folder-based batch uploads (browser directory picker) in addition to multi-file upload.
- Batch upload should canonicalize MIME aliases from browser file pickers so markdown/csv files are not skipped when file types vary by OS/browser.
- Render capsule items in responsive cards by content type (video/web/document) with minimal editing chrome.
- Route video study into a dedicated full-page watch view (`/capsules/[id]/study?item=<itemId>`) with side-by-side player and interaction panel.
- Route document study into the same study view (`/capsules/[id]/study?item=<itemId>`) for item-level Ask against extracted text/embeddings.
- For batch document uploads, preserve user-visible file identity in item titles (including folder-relative paths when provided by browser picker).
- Preserve item-level Ask, summary/highlights/keywords rendering, and sequential video autoplay/next navigation in the study route.
- Provide clear return navigation back to the capsules overview (`/dashboard`) and workspace view (`/capsules/[id]`).

## Guardrails
- Preserve ownership-restricted API usage for all capsule item operations.
- Keep destructive actions minimal and secondary (hover-only remove controls where practical).
- Keep document actions view-first in workspace; opening/downloading raw files is intentionally de-emphasized in favor of study view rendering.
- Keep document upload UX aligned with backend extraction guardrails (PDF/TXT/Markdown/CSV text-bearing files).
- Do not regenerate study summary/highlights on view; render persisted backend fields only.
- Keep workspace UI resilient for legacy item rows by deriving missing YouTube thumbnails from `videoId/sourceUrl` (including `youtu.be`, `youtube.com/watch`, `embed`, and `shorts` links) and defaulting missing processing state to queued.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
