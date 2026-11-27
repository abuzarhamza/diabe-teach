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

**Status:** done

**Spec:** `../spec.md`

- [x] Screen test: an archived `?packId` and an unknown `?packId` each show the message, and no pack is preselected.
- [x] Screen test: an empty pack list shows the create-a-pack link.
- [x] Screen test: a 422 reply names both card counts; a 404 reply refetches the pack list (the fake fetch records a second list request).
- [x] Screen test: a network error keeps the chosen pack and timers; focus is on the error banner.
- [x] Screen test: a 401 on create lands on `/login` with the sign-in reason.

## Comments

**2026-11-27, done.** What was built:
- `web/src/domain/game-setup.ts` gained `setupRefusalSentence(refusal, pack)` (422 names the pack, `details.cardCount`, the board from `details.rows × cols` and `details.requiredCardCount`; it falls back to a general sentence when the counts are missing. 404, network and "Couldn't start the game. Try again." for 400 and anything else), `requestedPackUnusable`, `REQUESTED_PACK_UNUSABLE` and `NO_PACKS_SENTENCE`. Unit tests are in `web/tests/domain/game-setup.test.ts`.
- `GameSetupPage`: an unusable `?packId` shows a status message above the topics until the teacher picks one. An empty playable list shows "There are no packs to pick from yet." with a `Create a pack` link to `/packs/new`, and no radiogroup. A refused start is an `ErrorBanner alert` under "Start game". A 404 calls `packs.refetch()` (no new query).
- 401: nothing new. The shared client clears the account and sets the reason, and the teacher guard redirects. A screen test pins it.

Design choices later tickets need:
- **Focus on a refusal.** `useEffect` is banned in `web/src` (ADR-0008), so focus moves in the mutation's per-call `onError` (`create.mutate(choices, { onError })`). `ErrorBanner` now takes an optional `ref` (React 19 ref-as-prop). With a ref it gets `tabIndex={-1}`, so script can focus it but Tab skips it. Tickets 04–06 can do the same for phase-action refusals.
- **422 wording.** It names the pack the teacher tried to start (kept in `attemptedPack`), not whatever is selected later.
- **Test helper.** `openSetup`'s `extra` now takes any `FakeAnswer`, including `"network-error"`.

Manual check: verify-diabe-teach-web on `dev:prototype` with no `VITE_API_KEY`, run `gs02-20261127`. `/setup?packId=endocrine-intro` (archived through vapi) and `/setup?packId=no-such-pack` each showed the message, with `diabe-teach` unchecked and "Start game" disabled (screenshot kept). Keyboard only: Tab ×3 reached the radio, Space picked it (the message went away), Tab ×3 reached "Start game", and Enter opened `/sessions/<id>` with a Room Code.

Not met in the browser, covered by screen tests only:
- The server still starts a game with an archived pack, and the System Pack fills its board, so real 404 and 422 replies could not be produced.
- The System Pack is always listed, so the empty list cannot happen.
- A network failure and a 401 were not driven in the browser.
