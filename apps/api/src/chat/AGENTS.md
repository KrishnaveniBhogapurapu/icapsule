# Chat Module Guide

## Scope
Capsule-level RAG query pipeline.

## Responsibilities
- Retrieve relevant chunks from Pinecone.
- Build context prompt and call LLM.
- Save minimal chat history for continuity.

## Guardrails
- Always filter retrieval by both `user_id` and `capsule_id`.
- Return uncertainty when context is insufficient.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

