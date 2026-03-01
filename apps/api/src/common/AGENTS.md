# Common Module Guide

## Scope
Shared cross-module primitives for the API.

## Structure
- `common/guards`: reusable route guards
- `common/decorators`: reusable request decorators
- `common/request-logging.interceptor.ts`: global HTTP request lifecycle logging (`request_started`, `request_completed`) with request IDs.
- `common/http-exception.filter.ts`: centralized HTTP exception logging + normalized error payload enrichment (`requestId`, `path`, `timestamp`).

## Guardrails
- Keep common utilities framework-level.
- Business/domain logic must stay in feature services.
- Shared logging utilities must avoid sensitive data (passwords, tokens, secret values) while retaining debug context (`method`, `path`, `status`, `userId`, `requestId`, duration).
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

