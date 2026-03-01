# App Router Guide

## Scope
Route-level UI in Next.js App Router.

## Responsibilities
- Compose pages and route-specific interactions.
- Keep layout concerns in `layout.tsx` and global styles in `globals.css`.
- Use shared authenticated shell for app routes (`dashboard`, `explore`, `capsules/[id]`, `settings`).
- Keep dashboard focused on capsule management (grid/create/edit/delete), including cover selection workflows from URL/upload/saved YouTube thumbnails.
- Dashboard and explore capsule cards must handle default-cover fallback states clearly: if no cover image is available, render a document/resource placeholder card.
- Keep discovery UX isolated in the explore route with tabs (`Capsules` default, `Videos`, `Web`).
- Keep published capsule read-only views under `explore/capsules/[id]`.
- Keep capsule workspace (`capsules/[id]`) content-first: grid-based item rendering with modal-based add-content flows.
- Keep capsule video study flow as a dedicated full-page route (`capsules/[id]/study?item=<itemId>`) with side-by-side video and study/chat panel.

## Guardrails
- Avoid hydration mismatch sources in SSR paths.
- Keep pages focused; move reusable logic to `components`/`lib`.
- Capsule save actions from search store source links plus reusable YouTube metadata (`videoId`, `thumbnailUrl`), not media files.
- Provide explicit empty/error states in explore tabs; avoid blank result panes.
- Keep mobile behavior usable with drawer-based sidebar navigation.
- Never compute study summary/highlights client-side; consume persisted backend fields only.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
