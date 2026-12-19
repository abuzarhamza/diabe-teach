export interface PendingSignUpDocument {
  email: string;
  passwordHash: string;
  codeHash: string;
  codeCiphertext: string;
  wrongTries: number;
  sentAt: Date[];
  lastSentAt: Date | null;
  lastMessageId: string | null;
  createdAt: Date;
  expiresAt: Date;
  version: number;
}

export interface PendingSignUpCollectionLike {
  findOne: (filter: { email: string }) => Promise<PendingSignUpDocument | null>;
  /** Throws a MongoDB duplicate-key error (code 11000) for a taken email. */
  create: (doc: PendingSignUpDocument) => Promise<void>;
  /** Replaces the document matching `filter`; resolves how many matched. */
  replaceOne: (
    filter: { email: string; version: number },
    doc: PendingSignUpDocument,
  ) => Promise<number>;
  deleteOne: (filter: { email: string }) => Promise<void>;
  /** Returns the number of documents deleted. */
  deleteMany: (filter: { expiresAt: { $lte: Date } }) => Promise<number>;
}

export interface MongoPendingSignUpRepositoryOptions {
  getCollection: () => Promise<PendingSignUpCollectionLike>;
}

export interface MongoPendingSignUpConnectionConfig {
  mongoUri?: string;
  mongoDbName?: string;
}
