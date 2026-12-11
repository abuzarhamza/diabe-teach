# Shared Curriculum Pack library

A signed-in teacher browses the shared Curriculum Pack library, validates and registers a new pack and immutable Pack Version, confirms role-aware answer-key redaction across anonymous, participant, and teacher reads, archives and unarchives the custom pack, and confirms System Packs stay protected.

## Sub-features

- `mcp-pack-list` lists active packs (`includeArchived=false`) and archived packs (`includeArchived=true`).
- `mcp-pack-validate-and-register` validates a draft pack without writing, registers v1.0.0, refuses duplicate `(packId, version)`, and releases v1.1.0.
- `mcp-pack-answer-key-redaction` omits assessment answer keys for anonymous and participant callers, includes them for Account Token and instructor Capability Token callers, and fails closed on invalid tokens.
- `mcp-pack-archive-lifecycle` archives and unarchives a non-system pack and refuses archiving the `diabe-teach` System Pack with `PACK_IS_SYSTEM_PACK`.

## How to get to it (user POV)

- MCP tools: `list_curriculum_packs`, `validate_curriculum_pack`, `register_curriculum_pack`, `get_curriculum_pack`, `get_curriculum_pack_version`, `archive_curriculum_pack`, and `unarchive_curriculum_pack` over `POST /mcp` or `stdio`.

## Driving it with vmcp

Preconditions:

- Baseline from [README](./README.md) and `vmcp doctor` printed `DOCTOR HEALTHY`.
- An Instructor Account token is saved as `accountToken` (or sign up a fresh teacher first).

- **List seeded System Pack.** Run `vmcp call curriculum-packs list-seeded list_curriculum_packs --expect-field packs.0.id=diabe-teach`.
- **Anonymous pack read hides answer keys.** Run `vmcp call curriculum-packs get-anon get_curriculum_pack --json '{"packId":"diabe-teach"}' --expect-field pack.id=diabe-teach`. Inspect the evidence file to confirm `assessmentInstrument.questions[0].correctIndex` is absent.
- **Teacher pack read reveals answer keys.** Run `vmcp call curriculum-packs get-teacher get_curriculum_pack --json '{"packId":"diabe-teach","token":"{{accountToken}}"}' --expect-field pack.id=diabe-teach`. Inspect the evidence file to confirm `correctIndex` is present.
- **Pinned version lookup.** Run `vmcp call curriculum-packs get-version get_curriculum_pack_version --json '{"packId":"diabe-teach","version":"1.0.0","token":"{{accountToken}}"}' --expect-field pack.version=1.0.0`.
- **Refuse invalid token fail-closed.** Run `vmcp call curriculum-packs get-bad-token get_curriculum_pack --json '{"packId":"diabe-teach","token":"not-a-jwt"}' --expect-code UNAUTHORIZED_TOKEN`.
- **Refuse archiving System Pack.** Run `vmcp call curriculum-packs archive-system archive_curriculum_pack --json '{"packId":"diabe-teach","accountToken":"{{accountToken}}"}' --expect-code PACK_IS_SYSTEM_PACK`.
- **Proof.** `.verification/<run-id>/curriculum-packs/` holds `PASS` evidence for listing, role-aware redaction, pinned version read, invalid-token refusal, and System Pack protection.

## Gotchas

- `validate_curriculum_pack` and `register_curriculum_pack` require a valid `AccountToken` — sending a `CapabilityToken` fails with `UNAUTHORIZED_TOKEN`.
- Releasing a new Pack Version of an archived pack automatically makes the latest version active again.
