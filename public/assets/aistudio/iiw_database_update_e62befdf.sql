-- IIW She Inspires Awards: one-time database update. Take a backup first.
-- Run the whole file once. It is all-or-nothing.
BEGIN;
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
-- Run once, after 001 and BEFORE deploying.
ALTER TABLE winner_invites ADD COLUMN IF NOT EXISTS guest_name_2 text;

-- Remove demo data only
DELETE FROM public_votes WHERE nomination_id IN (SELECT id FROM nominations WHERE reference_code IN ('IIW-2026-1001','IIW-2026-1002','IIW-2026-1003','IIW-2026-1004','IIW-2026-1005','IIW-2026-1006'));
DELETE FROM jury_scores WHERE juror_uid = 'seed-juror-1';
DELETE FROM winner_invites WHERE invite_code = 'IIW-GALA-2027';
DELETE FROM nominations WHERE reference_code IN ('IIW-2026-1001','IIW-2026-1002','IIW-2026-1003','IIW-2026-1004','IIW-2026-1005','IIW-2026-1006');
DELETE FROM jury_members WHERE email = 'rashmi.mishra@inspiringindianwomen.example' OR (title = 'Awards Chair & Steering Committee' AND name = 'Ashok Verma');
DELETE FROM users WHERE email = 'rashmi.mishra@inspiringindianwomen.example';

-- IIW categories
INSERT INTO categories (slug, name, description, display_order, is_active) VALUES
('bright-artist-level-1', 'Bright Artist, Level 1 (age 3 to 20)', 'Art, music, drama, media and creative work. Ages 3 to 20.', 1, true),
('bright-artist-level-2', 'Bright Artist, Level 2 (age 21 to 40)', 'Art, music, drama, media and creative work. Ages 21 to 40.', 2, true),
('bright-artist-level-3', 'Bright Artist, Level 3 (age 40+)', 'Art, music, drama, media and creative work. Age 40 and above.', 3, true),
('best-entrepreneur', 'Best Entrepreneur', 'Women building sustainable enterprises, ventures and livelihoods.', 4, true),
('promising-professional', 'Promising Professional', 'Women excelling in their profession or public service.', 5, true),
('remarkable-mentor', 'Remarkable Mentor', 'Guides and role models who lift other women through mentorship.', 6, true),
('rising-star-divyang', 'Rising Star (Differently Abled / Special Needs / Divyang)', 'Determination, talent and achievement among differently abled women.', 7, true),
('educational-role-model', 'Outstanding Educational Role Model', 'Teachers and academic leaders shaping future generations.', 8, true),
('special-mom-homemaker', 'Special Mom / Best Home Maker', 'Women who nurture their families and communities.', 9, true),
('champion-of-the-earth', 'Champion of the Earth', 'Women acting for the environment and sustainability.', 10, true),
('spirited-fighter', 'Spirited Fighter (Defied the Odds)', 'Courage and resilience in overcoming serious adversity.', 11, true),
('community-spirit-level-1', 'Community Spirit, Level 1 (age 16 to 35)', 'Welfare and social workers aged 16 to 35.', 12, true),
('community-spirit-level-2', 'Community Spirit, Level 2 (age 35+)', 'Welfare and social workers aged 35 and above.', 13, true),
('super-special-lgbtq', 'Super Special (LGBTQ)', 'Courage, visibility and leadership in the LGBTQ community.', 14, true),
('simply-special-nani-dadi', 'Simply Special Nani / Dadi / Granny', 'Grandmothers whose warmth and wisdom anchor their families.', 15, true),
('dharma-dubey-special', 'Smt Dharma Dubey Special Awards (60+)', 'For women aged 60 and above, and women with already recognised exemplary achievement.', 16, true)
ON CONFLICT (slug) DO UPDATE SET name = excluded.name, description = excluded.description, display_order = excluded.display_order, is_active = true;
UPDATE categories SET is_active = false WHERE slug NOT IN ('bright-artist-level-1','bright-artist-level-2','bright-artist-level-3','best-entrepreneur','promising-professional','remarkable-mentor','rising-star-divyang','educational-role-model','special-mom-homemaker','champion-of-the-earth','spirited-fighter','community-spirit-level-1','community-spirit-level-2','super-special-lgbtq','simply-special-nani-dadi','dharma-dubey-special');
UPDATE event_settings SET nominations_close_at = '2027-01-30T23:59:00Z' WHERE nominations_close_at IS NULL;

-- Let the app user use the new table. Skipped safely if the app user ran this file.
DO $$ DECLARE app text; BEGIN
  SELECT tableowner INTO app FROM pg_tables WHERE tablename = 'nominations' AND schemaname = 'public';
  IF app <> current_user THEN
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON nomination_consents TO %I', app);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE nomination_consents_id_seq TO %I', app);
  END IF;
END $$;
COMMIT;

-- Check: expect 16 active categories and 0 nominations (unless real ones have come in)
SELECT (SELECT count(*) FROM categories WHERE is_active) AS active_categories,
       (SELECT count(*) FROM nominations) AS nominations;
