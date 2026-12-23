-- Run once on the live database BEFORE deploying this branch.
-- Then grant the app user access if it is not the table owner.
CREATE TABLE IF NOT EXISTS nomination_consents (
  id serial PRIMARY KEY,
  nomination_id integer NOT NULL UNIQUE REFERENCES nominations(id) ON DELETE CASCADE,
  notice_version text NOT NULL,
  consent_text text NOT NULL,
  sensitive_consent boolean NOT NULL DEFAULT false,
  is_minor boolean NOT NULL DEFAULT false,
  guardian_name text,
  guardian_email text,
  created_at timestamp NOT NULL DEFAULT now()
);
