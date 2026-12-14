CREATE TYPE "adjacency_rule" AS ENUM('chebyshev-8', 'orthogonal-4');--> statement-breakpoint
CREATE TABLE "pack_assessment_questions" (
	"pack_id" text,
	"version" text,
	"question_id" text,
	"position" integer NOT NULL,
	"bloom_level" smallint NOT NULL,
	"stem" text NOT NULL,
	"option_0" text NOT NULL,
	"option_1" text NOT NULL,
	"option_2" text NOT NULL,
	"option_3" text NOT NULL,
	"correct_index" smallint NOT NULL,
	"related_keyword_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"explanation" text NOT NULL,
	CONSTRAINT "pack_assessment_questions_pkey" PRIMARY KEY("pack_id","version","question_id"),
	CONSTRAINT "pack_assessment_questions_bloom_level_check" CHECK ("bloom_level" in (2, 3)),
	CONSTRAINT "pack_assessment_questions_correct_index_check" CHECK ("correct_index" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "pack_calibration_board_cells" (
	"pack_id" text,
	"version" text,
	"row" integer,
	"col" integer,
	"card_id" text NOT NULL,
	CONSTRAINT "pack_calibration_board_cells_pkey" PRIMARY KEY("pack_id","version","row","col")
);
--> statement-breakpoint
CREATE TABLE "pack_calibration_example_path" (
	"pack_id" text,
	"version" text,
	"example_id" text,
	"position" integer,
	"row" integer NOT NULL,
	"col" integer NOT NULL,
	CONSTRAINT "pack_calibration_example_path_pkey" PRIMARY KEY("pack_id","version","example_id","position")
);
--> statement-breakpoint
CREATE TABLE "pack_calibration_examples" (
	"pack_id" text,
	"version" text,
	"example_id" text,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"narrative_explanation" text NOT NULL,
	"is_valid" boolean NOT NULL,
	"invalid_reason" text,
	"keyword_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "pack_calibration_examples_pkey" PRIMARY KEY("pack_id","version","example_id")
);
--> statement-breakpoint
CREATE TABLE "pack_cards" (
	"pack_id" text,
	"version" text,
	"card_id" text,
	"position" integer NOT NULL,
	"verbatim_label" text NOT NULL,
	"display_label" text NOT NULL,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"domain_id" text NOT NULL,
	"summary" text NOT NULL,
	CONSTRAINT "pack_cards_pkey" PRIMARY KEY("pack_id","version","card_id")
);
--> statement-breakpoint
CREATE TABLE "pack_domains" (
	"pack_id" text,
	"version" text,
	"domain_id" text,
	"position" integer NOT NULL,
	"label" text NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "pack_domains_pkey" PRIMARY KEY("pack_id","version","domain_id")
);
--> statement-breakpoint
CREATE TABLE "pack_rubric_criteria" (
	"pack_id" text,
	"version" text,
	"position" integer,
	"criterion" text NOT NULL,
	CONSTRAINT "pack_rubric_criteria_pkey" PRIMARY KEY("pack_id","version","position")
);
--> statement-breakpoint
CREATE TABLE "pack_survey_items" (
	"pack_id" text,
	"version" text,
	"item_id" text,
	"position" integer NOT NULL,
	"prompt" text NOT NULL,
	CONSTRAINT "pack_survey_items_pkey" PRIMARY KEY("pack_id","version","item_id")
);
--> statement-breakpoint
CREATE TABLE "pack_versions" (
	"pack_id" text,
	"version" text,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"board_rows" smallint NOT NULL,
	"board_cols" smallint NOT NULL,
	"board_min_chain_length" smallint NOT NULL,
	"board_adjacency_rule" "adjacency_rule" NOT NULL,
	"rubric_evaluator_persona" text NOT NULL,
	"rubric_subject_domain" text NOT NULL,
	"calibration_board_row_count" integer,
	"has_assessment_instrument" boolean NOT NULL,
	"has_perception_survey" boolean NOT NULL,
	"is_system_pack" boolean DEFAULT false NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"author_name" text,
	"created_at" timestamp with time zone NOT NULL,
	"archived_at" timestamp with time zone,
	"archived_by" text,
	"unarchived_at" timestamp with time zone,
	"unarchived_by" text,
	CONSTRAINT "pack_versions_pkey" PRIMARY KEY("pack_id","version")
);
--> statement-breakpoint
ALTER TABLE "pack_assessment_questions" ADD CONSTRAINT "pack_assessment_questions_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_calibration_board_cells" ADD CONSTRAINT "pack_calibration_board_cells_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_calibration_example_path" ADD CONSTRAINT "pack_calibration_example_path_example_fk" FOREIGN KEY ("pack_id","version","example_id") REFERENCES "pack_calibration_examples"("pack_id","version","example_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_calibration_examples" ADD CONSTRAINT "pack_calibration_examples_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_cards" ADD CONSTRAINT "pack_cards_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_domains" ADD CONSTRAINT "pack_domains_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_rubric_criteria" ADD CONSTRAINT "pack_rubric_criteria_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pack_survey_items" ADD CONSTRAINT "pack_survey_items_pack_version_fk" FOREIGN KEY ("pack_id","version") REFERENCES "pack_versions"("pack_id","version") ON DELETE CASCADE;