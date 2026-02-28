# Repository Agent Rules

## Mandatory Documentation Discipline
- Any code change must update the relevant `AGENTS.md` in the impacted module(s) in the same task.
- Any new module/folder that contains implementation code must include its own `AGENTS.md` at creation time.
- Any refactor/move/rename must update affected `AGENTS.md` files to reflect new paths and ownership.

## What Must Be Updated In AGENTS
- Scope and responsibilities of the module.
- Public/API contract changes (routes, DTO shape, request/response behavior).
- Cross-module dependencies and boundaries.
- Security, data isolation, and operational guardrails if affected.

## Completion Checklist (Required)
- Code changed.
- Relevant `AGENTS.md` updated.
- If not updated, provide explicit justification.
