# Components Guide

## Scope
Reusable UI and providers.

## Responsibilities
- Keep components composable and presentational where possible.
- Centralize app providers and shared UI behavior.
- Own authenticated shell layout (`app-shell`) including sidebar/drawer nav behavior and streamlined nav items (`Explore`, `My Capsules`, create action event dispatch).
- Allow route-specific content container overrides in `app-shell` (`mainClassName`) for full-bleed/full-height route layouts.
- Own shared modal primitives used by capsule create/edit and video preview flows.
- Own YouTube player wrapper that integrates iframe state events (ended callback) for controlled autoplay chaining and supports both aspect-ratio and fill-height layouts.
- Own capsule create/edit modal UX including progressive cover editing (compact preview + "Change Cover Image"), tabbed cover sources (upload/URL/saved thumbnails), and fallback preview from saved YouTube thumbnails when no custom cover is set.
- Own capsule selection modal UX used by explore add-actions (search + multi-select capsules + confirm).
- Own capsule workspace add-content modal flow (mode picker + per-type input states for YouTube/Web/Document upload).
- Document upload UX should support both file and folder selection for batch ingest and advertise extraction-supported formats (`.pdf`, `.txt`, `.md`, `.csv`).

## Guardrails
- Avoid API side effects directly in generic components.
- Keep shell components route-agnostic; page-specific data fetching stays in route files.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

