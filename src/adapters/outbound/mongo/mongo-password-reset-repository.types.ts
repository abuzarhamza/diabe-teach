export interface PasswordResetDocument {
  email: string;
  accountId: string;
  codeHash: string;
  wrongTries: number;
  sentAt: Date[];
  lastSentAt: Date | null;
  lastMessageId: string | null;
  createdAt: Date;
  expiresAt: Date;
  version: number;
}

export interface PasswordResetCollectionLike {
  findOne: (filter: { email: string }) => Promise<PasswordResetDocument | null>;
  /** Throws a MongoDB duplicate-key error (code 11000) for a taken email. */
  create: (doc: PasswordResetDocument) => Promise<void>;
  /** Replaces the document matching `filter`; resolves how many matched. */
  replaceOne: (
    filter: { email: string; version: number },
    doc: PasswordResetDocument,
  ) => Promise<number>;
  deleteOne: (filter: { email: string }) => Promise<void>;
  /** Returns the number of documents deleted. */
  deleteMany: (filter: { expiresAt: { $lte: Date } }) => Promise<number>;
}

export interface MongoPasswordResetRepositoryOptions {
  getCollection: () => Promise<PasswordResetCollectionLike>;
}

export interface MongoPasswordResetConnectionConfig {
  mongoUri?: string;
  mongoDbName?: string;
}
