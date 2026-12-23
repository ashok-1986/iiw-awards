# Launch steps (25 December 2026)

1. Back up the database.
2. Run `migrations/001_nomination_consents.sql`. Nominations fail without this table.
   Then run `migrations/002_rsvp_second_guest.sql`.
3. Set `SESSION_SECRET` (16+ random characters).
4. Deploy this branch.
5. `npx tsx scripts/cleanup-demo.ts` to preview, then add `--apply`.
6. Admin Console: check the closing date is 30 Jan 2027, 23:59 UK time. Add real jurors.
7. Submit one test nomination, check it in Admin, then delete it.

## Still needed from IIW
- Approval of the privacy notice (`#privacy`), including the 6 month retention period.
- Confirmation of the 16 category names.
- Signature of the data processing terms before real names are collected.

## Before judging opens
Conflict of interest declaration, two judging rounds with cut-offs, audit log, nominee notification emails.

## Vercel settings
- New, empty database: run `migrations/000_fresh_database.sql` once. Skip 001 and 002.
- Environment variables: `DATABASE_URL` (Postgres in London) and `SESSION_SECRET` (16+ random characters). Redeploy after adding them.
- Firebase console, Authentication, Settings, Authorised domains: add `iiw-awards.vercel.app`, or Google sign-in will fail.
- Production branch must be the branch holding these changes.
