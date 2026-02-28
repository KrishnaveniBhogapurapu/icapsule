# Settings Route Guide

## Scope
Authenticated settings page shell and future user preferences surface.

## Responsibilities
- Provide a stable route target for sidebar settings navigation.
- Keep settings UI isolated from explore/capsule workflows.

## Guardrails
- Do not place business-critical content in placeholder state.
- Keep route in authenticated shell with consistent navigation behavior.

## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.
