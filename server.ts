import 'dotenv/config';
import express, { type NextFunction, type Response } from 'express';
import { eq } from 'drizzle-orm';
import path from 'path';
import { fileURLToPath } from 'url';
import { db } from './src/db/index.ts';
import {
  categories,
  eventSettings,
  juryMembers,
  nominations,
  winnerInvites,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  castPublicVote,
  createNominationRecord,
  ensureWinnerInviteForNomination,
  getAdminDashboardData,
  getJuryWorkspaceData,
  getPublicBootstrapData,
  getWinnerInviteByCode,
  resolveAndSyncUser,
  submitWinnerRsvp,
  upsertJuryScore,
} from './src/db/queries.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const requireJury = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user?.uid || !req.user.email) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const resolved = await resolveAndSyncUser(
      req.user.uid,
      req.user.email,
      req.user.name ?? null,
    );
    if (!resolved.isJury) {
      res.status(403).json({ error: 'Forbidden: Jury panel authorization required.' });
      return;
    }
    next();
  } catch {
    res.status(500).json({ error: 'Failed to verify jury permissions.' });
  }
};

const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user?.uid || !req.user.email) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    const resolved = await resolveAndSyncUser(
      req.user.uid,
      req.user.email,
      req.user.name ?? null,
    );
    if (!resolved.isAdmin) {
      res.status(403).json({ error: 'Forbidden: Administrator privileges required.' });
      return;
    }
    next();
  } catch {
    res.status(500).json({ error: 'Failed to verify administrator permissions.' });
  }
};

// Public bootstrap: settings, active categories, public nominees, and voter's locked categories
app.get('/api/public/bootstrap', async (req, res) => {
  try {
    await ensureSeeded();
    const voterToken =
      typeof req.query.voterToken === 'string' ? req.query.voterToken : undefined;
    const data = await getPublicBootstrapData(voterToken);
    res.json(data);
  } catch (error) {
    console.error('GET /api/public/bootstrap error:', error);
    res.status(500).json({ error: 'Failed to load awards data.' });
  }
});

// Public nomination submission (self or others)
app.post('/api/public/nominations', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [settings] = await db.select().from(eventSettings).limit(1);
    if (settings && !settings.nominationsOpen) {
      res.status(403).json({ error: 'Nominations are currently closed.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const categoryId = Number(body.categoryId);
    const nominationType = body.nominationType === 'self' ? 'self' : 'other';
    const nomineeName = String(body.nomineeName ?? '').trim();
    const nomineeTitle = String(body.nomineeTitle ?? '').trim();
    const nomineeOrg = String(body.nomineeOrg ?? '').trim();
    const nomineeEmail = String(body.nomineeEmail ?? '').trim();
    const nomineePhone = String(body.nomineePhone ?? '').trim();
    const nomineeLinkedin = String(body.nomineeLinkedin ?? '').trim();
    const nominatorName =
      nominationType === 'self'
        ? nomineeName
        : String(body.nominatorName ?? '').trim();
    const nominatorEmail =
      nominationType === 'self'
        ? nomineeEmail
        : String(body.nominatorEmail ?? '').trim();
    const nominatorPhone =
      nominationType === 'self'
        ? nomineePhone
        : String(body.nominatorPhone ?? '').trim();
    const nominatorRelation =
      nominationType === 'self'
        ? 'Self'
        : String(body.nominatorRelation ?? 'Colleague').trim();
    const impactSummary = String(body.impactSummary ?? '').trim();
    const keyAchievements = String(body.keyAchievements ?? '').trim();
    const portraitUrl = String(body.portraitUrl ?? '').trim();

    if (
      !Number.isInteger(categoryId) ||
      categoryId <= 0 ||
      nomineeName.length < 2 ||
      nomineeName.length > 140 ||
      nomineeTitle.length < 2 ||
      nomineeTitle.length > 160 ||
      nomineeOrg.length < 2 ||
      nomineeOrg.length > 160 ||
      !nomineeEmail.includes('@') ||
      nominatorName.length < 2 ||
      !nominatorEmail.includes('@') ||
      impactSummary.length < 20 ||
      impactSummary.length > 3000 ||
      keyAchievements.length < 10 ||
      keyAchievements.length > 3000
    ) {
      res.status(400).json({
        error: 'Please complete all required nomination fields with valid details.',
      });
      return;
    }

    if (portraitUrl.length > 350000) {
      res.status(400).json({
        error: 'Portrait image payload is too large. Please upload a smaller image.',
      });
      return;
    }

    const [cat] = await db
      .select()
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);

    if (!cat || !cat.isActive) {
      res.status(400).json({ error: 'Selected award category is invalid or inactive.' });
      return;
    }

    const initials = nomineeName
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');

    const created = await createNominationRecord({
      categoryId,
      nominationType,
      nomineeName,
      nomineeTitle,
      nomineeOrg,
      nomineeEmail,
      nomineePhone,
      nomineeLinkedin,
      nominatorName,
      nominatorEmail,
      nominatorPhone,
      nominatorRelation,
      impactSummary,
      keyAchievements,
      portraitUrl: portraitUrl || `monogram:${initials || 'AL'}`,
      submittedByUid: req.user?.uid ?? null,
    });

    res.status(201).json({ nomination: created });
  } catch (error) {
    console.error('POST /api/public/nominations error:', error);
    res.status(500).json({ error: 'Failed to submit nomination.' });
  }
});

