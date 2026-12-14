import type { SQL } from "drizzle-orm";
import type { GameSessionRepositoryPort } from "../../../application/ports/outbound/persistence/game-session-repository.port.js";
import type { ChainVerdict, ConceptChainSnapshot, PeerVote } from "../../../domain/game-session/concept-chain.js";
import type {
  AssessmentAttempt,
  GameSessionSnapshot,
  LikertRating,
  McqAnswerChoice,
  SurveyResponse,
} from "../../../domain/game-session/game-session.types.js";
import type { RoomCode } from "../../../domain/game-session/room-code.js";
import type { RoundBoard } from "../../../domain/game-session/round-board.types.js";
import type { SessionId } from "../../../domain/game-session/session-id.js";
import type { PostgresDatabase, PostgresDatabaseSource } from "./postgres-database.types.js";
import { and, asc, eq, sql } from "drizzle-orm";
import { ConcurrentUpdateConflictError } from "../../../domain/errors/domain-errors.js";
import { GameSession } from "../../../domain/game-session/game-session.js";
import { GameSessionRows } from "./game-session-rows.js";
import {
  assessmentAnswers,
  assessmentAttempts,
  chainPeerVotes,
  chainVerdicts,
  conceptChainPath,
  conceptChains,
  gameSessions,
  roundBoardCells,
  roundBoards,
  sessionParticipants,
  surveyRatings,
  surveyResponses,
} from "./schema.js";

const NUL = "\u0000";

type GameSessionRow = typeof gameSessions.$inferSelect;
type GameSessionHeader = Omit<typeof gameSessions.$inferInsert, "id" | "version">;

/**
 * Game Sessions in plain tables: one `game_sessions` header row holding every
 * scalar and the optimistic-concurrency `version`, and one child table per
 * list (participants, round boards and their cells, Concept Chains with their
 * paths, peer votes and verdicts, Assessment Attempts and their answers,
 * survey responses and their ratings), ordered by `position`.
 *
 * A save is one transaction whose first statement is the version-guarded
 * header update; when it matches no row the save is a conflict and nothing is
 * written. Then only the child rows that differ from the ones this
 * repository loaded the session object with are upserted: a learner's action
 * usually writes one to three rows. A session object this repository did not
 * load or save (or one whose rows were removed, which the domain never does)
 * has its child rows deleted and written again whole instead.
 */
export class PostgresGameSessionRepository implements GameSessionRepositoryPort {
  readonly #source: () => PostgresDatabase;
  /** The child rows each session object was loaded, created or last saved with: the baseline a save diffs against. */
  readonly #loadedRows = new WeakMap<GameSession, GameSessionRows>();

  public constructor(db: PostgresDatabaseSource) {
    this.#source = typeof db === "function"
      ? db
      : () => db;
  }

