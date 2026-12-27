import { logError } from '../lib/logError.ts';
import crypto from 'crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { getEvidenceByNomination } from './evidence.ts';
import {
  categories,
  eventSettings,
  juryMembers,
  juryScores,
  nominationConsents,
  nominationEvidence,
  nominations,
  publicVotes,
  users,
  winnerInvites,
} from './schema.ts';

import type { DuplicateMatch, NominationStatus } from '../types.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'verma.86ashok@gmail.com';

export function isNominationsWindowOpen(
  settings: { nominationsOpen: boolean; nominationsCloseAt?: string | null } | null | undefined,
): boolean {
  if (!settings) return true;
  if (!settings.nominationsOpen) return false;
  if (settings.nominationsCloseAt && settings.nominationsCloseAt.trim()) {
    const closeMs = Date.parse(settings.nominationsCloseAt);
    if (!Number.isNaN(closeMs) && Date.now() >= closeMs) {
      return false;
    }
  }
  return true;
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizePhone(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/\D/g, '');
}

export async function findDuplicateNominations(params: {
  categoryId: number;
  nomineeEmail: string;
  nomineeName: string;
}) {
  const emailNorm = normalizeEmail(params.nomineeEmail);
  const nameNorm = normalizeName(params.nomineeName);

  const existing = await db
    .select({
      id: nominations.id,
      referenceCode: nominations.referenceCode,
      categoryId: nominations.categoryId,
      nomineeName: nominations.nomineeName,
      nomineeEmail: nominations.nomineeEmail,
      status: nominations.status,
    })
    .from(nominations)
    .where(sql`${nominations.status} != 'archived'`);

  let exactEmailSameCategory: (typeof existing)[number] | null = null;
  let sameNameSameCategory: (typeof existing)[number] | null = null;
  let sameEmailOtherCategoryCount = 0;

  for (const row of existing) {
    const rowEmail = normalizeEmail(row.nomineeEmail);
    const rowName = normalizeName(row.nomineeName);
    const sameCat = row.categoryId === params.categoryId;

    if (emailNorm && rowEmail === emailNorm) {
      if (sameCat) {
        exactEmailSameCategory = row;
      } else {
        sameEmailOtherCategoryCount += 1;
      }
    } else if (nameNorm && nameNorm.length >= 4 && rowName === nameNorm && sameCat) {
      sameNameSameCategory = row;
    }
  }

  return {
    exactEmailSameCategory,
    sameNameSameCategory,
    sameEmailOtherCategoryCount,
  };
}

export interface ResolvedRole {
  uid: string;
  email: string;
  displayName: string | null;
  role: 'admin' | 'jury' | 'member';
  isAdmin: boolean;
  isJury: boolean;
}

export async function resolveAndSyncUser(
  uid: string,
  emailRaw: string,
  displayNameRaw?: string | null,
): Promise<ResolvedRole> {
  const email = emailRaw.trim().toLowerCase();
  const displayName = displayNameRaw ?? null;

  try {
    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    const isBootstrapAdmin = email === BOOTSTRAP_ADMIN_EMAIL;
    const juryRow = await db
      .select()
      .from(juryMembers)
      .where(and(eq(juryMembers.email, email), eq(juryMembers.isActive, true)))
      .limit(1);

    let role: 'admin' | 'jury' | 'member' = 'member';
    if (
      !uid.startsWith('jury-local:') &&
      (isBootstrapAdmin || existingRows[0]?.role === 'admin')
    ) {
      role = 'admin';
    } else if (juryRow.length > 0) {
      role = 'jury';
    }

    await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          role,
        },
      });

    return {
      uid,
      email,
      displayName,
      role,
      isAdmin: role === 'admin',
      isJury: role === 'admin' || role === 'jury',
    };
  } catch (error) {
    logError('Failed to sync user:', error);
    throw new Error('Failed to verify user account.', { cause: error });
  }
}

