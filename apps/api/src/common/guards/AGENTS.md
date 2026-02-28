# Guards Guide

## Scope
Shared NestJS guards reused across API modules.

## Responsibilities
- Route access control enforcement.
- Keep guards framework-focused and side-effect free.

## Guardrails
- Business logic belongs in services, not guard classes.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

