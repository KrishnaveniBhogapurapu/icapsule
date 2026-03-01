# Auth Module Guide

## Scope
Signup, login, refresh, logout, and authenticated identity lookup.

## Responsibilities
- Password hashing and credential verification.
- Access/refresh token issuance and refresh rotation.
- Cookie attachment/clearing for auth tokens.
- Emit structured auth lifecycle logs (`signup/login/refresh/logout`) for debugging auth failures without exposing secrets.

## Guardrails
- Never store plain refresh tokens; store hash only.
- Keep auth error messages generic.
- Never log raw passwords, raw JWTs, or refresh token values.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