export async function getPublicBootstrapData(
  voterToken?: string,
  includeConfidentialNominees = false,
) {
  try {
    const [settingsRow] = await db.select().from(eventSettings).limit(1);
    const activeCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(categories.displayOrder, categories.id);

    const effectiveNominationsOpen = isNominationsWindowOpen(settingsRow);
    const safeSettings = settingsRow
      ? {
          ...settingsRow,
          nominationsOpen: effectiveNominationsOpen,
        }
      : null;

    if (!includeConfidentialNominees) {
      return {
        settings: safeSettings,
        categories: activeCategories,
        nominees: [],
        votedCategories: {},
      };
    }

    const categoryMap = new Map(activeCategories.map((c) => [c.id, c.name]));

    const publicNominations = await db
      .select({
        id: nominations.id,
        referenceCode: nominations.referenceCode,
        categoryId: nominations.categoryId,
        nominationType: nominations.nominationType,
        nomineeName: nominations.nomineeName,
        nomineeTitle: nominations.nomineeTitle,
        nomineeOrg: nominations.nomineeOrg,
        nomineeLinkedin: nominations.nomineeLinkedin,
        nominatorName: nominations.nominatorName,
        nominatorRelation: nominations.nominatorRelation,
        impactSummary: nominations.impactSummary,
        keyAchievements: nominations.keyAchievements,
        portraitUrl: nominations.portraitUrl,
        status: nominations.status,
        createdAt: nominations.createdAt,
      })
      .from(nominations)
      .where(inArray(nominations.status, ['approved', 'finalist', 'winner']))
      .orderBy(desc(nominations.createdAt));

    const voteCountsRaw = await db
      .select({
        nominationId: publicVotes.nominationId,
        count: sql<number>`count(*)::int`,
      })
      .from(publicVotes)
      .groupBy(publicVotes.nominationId);

    const voteCountMap = new Map<number, number>(
      voteCountsRaw.map((v) => [v.nominationId, Number(v.count)]),
    );

    const votedCategories: Record<number, number> = {};
    if (voterToken && voterToken.trim().length >= 8) {
      const voterRows = await db
        .select({
          categoryId: publicVotes.categoryId,
          nominationId: publicVotes.nominationId,
        })
        .from(publicVotes)
        .where(eq(publicVotes.voterToken, voterToken.trim()));

      for (const row of voterRows) {
        votedCategories[row.categoryId] = row.nominationId;
      }
    }

    return {
      settings: safeSettings,
      categories: activeCategories,
      nominees: publicNominations.map((n) => ({
        ...n,
        categoryName: categoryMap.get(n.categoryId) ?? 'IIW She Inspires Honours',
        voteCount: voteCountMap.get(n.id) ?? 0,
      })),
      votedCategories,
    };
  } catch (error) {
    logError('Failed to fetch public bootstrap data:', error);
    throw new Error('Unable to load awards showcase data.', { cause: error });
  }
}

export class DuplicateSelfNominationError extends Error {}

