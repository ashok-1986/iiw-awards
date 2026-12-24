-- Supporting documents and links for nominations.
-- Run once, after 000_fresh_database.sql. Safe to run again.
CREATE TABLE IF NOT EXISTS "nomination_evidence" (
	"id" serial PRIMARY KEY NOT NULL,
	"nomination_id" integer NOT NULL REFERENCES "nominations"("id") ON DELETE cascade,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"mime" text,
	"size" integer DEFAULT 0 NOT NULL,
	"data" bytea,
	"created_at" timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "nomination_evidence_nomination_idx" ON "nomination_evidence" ("nomination_id");
GRANT SELECT, INSERT, UPDATE, DELETE ON "nomination_evidence" TO iiw_app;
GRANT USAGE, SELECT ON SEQUENCE "nomination_evidence_id_seq" TO iiw_app;
