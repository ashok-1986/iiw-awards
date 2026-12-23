-- Run once, after 001 and BEFORE deploying.
ALTER TABLE winner_invites ADD COLUMN IF NOT EXISTS guest_name_2 text;
