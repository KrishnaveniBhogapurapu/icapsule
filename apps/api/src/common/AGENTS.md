# Common Module Guide

## Scope
Shared cross-module primitives for the API.

## Structure
- `common/guards`: reusable route guards
- `common/decorators`: reusable request decorators

## Guardrails
- Keep common utilities framework-level.
- Business/domain logic must stay in feature services.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

