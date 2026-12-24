import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { nominationEvidence, nominations } from './schema.ts';
import { MAX_EVIDENCE_FILES } from '../lib/evidenceRules.ts';
import type { EvidenceItem } from '../types.ts';

const TOTAL_LIMIT_BYTES = 20 * 1024 ** 3; // keeps the database bill bounded

let ready = false;
// The portal must keep working before migration 003 has been run.
export async function isEvidenceReady(): Promise<boolean> {
  if (!ready) {
    const result = await db.execute(sql`select to_regclass('public.nomination_evidence') is not null as ok`);
    ready = result.rows[0]?.['ok'] === true;
  }
  return ready;
}

export async function getEvidenceByNomination(): Promise<Map<number, EvidenceItem[]>> {
  const map = new Map<number, EvidenceItem[]>();
  if (!(await isEvidenceReady())) return map;
  const rows = await db
    .select({
      id: nominationEvidence.id,
      nominationId: nominationEvidence.nominationId,
      kind: nominationEvidence.kind,
      name: nominationEvidence.name,
      mime: nominationEvidence.mime,
      size: nominationEvidence.size,
    })
    .from(nominationEvidence)
    .orderBy(nominationEvidence.id);
  for (const { nominationId, ...item } of rows) {
    map.set(nominationId, [...(map.get(nominationId) ?? []), { ...item, kind: item.kind as EvidenceItem['kind'] }]);
  }
  return map;
}

export async function addEvidenceFile(input: {
  nominationId: number;
  name: string;
  mime: string;
  data: Buffer;
}): Promise<'saved' | 'too_many' | 'full'> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${input.nominationId})`);
    const [totals] = await tx
      .select({
        files: sql<number>`(count(*) filter (where ${nominationEvidence.nominationId} = ${input.nominationId} and ${nominationEvidence.kind} = 'file'))::int`,
        bytes: sql<string>`coalesce(sum(${nominationEvidence.size}), 0)`,
      })
      .from(nominationEvidence);
    if (Number(totals.files) >= MAX_EVIDENCE_FILES) return 'too_many';
    if (Number(totals.bytes) + input.data.length > TOTAL_LIMIT_BYTES) return 'full';
    await tx.insert(nominationEvidence).values({
      nominationId: input.nominationId,
      kind: 'file',
      name: input.name,
      mime: input.mime,
      size: input.data.length,
      data: input.data,
    });
    return 'saved';
  });
}

export async function getEvidenceFile(id: number) {
  if (!(await isEvidenceReady())) return null;
  const [row] = await db
    .select({
      kind: nominationEvidence.kind,
      name: nominationEvidence.name,
      mime: nominationEvidence.mime,
      data: nominationEvidence.data,
      nominationStatus: nominations.status,
    })
    .from(nominationEvidence)
    .innerJoin(nominations, eq(nominations.id, nominationEvidence.nominationId))
    .where(eq(nominationEvidence.id, id))
    .limit(1);
  return row?.kind === 'file' && row.data ? row : null;
}

// Files are removed here as well, because the live table has no foreign key to do it.
export async function deleteNominationWithEvidence(id: number): Promise<void> {
  const ready = await isEvidenceReady();
  await db.transaction(async (tx) => {
    if (ready) await tx.delete(nominationEvidence).where(eq(nominationEvidence.nominationId, id));
    await tx.delete(nominations).where(eq(nominations.id, id));
  });
}
