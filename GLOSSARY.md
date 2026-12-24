# Concept-Chain Educational Game Engine

A reusable, subject-agnostic educational board game platform where learners build and justify chains of adjacent concepts on a grid, with **Diabe-teach** (Diabetes Mellitus) as the inaugural curriculum pack.

## Language

### Curriculum & Content

**Curriculum Pack**:
A self-contained, subject-specific bundle of educational content—including Keyword Cards, Semantic Domains, an Adjudication Rubric, Calibration Examples, and optional assessment/survey instruments—that configures the engine to run a game for a given discipline.
_Avoid_: Deck, course, topic pack, cartridge, game

**Keyword Card**:
A single concept item within a Curriculum Pack that occupies one cell on the board grid and carries a canonical label, aliases, a Semantic Domain, and a reference definition.
_Avoid_: Tile, flashcard, node, token

**Semantic Domain**:
A subject-specific thematic grouping of Keyword Cards within a Curriculum Pack used for curriculum balance and cross-concept diversity analytics.
_Avoid_: Category, cluster, tag, bucket

**Adjudication Rubric**:
The subject-specific persona, domain description, continuity criteria, and Calibration Examples embedded in a Curriculum Pack that govern how a Narrative Adjudicator evaluates proposed Concept Chains.
_Avoid_: Prompt template, grading rules, judge config

**Calibration Example**:
A canonical valid or invalid Concept Chain paired with a fixed board arrangement and reference rationale inside a Curriculum Pack, used both for the learner's Trial Round orientation and as a few-shot reference for automated adjudication.
_Avoid_: Sample chain, fixture, demo path

**System Pack**:
A Curriculum Pack bundled with the platform (e.g., Diabe-teach) that is seeded to the database on deployment and protected from archiving or modification by users.
_Avoid_: Built-in pack, default pack, core pack

**Pack Version**:
A specific immutable snapshot of a Curriculum Pack identified by its `packId` and semantic `version` string. Editing a pack requires registering a new version; the latest version is returned by default.
_Avoid_: Revision, iteration, release

**Pack Archive**:
The soft-removal of a Curriculum Pack from the public listing while preserving access for existing Game Sessions that reference it. Archived packs remain accessible via direct lookup but do not appear in discovery endpoints.
_Avoid_: Deletion, removal, deprecation

### Gameplay & Reasoning

**Game Session**:
A bounded instance of play configured with a Curriculum Pack, a session mode (Solo Practice, Classroom Game, or Study RCT), an adjudication mode, a participant roster, and an ordered sequence of timed phases.
_Avoid_: Room, match, lobby, study

**Gameplay Round**:
A timed cycle within a Game Session starting with a freshly shuffled board grid, split into a Chain-Mapping phase (where learners discover and record Concept Chains) and a Peer-Adjudication phase (where chains are presented, challenged, and ruled valid or invalid).
_Avoid_: Turn, level, stage

**Concept Chain**:
An ordered sequence of physically adjacent Keyword Cards on the board paired with a learner's narrative explanation justifying every transition from one card to the next.
_Avoid_: Word chain, path, sequence, combo, link

**Narrative Adjudicator**:
The authority (human peer consensus, supervising instructor override, or AI specialist) that evaluates whether a topologically valid Concept Chain has a sound, continuous narrative connecting each consecutive Keyword Card.
_Avoid_: Clinical validator, grader, answer checker

**Instructor Final Ruling**:
An authoritative approval or rejection issued by the supervising instructor during a Gameplay Round that permanently locks a Concept Chain's adjudication verdict against subsequent peer votes or automated re-evaluation.
_Avoid_: Admin override, moderator lock, teacher grade

**Capability Token**:
A stateless, session-scoped bearer token encoding a caller's verified role (`instructor` or `participant`) and session identity without requiring a persistent user account.
_Avoid_: JWT session cookie, API key, user login token

**Instructor Account**:
A teacher's persistent identity, made of a unique email (trimmed and lower-cased) and a password kept only as a hash. It has no display name; the name learners see is chosen per Game Session.
_Avoid_: User, profile, login, teacher record

**Password Reset**:
A forgotten-password reset waiting for its emailed 8-character code (ADR-0012), one per Instructor Account email. The right code, with a new password, changes the password, lifts any sign-in lock and signs the teacher in. It works for 5 days; five wrong codes end it; asking again replaces the code. Stored only as a hash.
_Avoid_: Password recovery token, reset link

**Pending Sign-up**:
A sign-up waiting for its emailed 8-character code: the email, the password (kept only as a hash) and the code (kept only scrambled). It is not an Instructor Account and gives no Account Token; the right code turns it into the Instructor Account. One per email; it works for up to 30 days.
_Avoid_: Unverified account, inactive account, registration request

**Account Token**:
A bearer token, issued when a sign-up's code is verified or on sign-in, that proves which Instructor Account is calling. It is not tied to any Game Session and lasts 12 hours. It is never interchangeable with a Capability Token: each is refused where the other is required.
_Avoid_: Session token, login cookie, Capability Token

### Assessment & Metacognition

**Assessment Attempt**:
A learner's completed set of responses to a Curriculum Pack's multiple-choice instrument (either at the Pretest or Posttest stage), where each item is answered with a candidate option or an explicit *"I don't know"* declaration.
_Avoid_: Quiz submission, test score, exam

**Uncertainty Calibration**:
The metacognitive measure of how reliably a learner recognizes their own knowledge gaps by selecting *"I don't know"* rather than making an incorrect guess when uncertain.
_Avoid_: Confidence score, guessing rate

**Chain Diversity Index**:
A measure of how broadly a learner's approved Concept Chains bridge distinct Semantic Domains rather than remaining confined within a single thematic cluster.
_Avoid_: Variety score, category spread

**Board Neglect Heatmap**:
A grid-coordinate frequency matrix identifying which Keyword Cards and board positions were overlooked by learners across Gameplay Rounds to surface curriculum blind spots.
_Avoid_: Click map, unused card list
