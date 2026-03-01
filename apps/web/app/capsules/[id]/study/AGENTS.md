# Capsule Study Route Guide

## Scope
Dedicated full-page study route under `app/capsules/[id]/study` for item-level study (YouTube playback + non-video extracted content) and item-level interaction.

## Responsibilities
- Render a full-height split layout (`video + study/chat panel`) instead of modal overlays.
- Use full-bleed shell content sizing so the study layout occupies the available viewport height.
- Size the main study frame with explicit viewport units (`100dvh - header height`) so bottom screen space is fully utilized.
- Keep metadata/controls compact so the video region receives most of the vertical space.
- Keep the split ratio video-dominant on desktop (narrow support panel, wider playback pane).
- Preserve a small bottom breathing gap in the study frame to avoid hard edge-to-viewport contact.
- Preserve a small reserved strip below the player so the video area does not hard-touch the bottom boundary.
- Resolve selected item from query param (`?item=<itemId>`) and keep route state shareable.
- Preserve item-level Ask flow, summary/highlights/keywords display, and processing status messaging.
- Provide ask scope switching between selected resource (`/chat/items/:itemId`) and entire capsule (`/chat/capsules/:capsuleId`) from the same study panel.
- Support sequential playback controls (previous/next) and auto-advance on player end events.
- Render non-video resources (especially document items) with extracted transcript/content pane and item-level Ask.
- Apply type-aware study rendering for documents: markdown files render through a markdown viewer (`react-markdown` + GFM), plain text files render as raw text.
- For text-like documents (`.txt`, `.md`, `.markdown`, `.csv`), load and render original uploaded file bytes via signed download URL; do not mutate or pre-format stored file content.
- For markdown viewer mode, interpret markdown syntax at render-time only; if original file fetch fails, show explicit viewer load error instead of silently falling back to transformed transcript text.
- Keep document reading pane wider than video mode on desktop to improve long-form document readability.

## Guardrails
- Keep all item data sourced from capsule item APIs (`/items/capsule/:id`, `/chat/items/:itemId`).
- For capsule-level ask, use `/chat/capsules/:capsuleId`; for resource-only ask, use `/chat/items/:itemId`.
- Never regenerate summary/highlights/keywords client-side; render persisted backend fields only.
- Keep invalid selections in explicit fallback states with return navigation.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