export async function createNominationRecord(input: {
  categoryId: number;
  nominationType: 'self' | 'other';
  nomineeName: string;
  nomineeTitle: string;
  nomineeOrg: string;
  nomineeEmail: string;
  nomineePhone?: string;
  nomineeLinkedin?: string;
  nominatorName: string;
  nominatorEmail: string;
  nominatorPhone?: string;
  nominatorRelation: string;
  impactSummary: string;
  keyAchievements: string;
  portraitUrl: string;
  evidenceLinks: string[];
  submittedByUid?: string | null;
  consent: Omit<typeof nominationConsents.$inferInsert, 'id' | 'nominationId' | 'createdAt'>;
}) {
  try {
    const referenceCode = `IIW-2027-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    // Nomination and consent record are saved together or not at all.
    return await db.transaction(async (tx) => {
    if (input.nominationType === 'self') {
      const email = normalizeEmail(input.nomineeEmail);
      // Lock on the email so two submissions at the same moment cannot both pass.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);
      const [earlier] = await tx
        .select({ id: nominations.id })
        .from(nominations)
        .where(
          and(
            eq(nominations.nominationType, 'self'),
            sql`lower(trim(${nominations.nomineeEmail})) = ${email}`,
            sql`${nominations.status} != 'archived'`,
          ),
        )
        .limit(1);
      if (earlier) throw new DuplicateSelfNominationError();
    }

    const [created] = await tx
      .insert(nominations)
      .values({
        referenceCode,
        categoryId: input.categoryId,
        nominationType: input.nominationType,
        nomineeName: input.nomineeName,
        nomineeTitle: input.nomineeTitle,
        nomineeOrg: input.nomineeOrg,
        nomineeEmail: normalizeEmail(input.nomineeEmail),
        nomineePhone: input.nomineePhone || null,
        nomineeLinkedin: input.nomineeLinkedin || null,
        nominatorName: input.nominatorName,
        nominatorEmail: input.nominatorEmail,
        nominatorPhone: input.nominatorPhone || null,
        nominatorRelation: input.nominatorRelation,
        impactSummary: input.impactSummary,
        keyAchievements: input.keyAchievements,
        portraitUrl: input.portraitUrl,
        status: 'pending',
        submittedByUid: input.submittedByUid || null,
      })
      .returning({
        id: nominations.id,
        referenceCode: nominations.referenceCode,
        nomineeName: nominations.nomineeName,
        status: nominations.status,
      });

    await tx.insert(nominationConsents).values({ ...input.consent, nominationId: created.id });
    if (input.evidenceLinks.length > 0) {
      await tx.insert(nominationEvidence).values(
        input.evidenceLinks.map((name) => ({ nominationId: created.id, kind: 'link', name })),
      );
    }
    return created;
    });
  } catch (error) {
    if (error instanceof DuplicateSelfNominationError) throw error;
    logError('Failed to create nomination:', error);
    throw new Error('Could not submit nomination.', { cause: error });
  }
}

export async function castPublicVote(
  categoryId: number,
  nominationId: number,
  voterToken: string,
) {
  try {
    const [nom] = await db
      .select({
        id: nominations.id,
        categoryId: nominations.categoryId,
        status: nominations.status,
      })
      .from(nominations)
      .where(eq(nominations.id, nominationId))
      .limit(1);

    if (!nom || nom.categoryId !== categoryId) {
      return { ok: false as const, code: 404, error: 'Nominee not found in this category.' };
    }

    if (!['approved', 'finalist', 'winner'].includes(nom.status)) {
      return { ok: false as const, code: 400, error: 'Nominee is not eligible for public voting.' };
    }

    try {
      await db.insert(publicVotes).values({
        categoryId,
        nominationId,
        voterToken,
      });
    } catch (err: unknown) {
      // Drizzle wraps the Postgres error, so the code sits on `cause`.
      const e = err as { code?: string; cause?: { code?: string } };
      if ((e.cause?.code ?? e.code) === '23505') {
        return {
          ok: false as const,
          code: 409,
          error: 'You have already cast your vote in this category.',
        };
      }
      throw err;
    }

    const [tally] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(publicVotes)
      .where(eq(publicVotes.nominationId, nominationId));

    return {
      ok: true as const,
      nominationId,
      categoryId,
      voteCount: Number(tally?.count ?? 1),
    };
  } catch (error) {
    logError('Failed to cast public vote:', error);
    throw new Error('Unable to record vote.', { cause: error });
  }
}

export async function getWinnerInviteByCode(inviteCodeRaw: string) {
  try {
    const code = inviteCodeRaw.trim().toUpperCase();
    const [invite] = await db
      .select()
      .from(winnerInvites)
      .where(eq(winnerInvites.inviteCode, code))
      .limit(1);

    if (!invite) return null;

    const [settings] = await db.select().from(eventSettings).limit(1);
    const isMinor = await isMinorNomination(invite.nominationId);
    return { invite: { ...invite, isMinor }, settings: settings ?? null };
  } catch (error) {
    logError('Failed to load winner invite:', error);
    throw new Error('Unable to load invitation.', { cause: error });
  }
}

// Under-18 is recorded on the nomination consent. Older rows without one count as adult.
export async function isMinorNomination(nominationId: number) {
  const [row] = await db
    .select({ isMinor: nominationConsents.isMinor })
    .from(nominationConsents)
    .where(eq(nominationConsents.nominationId, nominationId))
    .limit(1);
  return row?.isMinor ?? false;
}

export async function submitWinnerRsvp(
  inviteCodeRaw: string,
  payload: {
    rsvpStatus: 'attending' | 'attending_with_guest' | 'declined';
    guestName?: string;
    guestName2?: string;
    dietaryNotes?: string;
    specialRequests?: string;
  },
) {
  try {
    const code = inviteCodeRaw.trim().toUpperCase();
    const [updated] = await db
      .update(winnerInvites)
      .set({
        rsvpStatus: payload.rsvpStatus,
        guestName:
          payload.rsvpStatus === 'attending_with_guest'
            ? payload.guestName?.trim() || null
            : null,
        guestName2:
          payload.rsvpStatus === 'attending_with_guest'
            ? payload.guestName2?.trim() || null
            : null,
        dietaryNotes: payload.dietaryNotes?.trim() || null,
        specialRequests: payload.specialRequests?.trim() || null,
        respondedAt: new Date(),
      })
      .where(eq(winnerInvites.inviteCode, code))
      .returning();

    return updated ?? null;
  } catch (error) {
    logError('Failed to update RSVP:', error);
    throw new Error('Unable to save RSVP response.', { cause: error });
  }
}

export async function getJuryWorkspaceData(jurorUid: string) {
  try {
    const allCats = await db
      .select()
      .from(categories)
      .orderBy(categories.displayOrder, categories.id);
    const catMap = new Map(allCats.map((c) => [c.id, c.name]));

    const reviewable = await db
      .select({
        id: nominations.id,
        referenceCode: nominations.referenceCode,
        categoryId: nominations.categoryId,
        nominationType: nominations.nominationType,
        nomineeName: nominations.nomineeName,
        nomineeTitle: nominations.nomineeTitle,
        nomineeOrg: nominations.nomineeOrg,
        nomineeLinkedin: nominations.nomineeLinkedin,
        nominatorName: nominations.nominatorName,
        nominatorRelation: nominations.nominatorRelation,
        impactSummary: nominations.impactSummary,
        keyAchievements: nominations.keyAchievements,
        portraitUrl: nominations.portraitUrl,
        status: nominations.status,
        createdAt: nominations.createdAt,
      })
      .from(nominations)
      .where(inArray(nominations.status, ['pending', 'approved', 'finalist', 'winner']))
      .orderBy(desc(nominations.createdAt));

    const allScores = await db.select().from(juryScores);
    const evidence = await getEvidenceByNomination();

    const scoreSummary = new Map<
      number,
      { totalWeightedX100: number; count: number; myScore: (typeof allScores)[number] | null }
    >();

    for (const s of allScores) {
      const current = scoreSummary.get(s.nominationId) ?? {
        totalWeightedX100: 0,
        count: 0,
        myScore: null,
      };
      if (!s.isDraft) {
        current.totalWeightedX100 += s.weightedScoreX100;
        current.count += 1;
      }
      if (s.jurorUid === jurorUid) {
        current.myScore = s;
      }
      scoreSummary.set(s.nominationId, current);
    }

    return {
      categories: allCats,
      nominees: reviewable.map((n) => {
        const stats = scoreSummary.get(n.id);
        return {
          ...n,
          categoryName: catMap.get(n.categoryId) ?? 'IIW She Inspires Honours',
          evidence: evidence.get(n.id) ?? [],
          // Panel figures stay hidden until this juror has scored, to avoid anchoring.
          panelCount: stats?.myScore && !stats.myScore.isDraft ? stats.count : 0,
          panelAverage:
            stats?.myScore && !stats.myScore.isDraft && stats.count > 0
              ? Number((stats.totalWeightedX100 / stats.count / 100).toFixed(2))
              : null,
          myScore: stats?.myScore ?? null,
        };
      }),
    };
  } catch (error) {
    logError('Failed to fetch jury workspace:', error);
    throw new Error('Unable to load jury workspace.', { cause: error });
  }
}

export async function upsertJuryScore(input: {
  nominationId: number;
  jurorUid: string;
  jurorEmail: string;
  jurorName: string;
  visionScore: number;
  impactScore: number;
  executionScore: number;
  governanceScore: number;
  xFactorScore: number;
  comments: string;
  isDraft: boolean;
}) {
  try {
    const weightedScoreX100 = Math.round(
      // Each criterion is 1 to 5. The total is out of 100 points, stored x100.
      (input.visionScore * 5 +
        input.impactScore * 6 +
        input.executionScore * 3 +
        input.governanceScore * 3 +
        input.xFactorScore * 3) * 100,
    );

    const [saved] = await db
      .insert(juryScores)
      .values({
        nominationId: input.nominationId,
        jurorUid: input.jurorUid,
        jurorEmail: input.jurorEmail,
        jurorName: input.jurorName,
        visionScore: input.visionScore,
        impactScore: input.impactScore,
        executionScore: input.executionScore,
        governanceScore: input.governanceScore,
        xFactorScore: input.xFactorScore,
        isDraft: input.isDraft,
        weightedScoreX100,
        comments: input.comments,
      })
      .onConflictDoUpdate({
        target: [juryScores.nominationId, juryScores.jurorUid],
        set: {
          jurorEmail: input.jurorEmail,
          jurorName: input.jurorName,
          visionScore: input.visionScore,
          impactScore: input.impactScore,
          executionScore: input.executionScore,
          governanceScore: input.governanceScore,
          xFactorScore: input.xFactorScore,
          isDraft: input.isDraft,
          weightedScoreX100,
          comments: input.comments,
          updatedAt: new Date(),
        },
        // A draft must never overwrite a submitted evaluation.
        setWhere: input.isDraft ? eq(juryScores.isDraft, true) : undefined,
      })
      .returning();

    return saved;
  } catch (error) {
    logError('Failed to save jury score:', error);
    throw new Error('Unable to save jury score.', { cause: error });
  }
}

export async function getAdminDashboardData() {
  try {
    const [settings] = await db.select().from(eventSettings).limit(1);
    const allCats = await db
      .select()
      .from(categories)
      .orderBy(categories.displayOrder, categories.id);
    const catMap = new Map(allCats.map((c) => [c.id, c.name]));

    const allNominations = await db
      .select()
      .from(nominations)
      .orderBy(desc(nominations.createdAt));

    const evidence = await getEvidenceByNomination();
    const consentRows = await db.select().from(nominationConsents);
    const consentByNom = new Map(consentRows.map((c) => [c.nominationId, c]));

    const allScores = await db
      .select()
      .from(juryScores)
      .where(eq(juryScores.isDraft, false))
      .orderBy(desc(juryScores.updatedAt));

    const voteCountsRaw = await db
      .select({
        nominationId: publicVotes.nominationId,
        count: sql<number>`count(*)::int`,
      })
      .from(publicVotes)
      .groupBy(publicVotes.nominationId);

    const voteCountMap = new Map<number, number>(
      voteCountsRaw.map((v) => [v.nominationId, Number(v.count)]),
    );

    const scoresByNom = new Map<number, (typeof allScores)[number][]>();
    for (const s of allScores) {
      const list = scoresByNom.get(s.nominationId) ?? [];
      list.push(s);
      scoresByNom.set(s.nominationId, list);
    }

    const allJury = await db
      .select({
        id: juryMembers.id,
        email: juryMembers.email,
        name: juryMembers.name,
        title: juryMembers.title,
        organization: juryMembers.organization,
        isActive: juryMembers.isActive,
        accessCodeHash: juryMembers.accessCodeHash,
        createdAt: juryMembers.createdAt,
      })
      .from(juryMembers)
      .orderBy(juryMembers.createdAt);

    const safeJury = allJury.map(({ accessCodeHash, ...rest }) => ({
      ...rest,
      hasAccessCode: Boolean(accessCodeHash),
    }));

    const allInvites = await db
      .select()
      .from(winnerInvites)
      .orderBy(desc(winnerInvites.createdAt));

    const inviteByNom = new Map(allInvites.map((inv) => [inv.nominationId, inv]));

    // Compute potential duplicate matches among non-archived submissions
    const activeNoms = allNominations.filter((n) => n.status !== 'archived');
    const duplicateMap = new Map<number, DuplicateMatch[]>();

    for (let i = 0; i < activeNoms.length; i += 1) {
      const a = activeNoms[i];
      const aEmail = normalizeEmail(a.nomineeEmail);
      const aName = normalizeName(a.nomineeName);
      const aPhone = normalizePhone(a.nomineePhone);

      for (let j = i + 1; j < activeNoms.length; j += 1) {
        const b = activeNoms[j];
        const bEmail = normalizeEmail(b.nomineeEmail);
        const bName = normalizeName(b.nomineeName);
        const bPhone = normalizePhone(b.nomineePhone);
        const sameCat = a.categoryId === b.categoryId;

        const reasons: DuplicateMatch['reasons'] = [];
        if (aEmail && bEmail && aEmail === bEmail) {
          reasons.push(
            sameCat ? 'same_email_same_category' : 'same_email_other_category',
          );
        }
        if (aName.length >= 4 && aName === bName) {
          reasons.push(
            sameCat ? 'same_name_same_category' : 'same_name_other_category',
          );
        }
        if (aPhone.length >= 7 && aPhone === bPhone) {
          reasons.push('same_phone');
        }

        if (reasons.length > 0) {
          const listA = duplicateMap.get(a.id) ?? [];
          listA.push({
            id: b.id,
            referenceCode: b.referenceCode,
            nomineeName: b.nomineeName,
            categoryName: catMap.get(b.categoryId) ?? 'IIW She Inspires Honours',
            status: b.status as NominationStatus,
            reasons,
          });
          duplicateMap.set(a.id, listA);

          const listB = duplicateMap.get(b.id) ?? [];
          listB.push({
            id: a.id,
            referenceCode: a.referenceCode,
            nomineeName: a.nomineeName,
            categoryName: catMap.get(a.categoryId) ?? 'IIW She Inspires Honours',
            status: a.status as NominationStatus,
            reasons,
          });
          duplicateMap.set(b.id, listB);
        }
      }
    }

    return {
      settings: settings ?? null,
      categories: allCats,
      juryMembers: safeJury,
      winnerInvites: allInvites,
      nominations: allNominations.map((n) => {
        const nomScores = scoresByNom.get(n.id) ?? [];
        const avg =
          nomScores.length > 0
            ? Number(
                (
                  nomScores.reduce((acc, cur) => acc + cur.weightedScoreX100, 0) /
                  nomScores.length /
                  100
                ).toFixed(2),
              )
            : null;
        return {
          ...n,
          categoryName: catMap.get(n.categoryId) ?? 'IIW She Inspires Honours',
          voteCount: voteCountMap.get(n.id) ?? 0,
          juryCount: nomScores.length,
          evidence: evidence.get(n.id) ?? [],
          isMinor: consentByNom.get(n.id)?.isMinor ?? false,
          guardianName: consentByNom.get(n.id)?.guardianName ?? null,
          guardianEmail: consentByNom.get(n.id)?.guardianEmail ?? null,
          juryAverage: avg,
          juryScores: nomScores,
          winnerInvite: inviteByNom.get(n.id) ?? null,
          duplicateMatches: duplicateMap.get(n.id) ?? [],
        };
      }),
    };
  } catch (error) {
    logError('Failed to fetch admin dashboard:', error);
    throw new Error('Unable to load admin dashboard.', { cause: error });
  }
}

export async function ensureWinnerInviteForNomination(
  nominationId: number,
  tableNumber?: string,
) {
  try {
    const existing = await db
      .select()
      .from(winnerInvites)
      .where(eq(winnerInvites.nominationId, nominationId))
      .limit(1);

    if (existing.length > 0) {
      return existing[0];
    }

    const [nom] = await db
      .select()
      .from(nominations)
      .where(eq(nominations.id, nominationId))
      .limit(1);

    if (!nom) return null;

    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, nom.categoryId))
      .limit(1);

    const randomCode = `IIW-${crypto.randomBytes(9).toString('base64url').toUpperCase()}-${nom.id}`;

    const [created] = await db
      .insert(winnerInvites)
      .values({
        nominationId: nom.id,
        inviteCode: randomCode,
        honoreeName: nom.nomineeName,
        honoreeTitle: nom.nomineeTitle,
        honoreeOrg: nom.nomineeOrg,
        categoryName: cat?.name ?? 'IIW She Inspires Honours',
        tableNumber: tableNumber?.trim() || `Parliamentary Table ${nom.id}`,
        rsvpStatus: 'pending',
      })
      .returning();

    return created;
  } catch (error) {
    logError('Failed to ensure winner invite:', error);
    throw new Error('Unable to create winner invitation.', { cause: error });
  }
}
