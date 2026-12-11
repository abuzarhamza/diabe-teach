import type { PgTable } from "drizzle-orm/pg-core";
import type { GameSessionSnapshot } from "../../../domain/game-session/game-session.types.js";
import type { PostgresDatabase } from "./postgres-database.types.js";
import { isDeepStrictEqual } from "node:util";
import { getColumns, sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import {
  assessmentAnswers,
  assessmentAttempts,
  chainPeerVotes,
  chainVerdicts,
  conceptChainPath,
  conceptChains,
  roundBoardCells,
  roundBoards,
  sessionParticipants,
  surveyRatings,
  surveyResponses,
} from "./schema.js";

type Row = Readonly<Record<string, unknown>>;

/** One child table's rows for a session, each under its primary-key text. */
interface TableRows {
  readonly table: PgTable;
  readonly rows: ReadonlyMap<string, Row>;
}

/**
 * Every child row of one Game Session (everything but the `game_sessions`
 * header), built from a snapshot, parents before children. Comparing the rows
 * of the snapshot a session was loaded at with the rows of the snapshot being
 * saved gives the few rows a save must write.
 */
export class GameSessionRows {
  readonly #tables: readonly TableRows[];

  private constructor(tables: readonly TableRows[]) {
    this.#tables = tables;
  }

  public static fromSnapshot(snapshot: GameSessionSnapshot): GameSessionRows {
    const sessionId = snapshot.sessionId;
    const participants: (typeof sessionParticipants.$inferInsert)[] = snapshot.participants.map((participant, position) => ({
      sessionId,
      participantId: participant.participantId,
      position,
      displayName: participant.displayName,
      joinedAt: participant.joinedAt,
      leftAt: participant.leftAt,
    }));
    const boards: (typeof roundBoards.$inferInsert)[] = snapshot.roundBoards.map((board, position) => ({
      sessionId,
      roundNumber: board.roundNumber,
      position,
      seed: board.seed,
      rows: board.rows,
      cols: board.cols,
      minChainLength: board.minChainLength,
    }));
    const cells: (typeof roundBoardCells.$inferInsert)[] = snapshot.roundBoards.flatMap(board => board.cells.flatMap((cards, row) =>
      cards.map((card, col) => ({
        sessionId,
        roundNumber: board.roundNumber,
        row,
        col,
        cardId: card.id,
        verbatimLabel: card.verbatimLabel,
        displayLabel: card.displayLabel,
        aliases: [...card.aliases],
        domainId: card.domainId,
        summary: card.summary,
      }))));
    const chains: (typeof conceptChains.$inferInsert)[] = snapshot.chains.map((chain, position) => ({
      sessionId,
      chainId: chain.chainId,
      position,
      participantId: chain.participantId,
      roundNumber: chain.roundNumber,
      narrativeExplanation: chain.narrativeExplanation,
      status: chain.status,
      submittedAt: chain.submittedAt,
      keywordIds: [...chain.keywordIds],
      stepRationales: [...chain.stepRationales],
    }));
    const pathSteps: (typeof conceptChainPath.$inferInsert)[] = snapshot.chains.flatMap(chain => chain.path.map((coord, position) => ({
      sessionId,
      chainId: chain.chainId,
      position,
      row: coord.row,
      col: coord.col,
    })));
    const votes: (typeof chainPeerVotes.$inferInsert)[] = snapshot.chains.flatMap(chain => chain.peerVotes.map((vote, position) => ({
      sessionId,
      chainId: chain.chainId,
      voterParticipantId: vote.voterParticipantId,
      position,
      decision: vote.decision,
      comment: vote.comment ?? null,
      votedAt: vote.votedAt,
    })));
    const verdicts: (typeof chainVerdicts.$inferInsert)[] = snapshot.chains.flatMap(chain => chain.verdict
      ? [
          {
            sessionId,
            chainId: chain.chainId,
            isApproved: chain.verdict.isApproved,
            isLocked: chain.verdict.isLocked,
            feedback: chain.verdict.feedback ?? null,
            qualityScore: chain.verdict.qualityScore ?? null,
            decidedBy: chain.verdict.decidedBy,
            decidedAt: chain.verdict.decidedAt,
          },
        ]
      : []);
    const attempts: (typeof assessmentAttempts.$inferInsert)[] = snapshot.assessments.map((attempt, position) => ({
      sessionId,
      participantId: attempt.participantId,
      stage: attempt.stage,
      position,
      submittedAt: attempt.submittedAt,
    }));
    const answers: (typeof assessmentAnswers.$inferInsert)[] = snapshot.assessments.flatMap(attempt =>
      [...attempt.answers].map(([questionId, choice], position) => ({
        sessionId,
        participantId: attempt.participantId,
        stage: attempt.stage,
        questionId,
        position,
        selectedIndex: choice === "I_DONT_KNOW"
          ? null
          : choice,
      })));
    const responses: (typeof surveyResponses.$inferInsert)[] = snapshot.surveyResponses.map((response, position) => ({
      sessionId,
      participantId: response.participantId,
      position,
      comments: response.comments ?? null,
      submittedAt: response.submittedAt,
    }));
    const ratings: (typeof surveyRatings.$inferInsert)[] = snapshot.surveyResponses.flatMap(response =>
      [...response.responses].map(([itemId, rating], position) => ({
        sessionId,
        participantId: response.participantId,
        itemId,
        position,
        rating,
      })));

    // Parents before children, so inserts satisfy the foreign keys.
    return new GameSessionRows([
      GameSessionRows.#keyed(sessionParticipants, participants),
      GameSessionRows.#keyed(roundBoards, boards),
      GameSessionRows.#keyed(roundBoardCells, cells),
      GameSessionRows.#keyed(conceptChains, chains),
      GameSessionRows.#keyed(conceptChainPath, pathSteps),
      GameSessionRows.#keyed(chainPeerVotes, votes),
      GameSessionRows.#keyed(chainVerdicts, verdicts),
      GameSessionRows.#keyed(assessmentAttempts, attempts),
      GameSessionRows.#keyed(assessmentAnswers, answers),
      GameSessionRows.#keyed(surveyResponses, responses),
      GameSessionRows.#keyed(surveyRatings, ratings),
    ]);
  }

  /** Inserts every row, for a session whose header is written and which has no child rows yet. */
  public async insertAll(tx: PostgresDatabase): Promise<void> {
    for (const { table, rows } of this.#tables) {
      if (rows.size > 0) {
        await tx.insert(table).values([
          ...rows.values(),
        ] as never);
      }
    }
  }

  /**
   * Writes the rows that are new or changed since `baseline` (the rows the
   * session was loaded with), each table's in one upsert on its primary key.
   * Returns false, having written nothing, when a baseline row is gone: the
   * domain only appends or changes rows, so the caller rewrites the session.
   */
  public async writeChangesSince(baseline: GameSessionRows, tx: PostgresDatabase): Promise<boolean> {
    const changes = this.#tables.map(({ table, rows }, index) => {
      const before = baseline.#tables[index]!.rows;
      return {
        table,
        removed: [
          ...before.keys(),
        ].some(key => !rows.has(key)),
        written: [...rows].filter(([key, row]) => !isDeepStrictEqual(before.get(key), row)).map(([, row]) => row),
      };
    });
    if (changes.some(change => change.removed)) {
      return false;
    }
    for (const { table, written } of changes) {
      if (written.length > 0) {
        await GameSessionRows.#upsert(tx, table, written);
      }
    }
    return true;
  }

  static async #upsert(tx: PostgresDatabase, table: PgTable, rows: readonly Row[]): Promise<void> {
    const keyNames = GameSessionRows.#primaryKeyNames(table);
    const columns = getColumns(table);
    const target = Object.values(columns).filter(column => keyNames.includes(column.name));
    const set = Object.fromEntries(Object.entries(columns)
      .filter(([, column]) => !keyNames.includes(column.name))
      .map(([key, column]) => [key, sql`excluded.${sql.identifier(column.name)}`]));
    await tx.insert(table).values(rows as never).onConflictDoUpdate({ target, set: set as never });
  }

  static #keyed(table: PgTable, rows: readonly Row[]): TableRows {
    const keyNames = GameSessionRows.#primaryKeyNames(table);
    const keyProperties = Object.entries(getColumns(table))
      .filter(([, column]) => keyNames.includes(column.name))
      .map(([key]) => key);
    return {
      table,
      rows: new Map(rows.map(row => [
        JSON.stringify(keyProperties.map(key => row[key])),
        row,
      ])),
    };
  }

  /** The database names of the table's primary-key columns. */
  static #primaryKeyNames(table: PgTable): readonly string[] {
    return getTableConfig(table).primaryKeys.flatMap(key => key.columns.map(column => column.name));
  }
}
