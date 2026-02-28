# Capsules Route Guide

## Scope
Authenticated capsule workspace routes under `app/capsules/*`.

## Responsibilities
- Render study-focused capsule workspace views with content-first hierarchy.
- Keep add-content UX modal-driven (YouTube URL, web link, document upload) instead of inline admin-style forms.
- Render capsule items in responsive cards by content type (video/web/document) with minimal editing chrome.
- Keep AI chat present but secondary to content browsing.
- Provide clear return navigation back to the capsules overview (`/dashboard`) from workspace view.

## Guardrails
- Preserve ownership-restricted API usage for all capsule item operations.
- Keep destructive actions minimal and secondary (hover-only remove controls where practical).
- For documents, rely on signed backend URLs for open/download actions.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
