# Progress Module Guide

## Scope
Resume-only progress tracking.

## Responsibilities
- Upsert `last_position_seconds` and `last_opened_at`.
- List per-user progress entries.
- Emit structured progress logs for upsert create/update paths and missing item failures.

## Guardrails
- Keep logic resume-centric; no completion or analytics coupling.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

