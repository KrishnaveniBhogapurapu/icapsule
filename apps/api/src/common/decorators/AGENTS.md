# Decorators Guide

## Scope
Shared request decorators reused across API modules.

## Responsibilities
- Extract strongly-typed request context (for example authenticated user).

## Guardrails
- Keep decorators minimal and deterministic.
- Do not add heavy logic in decorator factories.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