  /** The current database, read per call so a reopened pool is picked up. */
  get #db(): PostgresDatabase {
    return this.#source();
  }

  /** Stores a new session at version 0, header and children in one transaction. */
  public async create(session: GameSession): Promise<void> {
    const snapshot = session.toSnapshot();
    const rows = GameSessionRows.fromSnapshot(snapshot);
    await this.#db.transaction(async (tx) => {
      await tx.insert(gameSessions).values({
        id: snapshot.sessionId,
        ...PostgresGameSessionRepository.#toHeader(snapshot),
        version: 0,
      });
      await rows.insertAll(tx);
    });
    this.#loadedRows.set(session, rows);
  }

  public async findById(sessionId: SessionId): Promise<GameSession | null> {
    if (!PostgresGameSessionRepository.#isStorableText(sessionId.value)) {
      return null;
    }
    return this.#load(eq(gameSessions.id, sessionId.value));
  }

  public async findByRoomCode(roomCode: RoomCode): Promise<GameSession | null> {
    if (!PostgresGameSessionRepository.#isStorableText(roomCode.value)) {
      return null;
    }
    return this.#load(eq(gameSessions.roomCode, roomCode.value));
  }

  /**
   * Saves the session only if the stored copy is still at the version it was
   * loaded at, storing version + 1. Throws ConcurrentUpdateConflictError,
   * having written nothing, if another save got there first or the session
   * is not stored.
   */
  public async update(session: GameSession): Promise<void> {
    const snapshot = session.toSnapshot();
    const expectedVersion = snapshot.version;
    const rows = GameSessionRows.fromSnapshot(snapshot);
    if (!PostgresGameSessionRepository.#isStorableText(snapshot.sessionId)) {
      throw new ConcurrentUpdateConflictError(snapshot.sessionId, expectedVersion);
    }
    await this.#db.transaction(async (tx) => {
      // First statement: it also takes the header's row lock, so concurrent
      // savers of one session queue here, always in the same lock order.
      const updated = await tx
        .update(gameSessions)
        .set({
          ...PostgresGameSessionRepository.#toHeader(snapshot),
          version: sql`${gameSessions.version} + 1`,
        })
        .where(and(eq(gameSessions.id, snapshot.sessionId), eq(gameSessions.version, expectedVersion)))
        .returning({ id: gameSessions.id });
      if (updated.length === 0) {
        throw new ConcurrentUpdateConflictError(snapshot.sessionId, expectedVersion);
      }
      const baseline = this.#loadedRows.get(session);
      if (!baseline || !(await rows.writeChangesSince(baseline, tx))) {
        await PostgresGameSessionRepository.#deleteChildren(tx, snapshot.sessionId);
        await rows.insertAll(tx);
      }
    });
    this.#loadedRows.set(session, rows);
  }

  /** Reads the header and every child row in one snapshot of the database, so a concurrent save is never half seen. */
  async #load(where: SQL | undefined): Promise<GameSession | null> {
    const session = await this.#db.transaction(async (tx) => {
      const [header] = await tx.select().from(gameSessions).where(where);
      if (!header) {
        return null;
      }
      return GameSession.fromSnapshot(await PostgresGameSessionRepository.#readSnapshot(tx, header));
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    if (session) {
      this.#loadedRows.set(session, GameSessionRows.fromSnapshot(session.toSnapshot()));
    }
    return session;
  }

  static async #readSnapshot(tx: PostgresDatabase, header: GameSessionRow): Promise<GameSessionSnapshot> {
    const id = header.id;
    const participants = await tx.select().from(sessionParticipants).where(eq(sessionParticipants.sessionId, id)).orderBy(asc(sessionParticipants.position));
    const boards = await tx.select().from(roundBoards).where(eq(roundBoards.sessionId, id)).orderBy(asc(roundBoards.position));
    const cells = await tx.select().from(roundBoardCells).where(eq(roundBoardCells.sessionId, id)).orderBy(asc(roundBoardCells.row), asc(roundBoardCells.col));
    const chains = await tx.select().from(conceptChains).where(eq(conceptChains.sessionId, id)).orderBy(asc(conceptChains.position));
    const pathSteps = await tx.select().from(conceptChainPath).where(eq(conceptChainPath.sessionId, id)).orderBy(asc(conceptChainPath.position));
    const votes = await tx.select().from(chainPeerVotes).where(eq(chainPeerVotes.sessionId, id)).orderBy(asc(chainPeerVotes.position));
    const verdicts = await tx.select().from(chainVerdicts).where(eq(chainVerdicts.sessionId, id));
    const attempts = await tx.select().from(assessmentAttempts).where(eq(assessmentAttempts.sessionId, id)).orderBy(asc(assessmentAttempts.position));
    const answers = await tx.select().from(assessmentAnswers).where(eq(assessmentAnswers.sessionId, id)).orderBy(asc(assessmentAnswers.position));
    const responses = await tx.select().from(surveyResponses).where(eq(surveyResponses.sessionId, id)).orderBy(asc(surveyResponses.position));
    const ratings = await tx.select().from(surveyRatings).where(eq(surveyRatings.sessionId, id)).orderBy(asc(surveyRatings.position));

    return {
      sessionId: header.id,
      roomCode: header.roomCode,
      packId: header.packId,
      packVersion: header.packVersion,
      ownerAccountId: header.ownerAccountId,
      mode: header.mode,
      adjudicationMode: header.adjudicationMode,
      timerConfig: {
        pretestSec: header.pretestSec,
        trialOrientationSec: header.trialOrientationSec,
        roundMappingSec: header.roundMappingSec,
        roundAdjudicationSec: header.roundAdjudicationSec,
        posttestSec: header.posttestSec,
        feedbackSurveySec: header.feedbackSurveySec,
      },
      currentPhase: header.currentPhase,
      phaseStartedAt: header.phaseStartedAt,
      extendedPhaseEndsAt: header.extendedPhaseEndsAt,
      participants: participants.map(participant => ({
        participantId: participant.participantId,
        displayName: participant.displayName,
        joinedAt: participant.joinedAt,
        leftAt: participant.leftAt,
      })),
      activeRoundNumber: header.activeRoundNumber as GameSessionSnapshot["activeRoundNumber"],
      createdAt: header.createdAt,
      creationSeed: header.creationSeed,
      includeSurvey: header.includeSurvey,
      chains: chains.map((chain): ConceptChainSnapshot => {
        const verdict = verdicts.find(row => row.chainId === chain.chainId);
        return {
          chainId: chain.chainId,
          participantId: chain.participantId,
          roundNumber: chain.roundNumber as ConceptChainSnapshot["roundNumber"],
          path: pathSteps
            .filter(step => step.chainId === chain.chainId)
            .map(step => ({ row: step.row, col: step.col })),
          keywordIds: chain.keywordIds,
          narrativeExplanation: chain.narrativeExplanation,
          stepRationales: chain.stepRationales,
          status: chain.status,
          peerVotes: votes
            .filter(vote => vote.chainId === chain.chainId)
            .map((vote): PeerVote => ({
              voterParticipantId: vote.voterParticipantId,
              decision: vote.decision,
              ...(vote.comment !== null && { comment: vote.comment }),
              votedAt: vote.votedAt,
            })),
          verdict: verdict
            ? {
              isApproved: verdict.isApproved,
              isLocked: verdict.isLocked,
              ...(verdict.feedback !== null && { feedback: verdict.feedback }),
              ...(verdict.qualityScore !== null && { qualityScore: verdict.qualityScore }),
              decidedBy: verdict.decidedBy,
              decidedAt: verdict.decidedAt,
            } satisfies ChainVerdict
            : null,
          submittedAt: chain.submittedAt,
        };
      }),
      assessments: attempts.map((attempt): AssessmentAttempt => ({
        participantId: attempt.participantId,
        stage: attempt.stage,
        answers: new Map(answers
          .filter(answer => answer.participantId === attempt.participantId && answer.stage === attempt.stage)
          .map(answer => [
            answer.questionId,
            (answer.selectedIndex ?? "I_DONT_KNOW") as McqAnswerChoice,
          ])),
        submittedAt: attempt.submittedAt,
      })),
      surveyResponses: responses.map((response): SurveyResponse => ({
        participantId: response.participantId,
        responses: new Map(ratings
          .filter(rating => rating.participantId === response.participantId)
          .map(rating => [rating.itemId, rating.rating as LikertRating])),
        ...(response.comments !== null && { comments: response.comments }),
        submittedAt: response.submittedAt,
      })),
      roundBoards: boards.map((board): RoundBoard => ({
        roundNumber: board.roundNumber as RoundBoard["roundNumber"],
        seed: board.seed,
        rows: board.rows,
        cols: board.cols,
        minChainLength: board.minChainLength,
        cells: Array.from({ length: board.rows }, (_, row) => cells
          .filter(cell => cell.roundNumber === board.roundNumber && cell.row === row)
          .map(cell => ({
            id: cell.cardId,
            verbatimLabel: cell.verbatimLabel,
            displayLabel: cell.displayLabel,
            aliases: cell.aliases,
            domainId: cell.domainId,
            summary: cell.summary,
          }))),
      })),
      version: header.version,
    };
  }

  /** Every header column except the id and the version, which create and update set themselves. */
  static #toHeader(snapshot: GameSessionSnapshot): GameSessionHeader {
    return {
      roomCode: snapshot.roomCode,
      packId: snapshot.packId,
      packVersion: snapshot.packVersion,
      ownerAccountId: snapshot.ownerAccountId,
      mode: snapshot.mode,
      adjudicationMode: snapshot.adjudicationMode,
      pretestSec: snapshot.timerConfig.pretestSec,
      trialOrientationSec: snapshot.timerConfig.trialOrientationSec,
      roundMappingSec: snapshot.timerConfig.roundMappingSec,
      roundAdjudicationSec: snapshot.timerConfig.roundAdjudicationSec,
      posttestSec: snapshot.timerConfig.posttestSec,
      feedbackSurveySec: snapshot.timerConfig.feedbackSurveySec,
      currentPhase: snapshot.currentPhase,
      phaseStartedAt: snapshot.phaseStartedAt,
      extendedPhaseEndsAt: snapshot.extendedPhaseEndsAt,
      activeRoundNumber: snapshot.activeRoundNumber,
      createdAt: snapshot.createdAt,
      creationSeed: snapshot.creationSeed,
      includeSurvey: snapshot.includeSurvey,
    };
  }

  /** Deletes every child row of the session; the grandchildren go by cascade. */
  static async #deleteChildren(tx: PostgresDatabase, sessionId: string): Promise<void> {
    await tx.delete(sessionParticipants).where(eq(sessionParticipants.sessionId, sessionId));
    await tx.delete(roundBoards).where(eq(roundBoards.sessionId, sessionId));
    await tx.delete(conceptChains).where(eq(conceptChains.sessionId, sessionId));
    await tx.delete(assessmentAttempts).where(eq(assessmentAttempts.sessionId, sessionId));
    await tx.delete(surveyResponses).where(eq(surveyResponses.sessionId, sessionId));
  }

  /** Postgres `text` cannot hold NUL (error 22021), so no stored value contains one. */
  static #isStorableText(value: string): boolean {
    return !value.includes(NUL);
  }
}
