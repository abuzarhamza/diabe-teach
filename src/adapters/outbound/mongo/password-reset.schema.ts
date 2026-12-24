import { Schema } from "mongoose";

export const PASSWORD_RESET_MODEL_NAME = "PasswordReset";
export const PASSWORD_RESETS_COLLECTION = "password_resets";

/**
 * One document per Password Reset (ADR-0012). The unique index refuses a
 * second one for the same email; the TTL index lets MongoDB delete it once
 * `expiresAt` has passed (within about a minute).
 */
export const passwordResetSchema = new Schema(
  {
    // Normalised (trimmed, lower-cased).
    email: { type: String, required: true, unique: true },
    accountId: { type: String, required: true },
    codeHash: { type: String, required: true },
    wrongTries: { type: Number, required: true, default: 0 },
    sentAt: {
      type: [Date],
      required: true,
      default: [],
    },
    lastSentAt: { type: Date, default: null },
    lastMessageId: { type: String, default: null },
    createdAt: { type: Date, required: true },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
    version: { type: Number, required: true, default: 0 },
  },
  {
    collection: PASSWORD_RESETS_COLLECTION,
    timestamps: false,
    versionKey: false,
  },
);
