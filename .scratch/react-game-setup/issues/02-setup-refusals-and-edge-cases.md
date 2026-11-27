# 02: Game Setup refusals and edge cases are explained

**What to build:** Game Setup never leaves the teacher stuck, and every refusal is in teacher words:
- `?packId` names an archived pack, or one not in the list: a plain message says that pack can't be used, and the normal pack choice is shown.
- There are no packs to pick: a message links to creating one (`/packs/new`).
- 422 `PACK_VALIDATION_FAILED`: the message says how many cards the pack has (`details.cardCount`) and how many its board needs (`details.requiredCardCount`).
- 404 `PACK_NOT_FOUND`: the message says the pack is no longer available, and the pack list is refetched.
- 400, or a network failure: a plain "couldn't start the game" or network message. The teacher's choices are kept.
- An expired Account Token (401) sends the teacher to sign in with a reason, through the shared client's existing behaviour.

Focus moves to the error. Every control is labelled and reachable by keyboard.

**Blocked by:** 01 (Teacher starts a Classroom Game from Game Setup)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: an archived `?packId` and an unknown `?packId` each show the message, and no pack is preselected.
- [ ] Screen test: an empty pack list shows the create-a-pack link.
- [ ] Screen test: a 422 reply names both card counts; a 404 reply refetches the pack list (the fake fetch records a second list request).
- [ ] Screen test: a network error keeps the chosen pack and timers; focus is on the error banner.
- [ ] Screen test: a 401 on create lands on `/login` with the sign-in reason.
