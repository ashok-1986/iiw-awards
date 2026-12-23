import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { categories, eventSettings } from './schema.ts';
import { DEFAULT_NOMINATIONS_CLOSE_AT, IIW_CATEGORIES } from './categoriesData.ts';

let seedPromise: Promise<void> | null = null;

export function resetSeedCache(): void {
  seedPromise = null;
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedIfNeeded().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeedIfNeeded(): Promise<void> {
  const existingSettings = await db.select().from(eventSettings).limit(1);
  if (existingSettings.length > 0 && existingSettings[0].seeded) {
    return;
  }

  await db.transaction(async (tx) => {
    const check = await tx.select().from(eventSettings).limit(1);
    if (check.length > 0 && check[0].seeded) {
      return;
    }

    if (check.length === 0) {
      await tx.insert(eventSettings).values({
        title: 'IIW She Inspires Awards',
        subtitle:
          'Inspiring Indian Women · International Women’s Day at the Houses of Parliament',
        ceremonyDate: 'March 2027 · International Women’s Day Celebration',
        venueName: 'Historic Grand Hall, Palace of Westminster (Houses of Parliament)',
        venueAddress: 'Westminster, London SW1A 0AA, United Kingdom',
        dressCode: 'Formal Evening or Traditional Indian Silk Attire',
        votingOpen: true,
        nominationsOpen: true,
        nominationsCloseAt: DEFAULT_NOMINATIONS_CLOSE_AT,
        showcasePublished: true,
        seeded: true,
      });
    } else {
      await tx
        .update(eventSettings)
        .set({ seeded: true })
        .where(eq(eventSettings.id, check[0].id));
    }

    const existingCats = await tx.select().from(categories);
    if (existingCats.length === 0) {
      await tx.insert(categories).values(IIW_CATEGORIES.map((c) => ({ ...c, isActive: true })));
    }
  });
}
