CREATE TYPE "adjudication_mode" AS ENUM('ai', 'peer-instructor', 'hybrid');--> statement-breakpoint
CREATE TYPE "assessment_stage" AS ENUM('pretest', 'posttest');--> statement-breakpoint
CREATE TYPE "chain_status" AS ENUM('pending-review', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "peer_vote_decision" AS ENUM('approve', 'challenge');--> statement-breakpoint
CREATE TYPE "phase_identifier" AS ENUM('pretest', 'trial-orientation', 'round-1:chain-mapping', 'round-1:peer-adjudication', 'round-1:round-summary', 'round-2:chain-mapping', 'round-2:peer-adjudication', 'round-2:round-summary', 'posttest', 'feedback-survey', 'completed');--> statement-breakpoint
CREATE TYPE "session_mode" AS ENUM('solo', 'classroom', 'study-rct');--> statement-breakpoint
CREATE TYPE "verdict_decided_by" AS ENUM('peer-consensus', 'ai', 'instructor');--> statement-breakpoint
CREATE TABLE "assessment_answers" (
	"session_id" text,
	"participant_id" text,
	"stage" "assessment_stage",
	"question_id" text,
	"position" integer NOT NULL,
	"selected_index" smallint,
	CONSTRAINT "assessment_answers_pkey" PRIMARY KEY("session_id","participant_id","stage","question_id"),
	CONSTRAINT "assessment_answers_selected_index_check" CHECK ("selected_index" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "assessment_attempts" (
	"session_id" text,
	"participant_id" text,
	"stage" "assessment_stage",
	"position" integer NOT NULL,
	"submitted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assessment_attempts_pkey" PRIMARY KEY("session_id","participant_id","stage")
);
--> statement-breakpoint
CREATE TABLE "chain_peer_votes" (
	"session_id" text,
	"chain_id" text,
	"voter_participant_id" text,
	"position" integer NOT NULL,
	"decision" "peer_vote_decision" NOT NULL,
	"comment" text,
	"voted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chain_peer_votes_pkey" PRIMARY KEY("session_id","chain_id","voter_participant_id")
);
--> statement-breakpoint
CREATE TABLE "chain_verdicts" (
	"session_id" text,
	"chain_id" text,
	"is_approved" boolean NOT NULL,
	"is_locked" boolean NOT NULL,
	"feedback" text,
	"quality_score" double precision,
	"decided_by" "verdict_decided_by" NOT NULL,
	"decided_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chain_verdicts_pkey" PRIMARY KEY("session_id","chain_id")
);
--> statement-breakpoint
CREATE TABLE "concept_chain_path" (
	"session_id" text,
	"chain_id" text,
	"position" integer,
	"row" smallint NOT NULL,
	"col" smallint NOT NULL,
	CONSTRAINT "concept_chain_path_pkey" PRIMARY KEY("session_id","chain_id","position")
);
--> statement-breakpoint
CREATE TABLE "concept_chains" (
	"session_id" text,
	"chain_id" text,
	"position" integer NOT NULL,
	"participant_id" text NOT NULL,
	"round_number" smallint NOT NULL,
	"narrative_explanation" text NOT NULL,
	"status" "chain_status" NOT NULL,
	"submitted_at" timestamp with time zone NOT NULL,
	"keyword_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"step_rationales" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "concept_chains_pkey" PRIMARY KEY("session_id","chain_id"),
	CONSTRAINT "concept_chains_round_number_check" CHECK ("round_number" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "game_sessions" (
	"id" text PRIMARY KEY,
	"room_code" text NOT NULL CONSTRAINT "game_sessions_room_code_unique" UNIQUE,
	"pack_id" text NOT NULL,
	"pack_version" text,
	"owner_account_id" text,
	"mode" "session_mode" NOT NULL,
	"adjudication_mode" "adjudication_mode" NOT NULL,
	"pretest_sec" integer,
	"trial_orientation_sec" integer,
	"round_mapping_sec" integer,
	"round_adjudication_sec" integer,
	"posttest_sec" integer,
	"feedback_survey_sec" integer,
	"current_phase" "phase_identifier" NOT NULL,
	"phase_started_at" timestamp with time zone NOT NULL,
	"extended_phase_ends_at" timestamp with time zone,
	"active_round_number" smallint,
	"created_at" timestamp with time zone NOT NULL,
	"creation_seed" text,
	"include_survey" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "game_sessions_active_round_number_check" CHECK ("active_round_number" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "round_board_cells" (
	"session_id" text,
	"round_number" smallint,
	"row" smallint,
	"col" smallint,
	"card_id" text NOT NULL,
	"verbatim_label" text NOT NULL,
	"display_label" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"domain_id" text NOT NULL,
	"summary" text NOT NULL,
	CONSTRAINT "round_board_cells_pkey" PRIMARY KEY("session_id","round_number","row","col")
);
--> statement-breakpoint
CREATE TABLE "round_boards" (
	"session_id" text,
	"round_number" smallint,
	"position" integer NOT NULL,
	"seed" text NOT NULL,
	"rows" smallint NOT NULL,
	"cols" smallint NOT NULL,
	"min_chain_length" smallint NOT NULL,
	CONSTRAINT "round_boards_pkey" PRIMARY KEY("session_id","round_number"),
	CONSTRAINT "round_boards_round_number_check" CHECK ("round_number" in (1, 2))
);
--> statement-breakpoint
CREATE TABLE "session_participants" (
	"session_id" text,
	"participant_id" text,
	"position" integer NOT NULL,
	"display_name" text NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "session_participants_pkey" PRIMARY KEY("session_id","participant_id")
);
--> statement-breakpoint
CREATE TABLE "survey_ratings" (
	"session_id" text,
	"participant_id" text,
	"item_id" text,
	"position" integer NOT NULL,
	"rating" smallint NOT NULL,
	CONSTRAINT "survey_ratings_pkey" PRIMARY KEY("session_id","participant_id","item_id"),
	CONSTRAINT "survey_ratings_rating_check" CHECK ("rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "survey_responses" (
	"session_id" text,
	"participant_id" text,
	"position" integer NOT NULL,
	"comments" text,
	"submitted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "survey_responses_pkey" PRIMARY KEY("session_id","participant_id")
);
--> statement-breakpoint
ALTER TABLE "assessment_answers" ADD CONSTRAINT "assessment_answers_attempt_fk" FOREIGN KEY ("session_id","participant_id","stage") REFERENCES "assessment_attempts"("session_id","participant_id","stage") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_session_fk" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "chain_peer_votes" ADD CONSTRAINT "chain_peer_votes_chain_fk" FOREIGN KEY ("session_id","chain_id") REFERENCES "concept_chains"("session_id","chain_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "chain_verdicts" ADD CONSTRAINT "chain_verdicts_chain_fk" FOREIGN KEY ("session_id","chain_id") REFERENCES "concept_chains"("session_id","chain_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "concept_chain_path" ADD CONSTRAINT "concept_chain_path_chain_fk" FOREIGN KEY ("session_id","chain_id") REFERENCES "concept_chains"("session_id","chain_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "concept_chains" ADD CONSTRAINT "concept_chains_session_fk" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "round_board_cells" ADD CONSTRAINT "round_board_cells_board_fk" FOREIGN KEY ("session_id","round_number") REFERENCES "round_boards"("session_id","round_number") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "round_boards" ADD CONSTRAINT "round_boards_session_fk" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_session_fk" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "survey_ratings" ADD CONSTRAINT "survey_ratings_response_fk" FOREIGN KEY ("session_id","participant_id") REFERENCES "survey_responses"("session_id","participant_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "survey_responses" ADD CONSTRAINT "survey_responses_session_fk" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("id") ON DELETE CASCADE;