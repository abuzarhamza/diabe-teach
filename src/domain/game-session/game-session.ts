import type { GridCoord } from "./concept-chain.js";
import type {
  AdjudicationMode,
  AssessmentAttempt,
  AssessmentStage,
  ChainViewer,
  GameSessionProps,
  GameSessionSnapshot,
  LikertRating,
  McqAnswerChoice,
  Participant,
  PhaseIdentifier,
  SessionMode,
  SessionTimerConfig,
  SurveyResponse,
} from "./game-session.types.js";
import type { RoundBoard } from "./round-board.types.js";
import { randomUUID } from "node:crypto";
import {
  AssessmentAlreadySubmittedError,
  ChainAlreadySubmittedError,
  ChainTopologyInvalidError,
  ForbiddenRoleError,
  InvalidPhaseExtensionError,
  InvalidPhaseTransitionError,
  InvalidTimerConfigError,
  ParticipantHasLeftError,
  PhaseClosedForSubmissionsError,
  PhaseHasNoTimerError,
  SessionAlreadyCompletedError,
  SurveyAlreadySubmittedError,
} from "../errors/domain-errors.js";
import { BoardDealer } from "./board-dealer.js";
import { ConceptChain } from "./concept-chain.js";
import {
  DEFAULT_TIMER_CONFIG,
  MAX_PHASE_EXTENSION_SEC,
  MAX_TIMER_DURATION_SEC,
  PHASE_GAMEPLAY_ROUND,
  PHASE_ORDER,
  PHASE_TIMER_FIELD,
  PHASE_TRANSITIONS,
  SUBMISSION_GRACE_PERIOD_SEC,
  TIMER_FIELDS,
} from "./game-session.types.js";
import { RoomCode } from "./room-code.js";
import { SessionId } from "./session-id.js";

export class GameSession {
  readonly #sessionId: SessionId;
  readonly #roomCode: RoomCode;
  readonly #packId: string;
  readonly #packVersion: string | null;
  readonly #ownerAccountId: string | null;
  readonly #mode: SessionMode;
  readonly #adjudicationMode: AdjudicationMode;
  readonly #timerConfig: SessionTimerConfig;
  readonly #createdAt: Date;
  readonly #participants: Participant[];
  readonly #chains: ConceptChain[];
  /** Assessment Attempts keyed by participant, then by stage. */
  readonly #assessments: Map<string, Map<AssessmentStage, AssessmentAttempt>>;
  /** Perception survey responses keyed by participant. */
  readonly #surveyResponses: Map<string, SurveyResponse>;
  readonly #creationSeed: string | null;
  readonly #includeSurvey: boolean;
  /** Each Gameplay Round's dealt board, keyed by round number. */
  readonly #roundBoards: Map<1 | 2, RoundBoard>;
  readonly #version: number;

  #currentPhase: PhaseIdentifier;
  #phaseStartedAt: Date;
  /** The current phase's deadline after an instructor extended it; reset on every transition. */
  #extendedPhaseEndsAt: Date | null;
  #activeRoundNumber: 1 | 2 | null;

