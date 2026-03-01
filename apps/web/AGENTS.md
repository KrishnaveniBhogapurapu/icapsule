# Web App Guide

## Scope
Next.js frontend for auth, dashboard capsule management, explore search UX, capsules, and AI chat.

## Rules
- Keep client/server component boundaries explicit.
- Use API wrappers in `lib/api.ts` instead of ad hoc fetch calls.
- Preserve calm, readable UI with structured information display.
- Keep discovery/search workflows in explore routes instead of dashboard routes.
- Keep authenticated route UX unified through sidebar shell patterns.
- Keep Explore as a unified discovery hub with isolated feeds by content type (published capsules, videos, web).
- Keep capsule workspace UX content-first (study tiles + modal add flow) and avoid persistent admin-form patterns.
- Route capsule video study into dedicated watch-style pages (`/capsules/[id]/study?item=<itemId>`) instead of overlay modals.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.