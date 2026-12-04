# 03: The practice board

**What to build:** The trial round adds a **Practice board** that lives only in the browser.
- **Which board:** the calibration board when the pack has one (02's adapter). Otherwise, a board dealt in the browser from the pack's cards at `boardConfig.rows × cols`, with a seeded shuffle seeded by the session id, so the board is the same after a reload.
- **Picking:** it works exactly like Round 1, reusing `chain-path` and not a copy:
  - any first pick
  - the cards touching the last pick highlighted and the others disabled
  - the last pick can be taken back
  - Undo and Clear
- **"Check my chain":** it says in a polite live region whether the chain would pass, or names the first rule it fails: too short (with the pack's minimum), a step that doesn't touch, or a repeated keyword.
- **What it doesn't have:** no story box, no Submit, and **no request to the server**. The teacher sees the same practice board and can use it on the projector to demonstrate.

The orientation domain module gains two pure functions:
- **The practice deal,** seeded.
- **The practice check,** built on `touches` and `isLongEnough`.

**Blocked by:** 02 (Worked examples on the calibration board)

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Domain test: the deal gives the same board for the same seed and a different one for another seed, and every cell is a pack card; the check covers too short, not touching and a repeat (each with its sentence) and a passing chain.
- [ ] Screen test: highlighting, take-back, Undo, Clear and each "Check my chain" verdict, for the learner and instructor seats.
- [ ] Screen test: after a whole practice session, **no request other than the state and the pack read was recorded**.
- [ ] Screen test: a pack without a calibration board gets a dealt practice board of the pack's size.
- [ ] Manual check (two tabs): both see the practice board; the learner's practice chain passes the check; no practice request reaches the server; "Start Round 1 →" then deals the real board.
