# 03: Shared Curriculum Pack library MCP tools (7 tools)

**What to build:** A teacher, curriculum author, or learner using an MCP client can browse the shared **Curriculum Pack** library, validate draft packs, publish new packs and immutable **Pack Versions**, inspect packs by latest or pinned version with role-aware answer-key protection, and archive or unarchive non-system packs.

**Blocked by:** 02 (Tracer bullet — MCP server, health & Instructor Account tools over stdio)

**Status:** done

**Spec:** `../spec.md`

- [x] All 7 **Curriculum Pack** tools are registered with root-object Zod schemas, Ajv parity validation where applicable, accurate `ToolAnnotations` (including `readOnlyHint: true` on list/validate/get/get-version and `destructiveHint: true` on archive), and `structuredContent` + JSON text responses: `list_curriculum_packs`, `validate_curriculum_pack`, `register_curriculum_pack`, `get_curriculum_pack`, `get_curriculum_pack_version`, `archive_curriculum_pack`, and `unarchive_curriculum_pack`.
- [x] Write and validation tools (`validate_curriculum_pack`, `register_curriculum_pack`, `archive_curriculum_pack`, `unarchive_curriculum_pack`) require a valid **Account Token** and refuse anonymous calls or **Capability Tokens** fail-closed.
- [x] `get_curriculum_pack` and `get_curriculum_pack_version` support optional `BearerOrAccountAuth`: they return assessment answer keys and explanations only for a valid **Account Token** or `instructor` **Capability Token**, omit them for anonymous callers and `participant` **Capability Tokens**, and fail closed on invalid tokens.
- [x] `list_curriculum_packs` supports `includeArchived` and returns latest **Pack Version** and author handles without failing when no token is provided.
- [x] Archiving a **System Pack** or re-registering an existing `(packId, version)` is refused as a structured MCP tool error (`isError: true`) matching the domain error codes.
- [x] End-to-end `InMemoryTransport` tests cover the full authoring lifecycle (validate → register → release new **Pack Version** → read latest & pinned version across roles → archive → list with/without archived → unarchive → **System Pack** refusal).
- [x] Typecheck, lint, boundary lint (0 new violations), and Vitest pass.

## Comments

**Built (2026-12-11):** Added `src/adapters/inbound/mcp/tools/pack.tools.ts` registering all 7 Curriculum Pack tools and wired into `create-mcp-server.ts`. Verified red → green with `tests/adapters/mcp-server-packs.test.ts` (role-aware answer-key redaction, System Pack refusal, versioning, archiving/unarchiving), `typecheck`, and `eslint`.
