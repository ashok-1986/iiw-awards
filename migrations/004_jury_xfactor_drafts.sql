-- X Factor criterion and "Save and Review Later" drafts for jury scores.
-- Run BEFORE deploying, as the owner of jury_scores. Safe to run again.
ALTER TABLE "jury_scores" ADD COLUMN IF NOT EXISTS "x_factor_score" integer;
ALTER TABLE "jury_scores" ADD COLUMN IF NOT EXISTS "is_draft" boolean DEFAULT false NOT NULL;
