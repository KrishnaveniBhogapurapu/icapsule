# Users Module Guide

## Scope
User persistence and lookups.

## Responsibilities
- Find/create/update user records.
- Keep user table changes backward-compatible.

## Guardrails
- `email` is unique and authoritative for local auth lookup.
- Do not add business logic here; keep this data-access focused.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

