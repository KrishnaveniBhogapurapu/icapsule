# Explore Route Guide

## Scope
Explore discovery hub for published capsules, video search, and web search with capsule-save actions.

## Responsibilities
- Host three isolated tabs: `Capsules` (default), `Videos`, and `Web`.
- Keep tab controls styled as a dedicated navigation strip, visually separate from search/form controls.
- Render published capsules grid from public capsule APIs and link to published capsule detail view.
- Render resilient cover fallback visuals in published capsule cards when `coverImageUrl` is empty (resource/document placeholder state).
- Keep `Videos` and `Web` search state independent so tab switching does not reset the other tab input/results.
- Support contextual add-to-capsule actions from video/web results using source links only.
- Render video card grid and open embedded playback modal on card click.
- Handle sidebar create action (`icapsule:create-capsule`) by opening create capsule modal directly in explore.
- Trigger capsule selection on add-action via searchable multi-select picker modal (no global capsule selector).
- Batch-create capsule items when user confirms multiple selected capsules from the picker.
- Close active add-related popups after successful save (capsule picker and video preview modal).

## Guardrails
- Do not mix video and web result types in one combined payload view.
- Do not mix published capsules with video/web feeds in one panel; each tab is isolated.
- Keep explicit loading/error/empty states in search UI.
- Never store media files from explore actions; store source URLs in capsule items.
- Keep video modal and card actions aligned so either path can add to capsule.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