// Public Popular Choice voting (1 vote per category per visitor)
app.post('/api/public/votes', async (req, res) => {
  try {
    await ensureSeeded();
    const [settings] = await db.select().from(eventSettings).limit(1);
    if (settings && !settings.votingOpen) {
      res.status(403).json({ error: 'Public voting is currently closed.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const categoryId = Number(body.categoryId);
    const nominationId = Number(body.nominationId);
    const voterToken = String(body.voterToken ?? '').trim();

    if (
      !Number.isInteger(categoryId) ||
      !Number.isInteger(nominationId) ||
      voterToken.length < 8 ||
      voterToken.length > 128
    ) {
      res.status(400).json({ error: 'Invalid vote payload.' });
      return;
    }

    const result = await castPublicVote(categoryId, nominationId, voterToken);
    if (!result.ok) {
      res.status(result.code).json({ error: result.error });
      return;
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('POST /api/public/votes error:', error);
    res.status(500).json({ error: 'Failed to record vote.' });
  }
});

// Public token-gated Winner RSVP lookup and submission
app.get('/api/public/rsvp/:inviteCode', async (req, res) => {
  try {
    await ensureSeeded();
    const inviteCode = String(req.params.inviteCode ?? '').trim();
    if (inviteCode.length < 4 || inviteCode.length > 64) {
      res.status(400).json({ error: 'Invalid invitation code format.' });
      return;
    }

    const result = await getWinnerInviteByCode(inviteCode);
    if (!result) {
      res.status(404).json({ error: 'Invitation code not found.' });
      return;
    }

    res.json(result);
  } catch (error) {
    console.error('GET /api/public/rsvp error:', error);
    res.status(500).json({ error: 'Failed to retrieve invitation.' });
  }
});

app.post('/api/public/rsvp/:inviteCode', async (req, res) => {
  try {
    await ensureSeeded();
    const inviteCode = String(req.params.inviteCode ?? '').trim();
    const body = req.body as Record<string, unknown>;
    const rsvpStatus = String(body.rsvpStatus ?? '');

    if (
      !['attending', 'attending_with_guest', 'declined'].includes(rsvpStatus)
    ) {
      res.status(400).json({ error: 'Invalid RSVP selection.' });
      return;
    }

    if (
      rsvpStatus === 'attending_with_guest' &&
      String(body.guestName ?? '').trim().length < 2
    ) {
      res.status(400).json({ error: 'Please provide your guest’s full name.' });
      return;
    }

    const updated = await submitWinnerRsvp(inviteCode, {
      rsvpStatus: rsvpStatus as 'attending' | 'attending_with_guest' | 'declined',
      guestName: typeof body.guestName === 'string' ? body.guestName : undefined,
      dietaryNotes:
        typeof body.dietaryNotes === 'string' ? body.dietaryNotes : undefined,
      specialRequests:
        typeof body.specialRequests === 'string'
          ? body.specialRequests
          : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Invitation code not found.' });
      return;
    }

    res.json({ invite: updated });
  } catch (error) {
    console.error('POST /api/public/rsvp error:', error);
    res.status(500).json({ error: 'Failed to save RSVP.' });
  }
});

// Auth session role check
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = req.user!.name ?? null;
    const resolved = await resolveAndSyncUser(uid, email, displayName);
    res.json({ user: resolved });
  } catch (error) {
    console.error('GET /api/auth/me error:', error);
    res.status(500).json({ error: 'Failed to verify user session.' });
  }
});

// Jury Portal routes
app.get('/api/jury/workspace', requireAuth, requireJury, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const data = await getJuryWorkspaceData(req.user!.uid);
    res.json(data);
  } catch (error) {
    console.error('GET /api/jury/workspace error:', error);
    res.status(500).json({ error: 'Failed to load jury workspace.' });
  }
});

