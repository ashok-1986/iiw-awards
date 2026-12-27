-- One-time setup for a new, empty database. Do not run on a database that already has tables.
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);

CREATE TABLE "event_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"ceremony_date" text NOT NULL,
	"venue_name" text NOT NULL,
	"venue_address" text NOT NULL,
	"dress_code" text NOT NULL,
	"voting_open" boolean DEFAULT true NOT NULL,
	"nominations_open" boolean DEFAULT true NOT NULL,
	"nominations_close_at" text,
	"showcase_published" boolean DEFAULT true NOT NULL,
	"seeded" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "jury_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"organization" text NOT NULL,
	"access_code_hash" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "jury_members_email_unique" UNIQUE("email")
);

CREATE TABLE "jury_scores" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomination_id" integer NOT NULL,
	"juror_uid" text NOT NULL,
	"juror_email" text NOT NULL,
	"juror_name" text NOT NULL,
	"vision_score" integer NOT NULL,
	"impact_score" integer NOT NULL,
	"execution_score" integer NOT NULL,
	"governance_score" integer NOT NULL,
	"x_factor_score" integer,
	"is_draft" boolean DEFAULT false NOT NULL,
	"weighted_score_x100" integer NOT NULL,
	"comments" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "nomination_consents" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomination_id" integer NOT NULL,
	"notice_version" text NOT NULL,
	"consent_text" text NOT NULL,
	"sensitive_consent" boolean DEFAULT false NOT NULL,
	"is_minor" boolean DEFAULT false NOT NULL,
	"guardian_name" text,
	"guardian_email" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "nomination_consents_nomination_id_unique" UNIQUE("nomination_id")
);

CREATE TABLE "nominations" (
	"id" serial PRIMARY KEY NOT NULL,
	"reference_code" text NOT NULL,
	"category_id" integer NOT NULL,
	"nomination_type" text NOT NULL,
	"nominee_name" text NOT NULL,
	"nominee_title" text NOT NULL,
	"nominee_org" text NOT NULL,
	"nominee_email" text NOT NULL,
	"nominee_phone" text,
	"nominee_linkedin" text,
	"nominator_name" text NOT NULL,
	"nominator_email" text NOT NULL,
	"nominator_phone" text,
	"nominator_relation" text NOT NULL,
	"impact_summary" text NOT NULL,
	"key_achievements" text NOT NULL,
	"portrait_url" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_uid" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "nominations_reference_code_unique" UNIQUE("reference_code")
);

CREATE TABLE "public_votes" (
	"id" serial PRIMARY KEY NOT NULL,
	"category_id" integer NOT NULL,
	"nomination_id" integer NOT NULL,
	"voter_token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);

CREATE TABLE "winner_invites" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomination_id" integer NOT NULL,
	"invite_code" text NOT NULL,
	"honoree_name" text NOT NULL,
	"honoree_title" text NOT NULL,
	"honoree_org" text NOT NULL,
	"category_name" text NOT NULL,
	"table_number" text DEFAULT 'VIP Table 1' NOT NULL,
	"rsvp_status" text DEFAULT 'pending' NOT NULL,
	"guest_name" text,
	"guest_name_2" text,
	"dietary_notes" text,
	"special_requests" text,
	"responded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "winner_invites_nomination_id_unique" UNIQUE("nomination_id"),
	CONSTRAINT "winner_invites_invite_code_unique" UNIQUE("invite_code")
);

ALTER TABLE "jury_scores" ADD CONSTRAINT "jury_scores_nomination_id_nominations_id_fk" FOREIGN KEY ("nomination_id") REFERENCES "public"."nominations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "nomination_consents" ADD CONSTRAINT "nomination_consents_nomination_id_nominations_id_fk" FOREIGN KEY ("nomination_id") REFERENCES "public"."nominations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_nomination_id_nominations_id_fk" FOREIGN KEY ("nomination_id") REFERENCES "public"."nominations"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "winner_invites" ADD CONSTRAINT "winner_invites_nomination_id_nominations_id_fk" FOREIGN KEY ("nomination_id") REFERENCES "public"."nominations"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "jury_scores_nomination_juror_idx" ON "jury_scores" USING btree ("nomination_id","juror_uid");
CREATE UNIQUE INDEX "public_votes_category_voter_idx" ON "public_votes" USING btree ("category_id","voter_token");
