import { Schema } from "mongoose";

export const PENDING_SIGN_UP_MODEL_NAME = "PendingSignUp";
export const PENDING_SIGN_UPS_COLLECTION = "pending_sign_ups";

/**
 * One document per Pending Sign-up (ADR-0011). The unique index refuses a
 * second one for the same email; the TTL index lets MongoDB delete it once
 * `expiresAt` has passed (within about a minute).
 */
export const pendingSignUpSchema = new Schema(
  {
    // Normalised (trimmed, lower-cased).
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    codeHash: { type: String, required: true },
    codeCiphertext: { type: String, required: true },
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
    collection: PENDING_SIGN_UPS_COLLECTION,
    timestamps: false,
    versionKey: false,
  },
);
