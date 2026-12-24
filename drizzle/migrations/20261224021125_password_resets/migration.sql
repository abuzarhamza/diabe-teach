CREATE TABLE "password_resets" (
	"email" text PRIMARY KEY,
	"account_id" text NOT NULL,
	"code_hash" text NOT NULL,
	"wrong_tries" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone[] DEFAULT '{}'::timestamp with time zone[] NOT NULL,
	"last_sent_at" timestamp with time zone,
	"last_message_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "instructor_accounts" ADD COLUMN "password_changed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "password_resets_expires_at_idx" ON "password_resets" ("expires_at");