  private constructor(props: GameSessionProps) {
    this.#sessionId = props.sessionId instanceof SessionId
      ? props.sessionId
      : props.sessionId
        ? SessionId.from(props.sessionId)
        : SessionId.generate();

    this.#roomCode = props.roomCode instanceof RoomCode
      ? props.roomCode
      : props.roomCode
        ? RoomCode.from(props.roomCode)
        : RoomCode.generate();

    this.#packId = props.packId;
    this.#packVersion = props.packVersion ?? null;
    this.#ownerAccountId = props.ownerAccountId ?? null;
    this.#mode = props.mode;
    this.#adjudicationMode = props.adjudicationMode;
    this.#timerConfig = GameSession.#resolveTimerConfig(props.timerConfig);
    this.#currentPhase = props.currentPhase ?? "pretest";
    this.#phaseStartedAt = props.phaseStartedAt ?? new Date();
    this.#extendedPhaseEndsAt = props.extendedPhaseEndsAt ?? null;
    this.#participants = props.participants
      ? [...props.participants]
      : [];
    this.#activeRoundNumber = props.activeRoundNumber ?? null;
    this.#createdAt = props.createdAt ?? new Date();
    this.#creationSeed = props.creationSeed ?? null;
    this.#includeSurvey = props.includeSurvey ?? true;
    this.#roundBoards = new Map(
      (props._roundBoards ?? []).map(board => [board.roundNumber, board]),
    );
    this.#version = props.version ?? 0;
    // Support rehydration from persistence with existing chains
    this.#chains = props._chains
      ? [...props._chains]
      : [];
    // Support rehydration from persistence with existing assessments
    this.#assessments = new Map();
    for (const attempt of props._assessments ?? []) {
      this.#recordAssessment(attempt);
    }
    // Support rehydration from persistence with existing survey responses
    this.#surveyResponses = new Map();
    for (const response of props._surveyResponses ?? []) {
      this.#surveyResponses.set(response.participantId, response);
    }
  }

  /**
   * Starts a new session at version 0. Rejects an invalid timer config with
   * InvalidTimerConfigError, and a creation seed that is not a non-empty
   * string with InvalidBoardSeedError.
   */
  public static create(props: GameSessionProps): GameSession {
    GameSession.#assertValidTimerConfig(props.timerConfig);
    BoardDealer.assertValidSeed(props.creationSeed ?? undefined, "seed");
    return new GameSession({ ...props, version: 0 });
  }

  /**
   * Restores a stored session as it was saved, without create-time
   * validation, so sessions saved under older rules still load.
   */
  public static rehydrate(props: GameSessionProps): GameSession {
    return new GameSession(props);
  }

  /**
   * Restores a session exactly as `toSnapshot` captured it, without
   * create-time validation. The one path every repository loads through.
   */
  public static fromSnapshot(snapshot: GameSessionSnapshot): GameSession {
    return new GameSession({
      sessionId: snapshot.sessionId,
      roomCode: snapshot.roomCode,
      packId: snapshot.packId,
      packVersion: snapshot.packVersion,
      ownerAccountId: snapshot.ownerAccountId,
      mode: snapshot.mode,
      adjudicationMode: snapshot.adjudicationMode,
      timerConfig: snapshot.timerConfig,
      currentPhase: snapshot.currentPhase,
      phaseStartedAt: snapshot.phaseStartedAt,
      extendedPhaseEndsAt: snapshot.extendedPhaseEndsAt,
      participants: snapshot.participants.map(p => ({ ...p })),
      activeRoundNumber: snapshot.activeRoundNumber,
      createdAt: snapshot.createdAt,
      creationSeed: snapshot.creationSeed,
      includeSurvey: snapshot.includeSurvey,
      version: snapshot.version,
      _chains: snapshot.chains.map(chain => ConceptChain.fromSnapshot(chain)),
      _assessments: snapshot.assessments,
      _surveyResponses: snapshot.surveyResponses,
      _roundBoards: snapshot.roundBoards,
    });
  }

  /**
   * Every field of this session as plain data, with its own copies of the
   * mutable parts. The one path every repository saves through.
   */
  public toSnapshot(): GameSessionSnapshot {
    return {
      sessionId: this.#sessionId.value,
      roomCode: this.#roomCode.value,
      packId: this.#packId,
      packVersion: this.#packVersion,
      ownerAccountId: this.#ownerAccountId,
      mode: this.#mode,
      adjudicationMode: this.#adjudicationMode,
      timerConfig: { ...this.#timerConfig },
      currentPhase: this.#currentPhase,
      phaseStartedAt: this.#phaseStartedAt,
      extendedPhaseEndsAt: this.#extendedPhaseEndsAt,
      participants: this.#participants.map(p => ({ ...p })),
      activeRoundNumber: this.#activeRoundNumber,
      createdAt: this.#createdAt,
      creationSeed: this.#creationSeed,
      includeSurvey: this.#includeSurvey,
      chains: this.#chains.map(chain => chain.toSnapshot()),
      assessments: this.assessmentAttempts,
      surveyResponses: this.surveyResponses,
      roundBoards: this.roundBoards,
      version: this.#version,
    };
  }

  public get sessionId(): SessionId {
    return this.#sessionId;
  }

  public get roomCode(): RoomCode {
    return this.#roomCode;
  }

  public get packId(): string {
    return this.#packId;
  }

  /** The pinned Pack Version, or `null` for sessions stored before pinning. */
  public get packVersion(): string | null {
    return this.#packVersion;
  }

  /**
   * The Instructor Account that started the session: set for classroom
   * sessions, `null` for solo sessions and for sessions stored before
   * accounts existed.
   */
  public get ownerAccountId(): string | null {
    return this.#ownerAccountId;
  }

  public get mode(): SessionMode {
    return this.#mode;
  }

  public get adjudicationMode(): AdjudicationMode {
    return this.#adjudicationMode;
  }

  public get timerConfig(): SessionTimerConfig {
    return this.#timerConfig;
  }

  public get currentPhase(): PhaseIdentifier {
    return this.#currentPhase;
  }

  public get phaseStartedAt(): Date {
    return this.#phaseStartedAt;
  }

  /**
   * When the current phase is scheduled to end, derived from this session's
   * own timer config. Phases without a configured duration (round summaries,
   * completed) end the moment they start. `null` means the phase is
   * instructor-driven (its timer is set to `null`) and has no deadline.
   * An instructor's extension (see `extendPhase`) replaces the scheduled end.
   */
  public get phaseEndsAt(): Date | null {
    if (this.#extendedPhaseEndsAt !== null) {
      return this.#extendedPhaseEndsAt;
    }
    const durationSec = this.#currentPhaseDurationSec();
    if (durationSec === null) {
      return null;
    }
    return new Date(this.#phaseStartedAt.getTime() + durationSec * 1000);
  }

  /**
   * The current phase's deadline as set by `extendPhase`, or `null` when the
   * phase keeps its scheduled end. Stored so an extension survives reloads.
   */
  public get extendedPhaseEndsAt(): Date | null {
    return this.#extendedPhaseEndsAt;
  }

  /**
   * Gives a timed phase `seconds` more: the new deadline is
   * `max(phaseEndsAt, now) + seconds`, so a phase whose time (and submission
   * grace period) has run out reopens. A completed session refuses with
   * SessionAlreadyCompletedError; an instructor-driven phase (no deadline)
   * and a round summary (no timer of its own) with PhaseHasNoTimerError. `seconds` must be a whole number from 1 to
   * MAX_PHASE_EXTENSION_SEC.
   */
  public extendPhase(seconds: number, now: Date): void {
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_PHASE_EXTENSION_SEC) {
      throw new InvalidPhaseExtensionError(seconds);
    }
    if (this.#currentPhase === "completed") {
      throw new SessionAlreadyCompletedError(this.#sessionId.value);
    }
    const phaseEndsAt = this.phaseEndsAt;
    if (phaseEndsAt === null || PHASE_TIMER_FIELD[this.#currentPhase] === null) {
      throw new PhaseHasNoTimerError(this.#currentPhase);
    }
    const fromMs = Math.max(phaseEndsAt.getTime(), now.getTime());
    this.#extendedPhaseEndsAt = new Date(fromMs + seconds * 1000);
  }

  /** The learners still in the session (those who left are not counted). */
  public get participantCount(): number {
    return this.#participants.filter(p => p.leftAt === null).length;
  }

  /** Every learner who joined, in join order, including those who left. */
  public get participants(): readonly Participant[] {
    return this.#participants;
  }

  public get activeRoundNumber(): 1 | 2 | null {
    return this.#activeRoundNumber;
  }

  public get createdAt(): Date {
    return this.#createdAt;
  }

  /** The seed given at creation for Round 1's board, or `null`. */
  public get creationSeed(): string | null {
    return this.#creationSeed;
  }

  /** Whether the game ends with the feedback survey (default true). */
  public get includeSurvey(): boolean {
    return this.#includeSurvey;
  }

  /**
   * The board of the Gameplay Round the current phase belongs to, from its
   * Chain-Mapping through its Round-Summary. `null` outside the rounds, and
   * for a round entered before boards were dealt (legacy sessions).
   */
  public get activeBoard(): RoundBoard | null {
    const roundNumber = PHASE_GAMEPLAY_ROUND[this.#currentPhase];
    return roundNumber === null
      ? null
      : this.boardForRound(roundNumber);
  }

  /** The board dealt for a Gameplay Round, or `null` if none was dealt. */
  public boardForRound(roundNumber: 1 | 2): RoundBoard | null {
    return this.#roundBoards.get(roundNumber) ?? null;
  }

  /** Every dealt round board, in round order, for persistence. */
  public get roundBoards(): readonly RoundBoard[] {
    return [
      ...this.#roundBoards.values(),
    ].sort((a, b) => a.roundNumber - b.roundNumber);
  }

  /**
   * The Gameplay Round whose board must be dealt on entering `phase`: 1 or 2
   * for a round's Chain-Mapping phase, otherwise `null`.
   */
  public static roundEnteredBy(phase: PhaseIdentifier): 1 | 2 | null {
    if (phase === "round-1:chain-mapping") {
      return 1;
    }
    if (phase === "round-2:chain-mapping") {
      return 2;
    }
    return null;
  }

  /**
   * The stored version this session was loaded at (0 for a new session).
   * A save succeeds only while the stored session is still at this version.
   */
  public get version(): number {
    return this.#version;
  }

  /**
   * Moves to the next phase. Entering a round's Chain-Mapping phase stores
   * `board` as that round's board; `board` must be dealt for that round and
   * is not allowed for any other phase. Entering a round without a board
   * leaves the round without one, as in sessions stored before boards.
   */
  public transitionTo(targetPhase: PhaseIdentifier, now: Date, board?: RoundBoard): void {
    const allowedNext = PHASE_TRANSITIONS.get(this.#currentPhase);

    if (allowedNext !== targetPhase) {
      throw new InvalidPhaseTransitionError(this.#currentPhase, targetPhase);
    }

    const enteredRound = GameSession.roundEnteredBy(targetPhase);
    if (board !== undefined && board.roundNumber !== enteredRound) {
      throw new Error(
        `A board for round ${board.roundNumber} cannot be stored on entering phase '${targetPhase}'.`,
      );
    }

    this.#currentPhase = targetPhase;
    this.#phaseStartedAt = now;
    this.#extendedPhaseEndsAt = null;

    if (enteredRound !== null) {
      this.#activeRoundNumber = enteredRound;
      if (board !== undefined) {
        this.#roundBoards.set(enteredRound, board);
      }
    }
  }

  /**
   * Ends the session early: moves from any phase straight to `completed`,
   * the one exception to "next phase only" (`transitionTo`). Any instructor
   * extension of the current phase is dropped, and `completed` has no timer
   * of its own. An already completed session refuses with
   * SessionAlreadyCompletedError.
   */
  public endSession(now: Date): void {
    if (this.#currentPhase === "completed") {
      throw new SessionAlreadyCompletedError(this.#sessionId.value);
    }
    this.#currentPhase = "completed";
    this.#phaseStartedAt = now;
    this.#extendedPhaseEndsAt = null;
  }

  public addParticipant(displayName: string): Participant {
    const participant: Participant = {
      participantId: randomUUID(),
      displayName,
      joinedAt: new Date(),
      leftAt: null,
    };

    this.#participants.push(participant);
    return participant;
  }

  /**
   * Records that a learner left the session at `now`. Leaving again is a
   * no-op that keeps the first `leftAt`. Their chains, votes, assessments and
   * survey response are kept. A participant id unknown to the session is
   * refused with ForbiddenRoleError.
   */
  public leave(participantId: string, now: Date): Participant {
    const index = this.#participants.findIndex(p => p.participantId === participantId);
    const participant = this.#participants[index];
    if (participant === undefined) {
      throw new ForbiddenRoleError("Only a participant of this session can leave it.");
    }
    if (participant.leftAt !== null) {
      return participant;
    }
    const left: Participant = { ...participant, leftAt: now };
    this.#participants[index] = left;
    return left;
  }

  /**
   * The single rule for learners who left: they may still read, but every
   * write (chain submission, peer vote, assessment, survey) is refused with
   * ParticipantHasLeftError (403 PARTICIPANT_HAS_LEFT).
   */
  public assertParticipantHasNotLeft(participantId: string): void {
    if (this.getParticipant(participantId)?.leftAt) {
      throw new ParticipantHasLeftError(participantId);
    }
  }

  public getParticipant(participantId: string): Participant | undefined {
    return this.#participants.find(p => p.participantId === participantId);
  }

  public get chains(): readonly ConceptChain[] {
    return this.#chains;
  }

  /**
   * Records a Concept Chain. Only allowed during a Chain-Mapping phase, for
   * the active round, and no later than `phaseEndsAt` plus the submission
   * grace period. An expired phase stays current (closed) until the
   * instructor transitions it. An instructor-driven phase (no `phaseEndsAt`)
   * accepts chains until then.
   *
   * When the round has a dealt board, every path cell must lie on it, and the
   * recorded chain names the Keyword Cards at its path cells (any keyword ids
   * on `chain` are replaced). A round without a board (legacy sessions) keeps
   * the chain's own keyword ids. Returns the chain as recorded.
   */
  public addChain(chain: ConceptChain, now: Date): ConceptChain {
    this.assertParticipantHasNotLeft(chain.participantId);
    if (!this.isChainMappingPhase()) {
      throw new PhaseClosedForSubmissionsError(this.#currentPhase);
    }
    if (chain.roundNumber !== this.#activeRoundNumber) {
      throw new PhaseClosedForSubmissionsError(this.#currentPhase, {
        requestedRoundNumber: chain.roundNumber,
        activeRoundNumber: this.#activeRoundNumber,
      });
    }
    const phaseEndsAt = this.phaseEndsAt;
    if (phaseEndsAt !== null) {
      const closesAtMs = phaseEndsAt.getTime() + SUBMISSION_GRACE_PERIOD_SEC * 1000;
      if (now.getTime() > closesAtMs) {
        throw new PhaseClosedForSubmissionsError(this.#currentPhase, {
          phaseEndsAt,
          gracePeriodSec: SUBMISSION_GRACE_PERIOD_SEC,
        });
      }
    }
    const placed = this.#placeOnBoard(chain);
    this.#recordChain(placed);
    return placed;
  }

  public getChain(chainId: string): ConceptChain | undefined {
    return this.#chains.find(c => c.chainId === chainId);
  }

  public getChainsForRound(roundNumber: 1 | 2): readonly ConceptChain[] {
    return this.#chains.filter(c => c.roundNumber === roundNumber);
  }

  /**
   * Whether a participant may see classmates' Concept Chains in a Gameplay
   * Round: only from that round's peer-adjudication on (peer-adjudication,
   * round-summary, later rounds, posttest, survey, completed). During the
   * round's chain-mapping, or before it, a participant sees only their own
   * chains so nobody can copy a classmate's chain.
   */
  public mayParticipantSeeClassmatesChains(roundNumber: 1 | 2): boolean {
    const revealPhase: PhaseIdentifier = roundNumber === 1
      ? "round-1:peer-adjudication"
      : "round-2:peer-adjudication";
    return PHASE_ORDER.indexOf(this.#currentPhase) >= PHASE_ORDER.indexOf(revealPhase);
  }

  /**
   * The Concept Chains of a Gameplay Round that `viewer` may see, sorted by
   * submission time, then chain id. The instructor sees every chain in every
   * phase; a participant sees every chain from the round's peer-adjudication
   * on, and only their own before that.
   */
  public getChainsForRoundVisibleTo(
    roundNumber: 1 | 2,
    viewer: ChainViewer,
  ): readonly ConceptChain[] {
    const seesAll = viewer.role === "instructor"
      || this.mayParticipantSeeClassmatesChains(roundNumber);
    const visible = this.getChainsForRound(roundNumber).filter(
      chain => seesAll
        || (viewer.participantId !== undefined
          && chain.participantId === viewer.participantId),
    );
    return [...visible].sort((a, b) => {
      const timeDiff = a.submittedAt.getTime() - b.submittedAt.getTime();
      if (timeDiff !== 0)
        return timeDiff;
      return a.chainId < b.chainId
        ? -1
        : a.chainId > b.chainId
          ? 1
          : 0;
    });
  }

  public isChainMappingPhase(): boolean {
    return (
      this.#currentPhase === "round-1:chain-mapping"
      || this.#currentPhase === "round-2:chain-mapping"
    );
  }

  /** Every participant's Assessment Attempts, for persistence. */
  public get assessmentAttempts(): readonly AssessmentAttempt[] {
    const attempts: AssessmentAttempt[] = [];
    for (const byStage of this.#assessments.values()) {
      attempts.push(...byStage.values());
    }
    return attempts;
  }

  public submitAssessment(
    participantId: string,
    stage: AssessmentStage,
    answers: ReadonlyMap<string, McqAnswerChoice>,
  ): AssessmentAttempt {
    this.assertParticipantHasNotLeft(participantId);
    if (this.getAssessment(participantId, stage)) {
      throw new AssessmentAlreadySubmittedError(participantId, stage);
    }

    const attempt: AssessmentAttempt = {
      participantId,
      stage,
      answers,
      submittedAt: new Date(),
    };

    this.#recordAssessment(attempt);
    return attempt;
  }

  #recordAssessment(attempt: AssessmentAttempt): void {
    let byStage = this.#assessments.get(attempt.participantId);
    if (!byStage) {
      byStage = new Map();
      this.#assessments.set(attempt.participantId, byStage);
    }
    byStage.set(attempt.stage, attempt);
  }

  public getAssessment(
    participantId: string,
    stage: AssessmentStage,
  ): AssessmentAttempt | undefined {
    return this.#assessments.get(participantId)?.get(stage);
  }

  /** Every participant's perception survey response, for persistence. */
  public get surveyResponses(): readonly SurveyResponse[] {
    return Array.from(this.#surveyResponses.values());
  }

  public submitSurvey(
    participantId: string,
    responses: ReadonlyMap<string, LikertRating>,
    comments?: string,
  ): SurveyResponse {
    this.assertParticipantHasNotLeft(participantId);
    if (this.#surveyResponses.has(participantId)) {
      throw new SurveyAlreadySubmittedError(participantId, this.#sessionId.value);
    }

    const surveyResponse: SurveyResponse = {
      participantId,
      responses,
      ...(comments !== undefined && { comments }),
      submittedAt: new Date(),
    };

    this.#surveyResponses.set(participantId, surveyResponse);
    return surveyResponse;
  }

  public getSurveyResponse(participantId: string): SurveyResponse | undefined {
    return this.#surveyResponses.get(participantId);
  }

  /**
   * Fills omitted timer fields from the defaults. An explicit `null` is kept
   * (instructor-driven phase). Does not validate: stored sessions are loaded
   * as they were saved.
   */
  static #resolveTimerConfig(
    overrides: Partial<SessionTimerConfig> | undefined,
  ): SessionTimerConfig {
    const resolved: Record<keyof SessionTimerConfig, number | null> = { ...DEFAULT_TIMER_CONFIG };
    for (const field of TIMER_FIELDS) {
      const value = overrides?.[field];
      if (value !== undefined) {
        resolved[field] = value;
      }
    }
    return resolved;
  }

  /**
   * A new session's timer config may only name known fields, each either
   * `null` (instructor-driven) or a whole number of seconds from 1 up to
   * MAX_TIMER_DURATION_SEC.
   */
  static #assertValidTimerConfig(timerConfig: unknown): void {
    if (timerConfig === undefined) {
      return;
    }
    if (timerConfig === null || typeof timerConfig !== "object" || Array.isArray(timerConfig)) {
      throw new InvalidTimerConfigError("timerConfig", timerConfig);
    }
    for (const [field, value] of Object.entries(timerConfig)) {
      if (!(TIMER_FIELDS as readonly string[]).includes(field)) {
        throw new InvalidTimerConfigError(field, value);
      }
      const isValidDuration = Number.isInteger(value)
        && (value as number) >= 1
        && (value as number) <= MAX_TIMER_DURATION_SEC;
      if (value !== null && !isValidDuration) {
        throw new InvalidTimerConfigError(field, value);
      }
    }
  }

  #currentPhaseDurationSec(): number | null {
    const field = PHASE_TIMER_FIELD[this.#currentPhase];
    if (field === null) {
      return 0;
    }
    return this.#timerConfig[field];
  }

  /**
   * Checks a chain's path against its round's board and returns the chain
   * naming the Keyword Cards at its path cells. Throws
   * ChainTopologyInvalidError for a cell outside the board. A round without a
   * board returns the chain unchanged.
   */
  #placeOnBoard(chain: ConceptChain): ConceptChain {
    const board = this.boardForRound(chain.roundNumber);
    if (board === null) {
      return chain;
    }
    const keywordIds = chain.path.map((cell, index) => {
      const card = Number.isInteger(cell.row) && Number.isInteger(cell.col)
        && cell.row >= 0 && cell.row < board.rows
        && cell.col >= 0 && cell.col < board.cols
        ? board.cells[cell.row]?.[cell.col]
        : undefined;
      if (card === undefined) {
        throw new ChainTopologyInvalidError(
          `Cell at position ${index} (row ${cell.row}, col ${cell.col}) is outside the ${board.rows}×${board.cols} board`,
        );
      }
      return card.id;
    });
    return chain.withKeywordIds(keywordIds);
  }

  /**
   * Appends a chain unless its participant already submitted the same chain
   * in the same round: the same cells in the same or exactly reverse order.
   * The narrative and keywords are ignored. Other participants may submit
   * the same chain.
   */
  #recordChain(chain: ConceptChain): void {
    const repeated = this.#chains.find(existing =>
      existing.participantId === chain.participantId
      && existing.roundNumber === chain.roundNumber
      && GameSession.#visitsSameCells(existing.path, chain.path),
    );
    if (repeated) {
      throw new ChainAlreadySubmittedError(chain.participantId, chain.roundNumber, repeated.chainId);
    }
    this.#chains.push(chain);
  }

  static #visitsSameCells(a: readonly GridCoord[], b: readonly GridCoord[]): boolean {
    if (a.length !== b.length) {
      return false;
    }
    const sameCell = (p: GridCoord, q: GridCoord) => p.row === q.row && p.col === q.col;
    const forward = a.every((cell, i) => sameCell(cell, b[i]!));
    return forward || a.every((cell, i) => sameCell(cell, b[b.length - 1 - i]!));
  }
}
