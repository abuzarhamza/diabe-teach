# 03: The solo player builds and rules on their own chains

**What to build:** Both rounds of a Solo Practice game work for the solo seat.
- **Building chains** (`round-N:chain-mapping`): the learner's chain builder and My chains, submitting with the participant token. Next ("Start Round N review →" or the existing label) uses the instructor token.
- **Solo review** (`round-N:peer-adjudication`): the player's own chains, each with the teacher's ruling form (Approve / Not approved, optional feedback; reuse the ruling part of the teacher review panel, without the peer-vote tally), a note that only approved chains score, rulings shown locked ("You ruled: …" with feedback), sent with the instructor token. No peer-vote controls. Next is never blocked by unruled chains.
- **Round summary** (`round-N:round-summary`): the learner summary (standing, own chains). Next from Round 1's summary deals Round 2's board.

**Blocked by:** 02

**Status:** ready-for-agent

**Spec:** `../spec.md`

- [ ] Screen test: solo chain building submits with the participant token; Next uses the instructor token.
- [ ] Screen test: solo review lists only the player's chains with ruling controls and no vote controls; a ruling is sent with the instructor token and the chain shows locked with the feedback.
- [ ] Screen test: the "only approved chains score" note; Next works with unruled chains left.
- [ ] Screen test: the round summary shows the learner summary for the solo seat; Next from Round 1 goes to Round 2.
- [ ] Manual check in real Chrome; all checks no worse.
