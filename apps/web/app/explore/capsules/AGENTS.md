# Explore Published Capsules Guide

## Scope
Read-only published capsule routes under `app/explore/capsules/*`.

## Responsibilities
- Render public-style capsule detail views for published capsules.
- Fetch data only from published capsule APIs (never owner-only endpoints).
- Keep item rendering read-only; no mutation controls in this route.

## Guardrails
- If capsule is not published or not found, show a clear error state.
- Do not expose owner-only editing workflows in this route branch.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