app.post('/api/jury/scores', requireAuth, requireJury, async (req: AuthRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const nominationId = Number(body.nominationId);
    const visionScore = Number(body.visionScore);
    const impactScore = Number(body.impactScore);
    const executionScore = Number(body.executionScore);
    const governanceScore = Number(body.governanceScore);
    const comments = String(body.comments ?? '').trim();

    const validScore = (v: number) => Number.isInteger(v) && v >= 1 && v <= 10;

    if (
      !Number.isInteger(nominationId) ||
      !validScore(visionScore) ||
      !validScore(impactScore) ||
      !validScore(executionScore) ||
      !validScore(governanceScore) ||
      comments.length < 5 ||
      comments.length > 2000
    ) {
      res.status(400).json({
        error: 'Scores must be integers from 1 to 10 with written deliberation comments.',
      });
      return;
    }

    const saved = await upsertJuryScore({
      nominationId,
      jurorUid: req.user!.uid,
      jurorEmail: (req.user!.email ?? '').toLowerCase(),
      jurorName: req.user!.name ?? req.user!.email ?? 'Jury Panelist',
      visionScore,
      impactScore,
      executionScore,
      governanceScore,
      comments,
    });

    res.json({ score: saved });
  } catch (error) {
    console.error('POST /api/jury/scores error:', error);
    res.status(500).json({ error: 'Failed to save evaluation.' });
  }
});

// Admin Command Dashboard routes
app.get('/api/admin/dashboard', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureSeeded();
    const data = await getAdminDashboardData();
    res.json(data);
  } catch (error) {
    console.error('GET /api/admin/dashboard error:', error);
    res.status(500).json({ error: 'Failed to load admin dashboard.' });
  }
});

app.patch('/api/admin/nominations/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid nomination ID.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const updates: Partial<typeof nominations.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof body.status === 'string') {
      if (!['pending', 'approved', 'finalist', 'winner', 'archived'].includes(body.status)) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }
      updates.status = body.status;
    }

    if (body.categoryId !== undefined) {
      const cid = Number(body.categoryId);
      if (!Number.isInteger(cid) || cid <= 0) {
        res.status(400).json({ error: 'Invalid category ID.' });
        return;
      }
      updates.categoryId = cid;
    }

    const [updated] = await db
      .update(nominations)
      .set(updates)
      .where(eq(nominations.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Nomination not found.' });
      return;
    }

    let winnerInvite = null;
    if (updated.status === 'winner') {
      winnerInvite = await ensureWinnerInviteForNomination(updated.id);
    }

    res.json({ nomination: updated, winnerInvite });
  } catch (error) {
    console.error('PATCH /api/admin/nominations error:', error);
    res.status(500).json({ error: 'Failed to update nomination.' });
  }
});

app.delete('/api/admin/nominations/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid nomination ID.' });
      return;
    }
    await db.delete(nominations).where(eq(nominations.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/admin/nominations error:', error);
    res.status(500).json({ error: 'Failed to delete nomination.' });
  }
});

