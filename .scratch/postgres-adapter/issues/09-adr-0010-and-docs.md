# 09: ADR-0010 and docs

**What to build:** The decision and the setup are written down for the next contributor.
- ADR-0010 "PostgreSQL adapter beside MongoDB": one backend per deployment via `DATABASE_PROVIDER` (MongoDB default, kept permanently); Drizzle; plain column schema, no JSONB; `text[]` for plain string lists; no foreign keys between aggregates; migrations by our build step; System Pack seeded from code; ADR-0003's `concept_chain` applies to MongoDB only; the 2026 Netlify Database changes.
- The architecture guide: every new repository port method needs in-memory, MongoDB and Postgres implementations plus the contract suite; the new settings (`DATABASE_PROVIDER`, `DATABASE_URL` / `NETLIFY_DB_URL`), scripts (`dev:local:postgres`, the real-Postgres flag) and the boundary rule.
- ADR-0002 / ADR-0003 get a short note pointing to ADR-0010. Glossary only if a new term appears.
- The wiki ticket log and environment backlog record the work.

**Blocked by:** 06, 07

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] ADR-0010 exists and follows the existing ADR format.
- [ ] The architecture guide's adapter rule names all three adapters.
- [ ] Every new setting and script is documented where the MongoDB ones are.
- [ ] Wiki entries added.
