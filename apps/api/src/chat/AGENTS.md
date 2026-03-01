# Chat Module Guide

## Scope
Capsule-level and item-level RAG query pipeline.

## Responsibilities
- Retrieve relevant chunks from Pinecone.
- Build context prompt and call LLM.
- Save minimal chat history for continuity.
- Provide item-scoped ask route (`POST /chat/items/:itemId`) that only queries the selected resource embeddings.
- Support chunk metadata compatibility for both `textChunk` (current) and legacy `content` payload keys.
- Return clean answer text without inline chunk/source markers (for example `[Chunk 1]`); keep machine-readable retrieval provenance in the `citations` response field.
- Anchor relative time questions (for example "next month", "today") to explicit server current date injected in prompt, not to dates implied by document content.
- Emit structured chat logs for capsule/item ask attempts, context match counts, and readiness failures.

## Guardrails
- Always filter retrieval by both `user_id` and `capsule_id`.
- Return uncertainty when context is insufficient.
- Item-level ask must reject requests when processing state is not `ready` or embeddings are missing.
## Maintenance Rule
- Update this file whenever code in this module changes (new feature, refactor, bugfix, rename, or file move).
- Keep scope/responsibilities and API/contracts in sync with the current implementation.
- If a change affects another module, update both modules' `AGENTS.md` files.

