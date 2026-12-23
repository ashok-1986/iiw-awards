// Removes the demo data and sets the IIW categories on an existing database.
// Preview:  npx tsx scripts/cleanup-demo.ts
// Apply:    npx tsx scripts/cleanup-demo.ts --apply
// Take a database backup first.
import 'dotenv/config';
import { and, eq, inArray, isNull, notInArray } from 'drizzle-orm';
import { createPool, db } from '../src/db/index.ts';
import { categories, eventSettings, juryMembers, juryScores, nominations, publicVotes, users, winnerInvites } from '../src/db/schema.ts';
import { DEFAULT_NOMINATIONS_CLOSE_AT, IIW_CATEGORIES } from '../src/db/categoriesData.ts';

const apply = process.argv.includes('--apply');
const DEMO_REFS = ['IIW-2026-1001', 'IIW-2026-1002', 'IIW-2026-1003', 'IIW-2026-1004', 'IIW-2026-1005', 'IIW-2026-1006'];
const DEMO_JUROR = 'rashmi.mishra@inspiringindianwomen.example';
const ROLLBACK = new Error('preview');

try {
  await db.transaction(async (tx) => {
    const demoIds = (await tx.select({ id: nominations.id }).from(nominations).where(inArray(nominations.referenceCode, DEMO_REFS))).map((n) => n.id);
    const votes = demoIds.length ? await tx.delete(publicVotes).where(inArray(publicVotes.nominationId, demoIds)).returning() : [];
    const scores = await tx.delete(juryScores).where(eq(juryScores.jurorUid, 'seed-juror-1')).returning();
    const invites = await tx.delete(winnerInvites).where(eq(winnerInvites.inviteCode, 'IIW-GALA-2027')).returning();
    const noms = await tx.delete(nominations).where(inArray(nominations.referenceCode, DEMO_REFS)).returning();
    const jurors = await tx.delete(juryMembers).where(eq(juryMembers.email, DEMO_JUROR)).returning();
    const seededSelf = await tx.delete(juryMembers).where(and(eq(juryMembers.title, 'Awards Chair & Steering Committee'), eq(juryMembers.name, 'Ashok Verma'))).returning();
    await tx.delete(users).where(eq(users.email, DEMO_JUROR));

    for (const c of IIW_CATEGORIES) {
      await tx.insert(categories).values({ ...c, isActive: true }).onConflictDoUpdate({
        target: categories.slug,
        set: { name: c.name, description: c.description, displayOrder: c.displayOrder, isActive: true },
      });
    }
    const off = await tx.update(categories).set({ isActive: false })
      .where(notInArray(categories.slug, IIW_CATEGORIES.map((c) => c.slug))).returning();
    await tx.update(eventSettings).set({ nominationsCloseAt: DEFAULT_NOMINATIONS_CLOSE_AT })
      .where(isNull(eventSettings.nominationsCloseAt));

    console.log({ votes: votes.length, demoScores: scores.length, demoInvites: invites.length, demoNominations: noms.length,
      demoJurors: jurors.length + seededSelf.length, categoriesSwitchedOff: off.map((c) => c.name) });
    if (!apply) throw ROLLBACK;
  });
  console.log('Applied.');
} catch (err) {
  if (err !== ROLLBACK) throw err;
  console.log('Preview only. Nothing changed. Add --apply to make these changes.');
} finally {
  await createPool().end();
}
