# Pinecone Module Guide

## Scope
Pinecone client and namespace access.

## Responsibilities
- Provide index/namespace bindings.
- Centralize Pinecone configuration usage.
- Support both user-scoped and resource-scoped namespace helpers.

## Guardrails
- Keep namespace isolation per user.
- Never bypass metadata filters for capsule-scoped retrieval.
- Resource-scoped embeddings must use dedicated namespace per resource (`resource-{itemId}`).
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

