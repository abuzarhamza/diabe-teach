# 03: The Lobby and Chain Mapping speak to the right person

**What to build:** Two copy fixes on session screens, web only.
- **Lobby.** "Waiting for classmates to join…" shows when there is no *other* learner: for the teacher, while no learner has joined; for a learner, while they are the only one. "Keep this tab open. The game screen opens by itself when your teacher starts." shows to learners only.
- **Chain Mapping.** "Pick a keyword touching your last one (highlighted)." shows only while the round accepts chains and a chain is being built; once the round closes it is gone. The polite live region stays in place.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: teacher Lobby with 0 learners shows the waiting note; with 1 learner it doesn't; the teacher never sees "Keep this tab open".
- [ ] Screen test: learner alone sees the waiting note and "Keep this tab open"; with a classmate, no waiting note.
- [ ] Screen test: Chain Mapping shows the hint while building in an open round, and not after the round closes (with a path still drawn).
- [ ] typecheck:web, vitest, lint:web, build:web no worse.
