# 04: Curriculum Packs on Postgres, with the System Pack added at startup

**What to build:** A Postgres Curriculum Pack repository behind the existing port, with the pack content in plain tables (research §2.3, about 9 tables: one row per Pack Version plus child tables for semantic domains, Keyword Cards, the Adjudication Rubric, Calibration Examples, assessment questions, survey items, …). Order is kept with `position` columns; short plain-string lists (card aliases, related keyword ids, an example's keyword ids) are `text[]` columns (Q8); a question's four options are four columns; `has_*` flags keep "no assessment / no survey" apart from empty ones.
- Registering a Pack Version writes all its rows in one transaction; pack id + version is unique (duplicate → the existing domain error).
- "Latest version" uses the same version ordering as the MongoDB adapter; listing and archive/unarchive (Pack Archive) behave the same, and archiving only touches the archive columns.
- An idempotent System Pack seed: if `diabe-teach` is missing it is inserted from the existing TypeScript definition; if present nothing changes (Q10).
- No foreign keys to Game Sessions or Instructor Accounts (Q9).

**Blocked by:** 02

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] The shared Curriculum Pack repository contract suite gains a Postgres registration and passes unchanged.
- [ ] A round-trip of the System Pack (`diabe-teach`) through the Postgres repository deep-equals the original.
- [ ] Seeding twice leaves exactly one System Pack version and changes nothing.
- [ ] In-memory and MongoDB registrations still pass.
- [ ] typecheck, vitest, lint (29), lint:boundaries (6): no worse.
