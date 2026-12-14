CREATE TABLE "instructor_accounts" (
	"id" text PRIMARY KEY,
	"email" text NOT NULL CONSTRAINT "instructor_accounts_email_unique" UNIQUE,
	"password_hash" text NOT NULL,
	"failed_sign_in_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