app.post('/api/admin/categories', requireAuth, requireAdmin, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const name = String(body.name ?? '').trim();
    const description = String(body.description ?? '').trim();
    const displayOrder = Number(body.displayOrder ?? 10);

    if (name.length < 2 || description.length < 10) {
      res.status(400).json({ error: 'Category name and description are required.' });
      return;
    }

    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-3)}`;

    const [created] = await db
      .insert(categories)
      .values({
        slug,
        name,
        description,
        displayOrder: Number.isFinite(displayOrder) ? displayOrder : 10,
        isActive: true,
      })
      .returning();

    res.status(201).json({ category: created });
  } catch (error) {
    console.error('POST /api/admin/categories error:', error);
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

app.patch('/api/admin/categories/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body as Record<string, unknown>;
    const updates: Partial<typeof categories.$inferInsert> = {};

    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      updates.name = body.name.trim();
    }
    if (typeof body.description === 'string' && body.description.trim().length >= 5) {
      updates.description = body.description.trim();
    }
    if (typeof body.isActive === 'boolean') {
      updates.isActive = body.isActive;
    }

    const [updated] = await db
      .update(categories)
      .set(updates)
      .where(eq(categories.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }

    res.json({ category: updated });
  } catch (error) {
    console.error('PATCH /api/admin/categories error:', error);
    res.status(500).json({ error: 'Failed to update category.' });
  }
});

app.post('/api/admin/jury', requireAuth, requireAdmin, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const email = String(body.email ?? '').trim().toLowerCase();
    const name = String(body.name ?? '').trim();
    const title = String(body.title ?? '').trim();
    const organization = String(body.organization ?? '').trim();

    if (!email.includes('@') || name.length < 2 || title.length < 2 || organization.length < 2) {
      res.status(400).json({ error: 'Complete juror name, email, title, and organization.' });
      return;
    }

    const [member] = await db
      .insert(juryMembers)
      .values({ email, name, title, organization, isActive: true })
      .onConflictDoUpdate({
        target: juryMembers.email,
        set: { name, title, organization, isActive: true },
      })
      .returning();

    res.status(201).json({ juryMember: member });
  } catch (error) {
    console.error('POST /api/admin/jury error:', error);
    res.status(500).json({ error: 'Failed to authorize jury member.' });
  }
});

app.patch('/api/admin/jury/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body as Record<string, unknown>;
    if (typeof body.isActive !== 'boolean') {
      res.status(400).json({ error: 'isActive boolean required.' });
      return;
    }
    const [updated] = await db
      .update(juryMembers)
      .set({ isActive: body.isActive })
      .where(eq(juryMembers.id, id))
      .returning();

    res.json({ juryMember: updated });
  } catch (error) {
    console.error('PATCH /api/admin/jury error:', error);
    res.status(500).json({ error: 'Failed to update juror.' });
  }
});

app.delete('/api/admin/jury/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(juryMembers).where(eq(juryMembers.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/admin/jury error:', error);
    res.status(500).json({ error: 'Failed to remove juror.' });
  }
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [current] = await db.select().from(eventSettings).limit(1);
    if (!current) {
      res.status(404).json({ error: 'Settings not initialized.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const [updated] = await db
      .update(eventSettings)
      .set({
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : current.title,
        subtitle:
          typeof body.subtitle === 'string' && body.subtitle.trim()
            ? body.subtitle.trim()
            : current.subtitle,
        ceremonyDate:
          typeof body.ceremonyDate === 'string' && body.ceremonyDate.trim()
            ? body.ceremonyDate.trim()
            : current.ceremonyDate,
        venueName:
          typeof body.venueName === 'string' && body.venueName.trim()
            ? body.venueName.trim()
            : current.venueName,
        venueAddress:
          typeof body.venueAddress === 'string' && body.venueAddress.trim()
            ? body.venueAddress.trim()
            : current.venueAddress,
        dressCode:
          typeof body.dressCode === 'string' && body.dressCode.trim()
            ? body.dressCode.trim()
            : current.dressCode,
        votingOpen: typeof body.votingOpen === 'boolean' ? body.votingOpen : current.votingOpen,
        nominationsOpen:
          typeof body.nominationsOpen === 'boolean'
            ? body.nominationsOpen
            : current.nominationsOpen,
        showcasePublished:
          typeof body.showcasePublished === 'boolean'
            ? body.showcasePublished
            : current.showcasePublished,
        updatedAt: new Date(),
      })
      .where(eq(eventSettings.id, current.id))
      .returning();

    res.json({ settings: updated });
  } catch (error) {
    console.error('PATCH /api/admin/settings error:', error);
    res.status(500).json({ error: 'Failed to update event settings.' });
  }
});

app.post('/api/admin/winner-invites', requireAuth, requireAdmin, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const nominationId = Number(body.nominationId);
    const tableNumber =
      typeof body.tableNumber === 'string' ? body.tableNumber : undefined;

    if (!Number.isInteger(nominationId) || nominationId <= 0) {
      res.status(400).json({ error: 'Valid nominationId required.' });
      return;
    }

    const invite = await ensureWinnerInviteForNomination(nominationId, tableNumber);
    if (!invite) {
      res.status(404).json({ error: 'Nomination not found.' });
      return;
    }
    res.status(201).json({ invite });
  } catch (error) {
    console.error('POST /api/admin/winner-invites error:', error);
    res.status(500).json({ error: 'Failed to generate winner invite.' });
  }
});

app.patch('/api/admin/winner-invites/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const body = req.body as Record<string, unknown>;
    const tableNumber = String(body.tableNumber ?? '').trim();
    if (!tableNumber) {
      res.status(400).json({ error: 'tableNumber is required.' });
      return;
    }
    const [updated] = await db
      .update(winnerInvites)
      .set({ tableNumber })
      .where(eq(winnerInvites.id, id))
      .returning();

    res.json({ invite: updated });
  } catch (error) {
    console.error('PATCH /api/admin/winner-invites error:', error);
    res.status(500).json({ error: 'Failed to update table assignment.' });
  }
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);

  if (process.env['NODE_ENV'] !== 'production') {
    process.env['DISABLE_HMR'] = 'true';
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Aurelia Leadership Awards server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
