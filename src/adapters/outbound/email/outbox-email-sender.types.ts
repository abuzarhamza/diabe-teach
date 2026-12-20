export interface OutboxEmailSenderOptions {
  /** The JSON Lines file messages are appended to, e.g. `.netlify/dev-outbox.jsonl` (git-ignored). */
  readonly filePath: string;
}
