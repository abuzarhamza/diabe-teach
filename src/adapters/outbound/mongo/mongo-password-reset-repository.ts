import type { Connection, Model } from "mongoose";
import type { LoggerPort } from "../../../application/ports/outbound/logger.port.js";
import type { PasswordResetRepositoryPort } from "../../../application/ports/outbound/persistence/password-reset-repository.port.js";
import type {
  MongoPasswordResetConnectionConfig,
  MongoPasswordResetRepositoryOptions,
  PasswordResetCollectionLike,
  PasswordResetDocument,
} from "./mongo-password-reset-repository.types.js";
import { SilentLogger } from "../../../application/services/silent-logger.js";
import { PasswordResetChangedError } from "../../../domain/errors/domain-errors.js";
import { PasswordReset } from "../../../domain/password-reset/password-reset.js";
import { DEFAULT_MONGODB_DB_NAME } from "./curriculum-pack.schema.js";
import { MongoConnectionManager } from "./mongo-client-singleton.js";
import {
  PASSWORD_RESET_MODEL_NAME,
  PASSWORD_RESETS_COLLECTION,
  passwordResetSchema,
} from "./password-reset.schema.js";

const DUPLICATE_KEY_ERROR_CODE = 11000;

/** Password Resets in the `password_resets` collection (one document each). */
export class MongoPasswordResetRepository implements PasswordResetRepositoryPort {
  public static readonly modelName = PASSWORD_RESET_MODEL_NAME;
  public static readonly collectionName = PASSWORD_RESETS_COLLECTION;

  readonly #getCollection: () => Promise<PasswordResetCollectionLike>;

  public constructor(options: MongoPasswordResetRepositoryOptions) {
    this.#getCollection = options.getCollection;
  }

  public static getModel(connection: Connection): Model<PasswordResetDocument> {
    return (
      (connection.models[PASSWORD_RESET_MODEL_NAME] as Model<PasswordResetDocument> | undefined)
      ?? connection.model<PasswordResetDocument>(
        PASSWORD_RESET_MODEL_NAME,
        passwordResetSchema,
        PASSWORD_RESETS_COLLECTION,
      )
    );
  }

  public static fromConfig(
    config: MongoPasswordResetConnectionConfig,
    logger: LoggerPort = new SilentLogger(),
  ): MongoPasswordResetRepository {
    return new MongoPasswordResetRepository({
      getCollection: async () => {
        if (!config.mongoUri) {
          throw new Error("MONGODB_URI environment variable is required for password resets.");
        }
        const connection = await MongoConnectionManager.getConnection(
          config.mongoUri,
          config.mongoDbName ?? DEFAULT_MONGODB_DB_NAME,
          logger,
        );
        const model = MongoPasswordResetRepository.getModel(connection);
        // Builds the unique email and TTL indexes (once per model) before any write.
        await model.init();
        return {
          findOne: async filter =>
            model.findOne(filter).lean<PasswordResetDocument | null>().exec(),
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

  public async findByEmail(email: string): Promise<PasswordReset | null> {
    const collection = await this.#getCollection();
    const doc = await collection.findOne({ email });
    return doc
      ? MongoPasswordResetRepository.#toDomain(doc)
      : null;
  }

  public async create(passwordReset: PasswordReset): Promise<void> {
    const collection = await this.#getCollection();
    try {
      await collection.create(MongoPasswordResetRepository.#toDocument(passwordReset, 0));
    }
    catch (error) {
      if ((error as { code?: unknown } | null)?.code === DUPLICATE_KEY_ERROR_CODE) {
        throw new PasswordResetChangedError();
      }
      throw error;
    }
  }

  public async update(passwordReset: PasswordReset): Promise<void> {
    const collection = await this.#getCollection();
    const matched = await collection.replaceOne(
      { email: passwordReset.email, version: passwordReset.version },
      MongoPasswordResetRepository.#toDocument(passwordReset, passwordReset.version + 1),
    );
    if (matched === 0) {
      throw new PasswordResetChangedError();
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

  static #toDocument(passwordReset: PasswordReset, version: number): PasswordResetDocument {
    const props = passwordReset.toProps();
    return {
      email: props.email,
      accountId: props.accountId,
      codeHash: props.codeHash,
      wrongTries: props.wrongTries,
      sentAt: [...props.sentAt],
      lastSentAt: props.lastSentAt,
      lastMessageId: props.lastMessageId,
      createdAt: props.createdAt,
      expiresAt: props.expiresAt,
      version,
    };
  }

  static #toDomain(doc: PasswordResetDocument): PasswordReset {
    return PasswordReset.rehydrate({
      email: doc.email,
      accountId: doc.accountId,
      codeHash: doc.codeHash,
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
