# 05: Concept Chain, Narrative Adjudicator & standings MCP tools (4 tools)

**What to build:** Learners and instructors can play through **Gameplay Rounds** 1 and 2 via MCP: learners submit **Concept Chains** on the server-dealt board, view visible round chains, cast peer approve/challenge votes on classmates' chains, and check round standings; supervising instructors inspect all chains, trigger AI evaluation, and issue locking **Instructor Final Rulings**.

**Blocked by:** 04 (Game Session lifecycle MCP tools)

**Status:** done

**Spec:** `../spec.md`

- [x] All 4 **Gameplay Round** tools are registered with root-object Zod schemas, Ajv parity validation (including `adjudicate_concept_chain`'s action-specific payload rules), `structuredContent` + JSON text responses, and accurate `ToolAnnotations` (`readOnlyHint: true` on `list_round_chains` and `get_round_standings`): `list_round_chains`, `submit_concept_chain`, `adjudicate_concept_chain`, and `get_round_standings`.
- [x] `submit_concept_chain` requires a `participant` **Capability Token** bound to the session, resolves **Keyword Cards** from the server-owned board, enforces adjacency and the pack's minimum chain length, and refuses participants who left or submitted outside an open Chain-Mapping window.
- [x] `adjudicate_concept_chain` enforces role rules identically to HTTP: `peer-approve` and `peer-challenge` require a `participant` **Capability Token** (and refuse voting on one's own chain), while `ai-evaluate`, `instructor-approve`, and `instructor-reject` require an `instructor` **Capability Token**; an **Instructor Final Ruling** locks the chain against further votes or rulings (`AdjudicationLockedError` as `isError: true`).
- [x] `list_round_chains` respects role- and phase-based chain visibility rules, and `get_round_standings` returns live or finalized standings for **Gameplay Round** 1 or 2.
- [x] End-to-end `InMemoryTransport` tests exercise a multi-role round (2 learners + 1 instructor) including invalid paths, self-vote refusal, verdict locking, cross-session token refusal, and log redaction (no learner display names or chain narratives logged).
- [x] Typecheck, lint, boundary lint (0 new violations), and Vitest pass.

## Comments

**Built (2026-12-11):** Added `src/adapters/inbound/mcp/tools/chain.tools.ts` registering all 4 Gameplay Round tools (`list_round_chains`, `submit_concept_chain`, `adjudicate_concept_chain`, `get_round_standings`) and wired into `create-mcp-server.ts`. Verified red → green with `tests/adapters/mcp-server-chains.test.ts` (multi-role round, visibility, self-vote refusal, locking Instructor Final Ruling, standings, log redaction), `typecheck`, and `eslint`.
