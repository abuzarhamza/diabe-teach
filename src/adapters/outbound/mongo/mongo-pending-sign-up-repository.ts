import type { Connection, Model } from "mongoose";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { PendingSignUpRepositoryPort } from "../../../application/ports/outbound/persistence/pending-sign-up-repository.port.js";
import type {
  MongoPendingSignUpConnectionConfig,
  MongoPendingSignUpRepositoryOptions,
  PendingSignUpCollectionLike,
  PendingSignUpDocument,
} from "./mongo-pending-sign-up-repository.types.js";
import { SilentLogger } from "../../../application/services/silent-logger.js";
import { PendingSignUpChangedError } from "../../../domain/errors/domain-errors.js";
import { PendingSignUp } from "../../../domain/pending-sign-up/pending-sign-up.js";
import { DEFAULT_MONGODB_DB_NAME } from "./curriculum-pack.schema.js";
import { MongoConnectionManager } from "./mongo-client-singleton.js";
import {
  PENDING_SIGN_UP_MODEL_NAME,
  PENDING_SIGN_UPS_COLLECTION,
  pendingSignUpSchema,
} from "./pending-sign-up.schema.js";

const DUPLICATE_KEY_ERROR_CODE = 11000;

/** Pending Sign-ups in the `pending_sign_ups` collection (one document each). */
export class MongoPendingSignUpRepository implements PendingSignUpRepositoryPort {
  public static readonly modelName = PENDING_SIGN_UP_MODEL_NAME;
  public static readonly collectionName = PENDING_SIGN_UPS_COLLECTION;

  readonly #getCollection: () => Promise<PendingSignUpCollectionLike>;

  public constructor(options: MongoPendingSignUpRepositoryOptions) {
    this.#getCollection = options.getCollection;
  }

  public static getModel(connection: Connection): Model<PendingSignUpDocument> {
    return (
      (connection.models[PENDING_SIGN_UP_MODEL_NAME] as Model<PendingSignUpDocument> | undefined)
      ?? connection.model<PendingSignUpDocument>(
        PENDING_SIGN_UP_MODEL_NAME,
        pendingSignUpSchema,
        PENDING_SIGN_UPS_COLLECTION,
      )
    );
  }

  public static fromConfig(
    config: MongoPendingSignUpConnectionConfig,
    logger: LoggerPort = new SilentLogger(),
  ): MongoPendingSignUpRepository {
    return new MongoPendingSignUpRepository({
      getCollection: async () => {
        if (!config.mongoUri) {
          throw new Error("MONGODB_URI environment variable is required for pending sign-ups.");
        }
        const connection = await MongoConnectionManager.getConnection(
          config.mongoUri,
          config.mongoDbName ?? DEFAULT_MONGODB_DB_NAME,
          logger,
        );
        const model = MongoPendingSignUpRepository.getModel(connection);
        // Builds the unique email and TTL indexes (once per model) before any write.
        await model.init();
        return {
          findOne: async filter =>
            model.findOne(filter).lean<PendingSignUpDocument | null>().exec(),
          create: async (doc) => {
            await model.create(doc);
          },
          replaceOne: async (filter, doc) => {
            const result = await model.replaceOne(filter, doc).exec();
            return result.matchedCount;
          },
          deleteOne: async (filter) => {
            await model.deleteOne(filter).exec();
          },
          deleteMany: async (filter) => {
            const result = await model.deleteMany(filter).exec();
            return result.deletedCount;
          },
        };
      },
    });
  }

  public async findByEmail(email: string): Promise<PendingSignUp | null> {
    const collection = await this.#getCollection();
    const doc = await collection.findOne({ email });
    return doc
      ? MongoPendingSignUpRepository.#toDomain(doc)
      : null;
  }

  public async create(pendingSignUp: PendingSignUp): Promise<void> {
    const collection = await this.#getCollection();
    try {
      await collection.create(MongoPendingSignUpRepository.#toDocument(pendingSignUp, 0));
    }
    catch (error) {
      if ((error as { code?: unknown } | null)?.code === DUPLICATE_KEY_ERROR_CODE) {
        throw new PendingSignUpChangedError();
      }
      throw error;
    }
  }

  public async update(pendingSignUp: PendingSignUp): Promise<void> {
    const collection = await this.#getCollection();
    const matched = await collection.replaceOne(
      { email: pendingSignUp.email, version: pendingSignUp.version },
      MongoPendingSignUpRepository.#toDocument(pendingSignUp, pendingSignUp.version + 1),
    );
    if (matched === 0) {
      throw new PendingSignUpChangedError();
    }
  }

  public async delete(email: string): Promise<void> {
    const collection = await this.#getCollection();
    await collection.deleteOne({ email });
  }

  /**
   * The TTL index also removes expired documents by itself (within about a
   * minute of `expiresAt`); this catches any it has not reached yet.
   */
  public async deleteExpired(now: Date): Promise<number> {
    const collection = await this.#getCollection();
    return collection.deleteMany({
      expiresAt: { $lte: now },
    });
  }

  static #toDocument(pendingSignUp: PendingSignUp, version: number): PendingSignUpDocument {
    const props = pendingSignUp.toProps();
    return {
      email: props.email,
      passwordHash: props.passwordHash,
      codeHash: props.codeHash,
      codeCiphertext: props.codeCiphertext,
      wrongTries: props.wrongTries,
      sentAt: [...props.sentAt],
      lastSentAt: props.lastSentAt,
      lastMessageId: props.lastMessageId,
      createdAt: props.createdAt,
      expiresAt: props.expiresAt,
      version,
    };
  }

  static #toDomain(doc: PendingSignUpDocument): PendingSignUp {
    return PendingSignUp.rehydrate({
      email: doc.email,
      passwordHash: doc.passwordHash,
      codeHash: doc.codeHash,
      codeCiphertext: doc.codeCiphertext,
      wrongTries: doc.wrongTries ?? 0,
      sentAt: doc.sentAt ?? [],
      lastSentAt: doc.lastSentAt ?? null,
      lastMessageId: doc.lastMessageId ?? null,
      createdAt: doc.createdAt,
      expiresAt: doc.expiresAt,
      version: doc.version ?? 0,
    });
  }
}
