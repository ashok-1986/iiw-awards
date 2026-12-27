import { logError } from './src/lib/logError.ts';
import { sendNominationEmails } from './src/lib/mailer.ts';
import 'dotenv/config';
import express, { type NextFunction, type Response } from 'express';
import { and, eq } from 'drizzle-orm';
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
import { addEvidenceFile, deleteNominationWithEvidence, getEvidenceFile, isEvidenceReady } from './src/db/evidence.ts';
import { evidenceType, matchesSignature, MAX_EVIDENCE_BYTES, MAX_EVIDENCE_LINKS } from './src/lib/evidenceRules.ts';
import {
  castPublicVote,
  createNominationRecord,
  DuplicateSelfNominationError,
  ensureWinnerInviteForNomination,
  getAdminDashboardData,
  getJuryWorkspaceData,
  getPublicBootstrapData,
  getWinnerInviteByCode,
  isNominationsWindowOpen,
  resolveAndSyncUser,
  submitWinnerRsvp,
  upsertJuryScore,
} from './src/db/queries.ts';
import {
  JURY_SESSION_COOKIE,
  generateAccessCode,
  hashAccessCode,
  signJurySessionToken,
  signUploadToken,
  verifyAccessCode,
  verifyUploadToken,
} from './src/lib/jurySession.ts';
import { CONSENT_TEXT, NOTICE_VERSION } from './src/lib/consent.ts';
import { normaliseLink } from './src/lib/normaliseLink.ts';
import { SENSITIVE_CATEGORY_SLUGS } from './src/db/categoriesData.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
// Without this, Express prints part of a badly formed request body to the log.
app.use((error: unknown, _req: express.Request, res: express.Response, _next: NextFunction) => {
  logError('Request body rejected:', error);
  const status = (error as { status?: number }).status ?? 400;
  res.status(status).json({ error: 'The request could not be read.' });
});

// Simple in-memory rate limiter for jury access-code sign-in
const juryLoginAttempts = new Map<string, { count: number; resetAt: number }>();
const JURY_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const JURY_LOGIN_MAX_ATTEMPTS = 8;

function isJuryLoginRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = juryLoginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return false;
  }
  return entry.count >= JURY_LOGIN_MAX_ATTEMPTS;
}

function recordJuryLoginFailure(key: string): void {
  const now = Date.now();
  const entry = juryLoginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    juryLoginAttempts.set(key, { count: 1, resetAt: now + JURY_LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearJuryLoginFailures(key: string): void {
  juryLoginAttempts.delete(key);
}

function buildJuryCookieHeader(req: express.Request, token: string, maxAgeSeconds: number): string {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${JURY_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

// Behind Firebase Hosting req.ip is Google's proxy, so use the visitor address it passes on.
function clientIp(req: express.Request): string {
  const forwarded = req.headers['fastly-client-ip'];
  return (typeof forwarded === 'string' && forwarded) || req.ip || 'unknown';
}

// In-memory per-IP limiter (resets on restart; fine for a single instance)
function limitPerIp(name: string, max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: express.Request, res: Response, next: NextFunction) => {
    const key = `${name}:${clientIp(req)}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
    } else if (++entry.count > max) {
      res.status(429).json({ error: 'Too many requests from this connection. Please try again later.' });
      return;
    }
    next();
  };
}
const rsvpLimit = limitPerIp('rsvp', 20, 15 * 60 * 1000);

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
  if (req.user.authMethod === 'access_code') {
    res.status(403).json({ error: 'Forbidden: Administrator Google sign-in required.' });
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

// Public bootstrap: settings & active categories. Candidate dossiers are ONLY returned to authorized Jury or Admin.
app.get('/api/public/bootstrap', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const voterToken = req.user?.uid;

    let includeConfidentialNominees = false;
    if (req.user?.uid && req.user.email) {
      try {
        const resolved = await resolveAndSyncUser(
          req.user.uid,
          req.user.email,
          req.user.name ?? null,
        );
        const [settings] = await db.select().from(eventSettings).limit(1);
        const windowOpen = isNominationsWindowOpen(settings);
        if (resolved.isAdmin) {
          includeConfidentialNominees = true;
        } else if (resolved.isJury && !windowOpen) {
          includeConfidentialNominees = true;
        }
      } catch {
        includeConfidentialNominees = false;
      }
    }

    const data = await getPublicBootstrapData(voterToken, includeConfidentialNominees);
    res.json({ ...data, evidenceEnabled: await isEvidenceReady() });
  } catch (error) {
    logError('GET /api/public/bootstrap error:', error);
    res.status(500).json({ error: 'Failed to load awards data.' });
  }
});

// Public nomination submission (self or others)
app.post('/api/public/nominations', limitPerIp('nominate', 10, 60 * 60 * 1000), optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [settings] = await db.select().from(eventSettings).limit(1);
    if (!isNominationsWindowOpen(settings)) {
      res.status(403).json({
        error: 'Nominations have closed. The authorized Jury Panel is now reviewing submissions.',
      });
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
    const nomineeLinkedin = normaliseLink(String(body.nomineeLinkedin ?? '').trim());
    if (nomineeLinkedin === null) {
      res.status(400).json({ error: 'Please enter a full web link, such as instagram.com/name, or leave it blank.' });
      return;
    }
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

    const evidenceLinks = (Array.isArray(body.evidenceLinks) ? body.evidenceLinks : [])
      .map((link) => normaliseLink(String(link).trim()))
      .filter((link) => link !== '');
    if (evidenceLinks.length > MAX_EVIDENCE_LINKS || evidenceLinks.includes(null)) {
      res.status(400).json({ error: 'Please check the evidence links. Each should be one full web link, such as youtube.com/watch?v=...' });
      return;
    }

    const isMinor = body.isMinor === true;
    const guardianName = String(body.guardianName ?? '').trim().slice(0, 140);
    const guardianEmail = String(body.guardianEmail ?? '').trim().slice(0, 200);
    if (body.consentGeneral !== true || (nominationType === 'other' && body.consentOnBehalf !== true)) {
      res.status(400).json({ error: 'Please tick the consent boxes before submitting.' });
      return;
    }
    if (isMinor && (guardianName.length < 2 || !guardianEmail.includes('@') || body.consentGuardian !== true)) {
      res.status(400).json({ error: 'For a nominee under 18, parent or guardian details and consent are required.' });
      return;
    }
    if (!/^data:image\/(jpeg|png|webp);base64,./.test(portraitUrl)) {
      res.status(400).json({ error: 'Please add a photo of the nominee before submitting.' });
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

    const sensitive = SENSITIVE_CATEGORY_SLUGS.includes(cat.slug);
    if (sensitive && body.consentSensitive !== true) {
      res.status(400).json({ error: 'This category needs the nominee\u2019s explicit consent.' });
      return;
    }
    const consentText = [
      CONSENT_TEXT.general,
      nominationType === 'other' ? CONSENT_TEXT.onBehalf : '',
      sensitive ? CONSENT_TEXT.sensitive : '',
      isMinor ? CONSENT_TEXT.guardian : '',
    ].filter(Boolean).join(' ');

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
      portraitUrl,
      evidenceLinks: (await isEvidenceReady()) ? (evidenceLinks as string[]) : [],
      submittedByUid: req.user?.uid ?? null,
      consent: {
        noticeVersion: NOTICE_VERSION,
        consentText,
        sensitiveConsent: sensitive,
        isMinor,
        guardianName: isMinor ? guardianName : null,
        guardianEmail: isMinor ? guardianEmail : null,
      },
    });

    const { confirmationSent } = await sendNominationEmails({
      referenceCode: created.referenceCode,
      categoryName: cat.name,
      sensitiveCategory: sensitive,
      nominationType,
      nomineeName,
      nomineeEmail,
      nominatorName,
      nominatorEmail,
      isMinor,
      guardianEmail,
    });

    res.status(201).json({ nomination: created, uploadToken: signUploadToken(created.id), confirmationSent });
  } catch (error) {
    if (error instanceof DuplicateSelfNominationError) {
      res.status(409).json({
        error: 'A self-nomination with this email address has already been received. Please contact Inspiring Indian Women if you need to change it.',
      });
      return;
    }
    logError('POST /api/public/nominations error:', error);
    res.status(500).json({ error: 'Failed to submit nomination.' });
  }
});

// Supporting documents, sent one at a time straight after the nomination is saved
app.post(
  '/api/public/evidence',
  limitPerIp('evidence', 60, 60 * 60 * 1000),
  (req: express.Request, res: express.Response, next: NextFunction) => {
    // Checked before the file is read, so strangers cannot make us load large files.
    const nominationId = verifyUploadToken(String(req.headers['x-upload-token'] ?? ''));
    if (!nominationId) {
      res.status(403).json({ error: 'The time to add files to this nomination has passed.' });
      return;
    }
    res.locals.nominationId = nominationId;
    next();
  },
  express.raw({ type: 'application/octet-stream', limit: MAX_EVIDENCE_BYTES }),
  async (req: express.Request, res: express.Response) => {
    try {
      let name = '';
      try {
        name = decodeURIComponent(String(req.headers['x-file-name'] ?? ''));
      } catch {
        // An unreadable name is refused below.
      }
      name = name.replace(/[\p{Cc}\p{Cf}/\\]/gu, '').trim().slice(-120);
      const type = evidenceType(name);
      if (!type || !Buffer.isBuffer(req.body) || !matchesSignature(name, req.body)) {
        res.status(400).json({ error: 'This file type is not accepted, or the file is damaged.' });
        return;
      }
      if (!(await isEvidenceReady())) {
        res.status(503).json({ error: 'File upload is not available right now.' });
        return;
      }
      const result = await addEvidenceFile({
        nominationId: res.locals.nominationId as number,
        name,
        mime: type.mime,
        data: req.body,
      });
      if (result !== 'saved') {
        res.status(409).json({
          error: result === 'too_many' ? 'This nomination already has the maximum number of files.' : 'File storage is full. Please contact IIW.',
        });
        return;
      }
      res.status(201).json({ ok: true });
    } catch (error) {
      logError('POST /api/public/evidence error:', error);
      res.status(500).json({ error: 'The file could not be saved.' });
    }
  },
  (error: unknown, _req: express.Request, res: express.Response, _next: NextFunction) => {
    const status = (error as { status?: number }).status ?? 400;
    res.status(status).json({ error: status === 413 ? 'The file is larger than 10 MB.' : 'The file could not be read.' });
  },
);

// Confidential Jury Voting (strictly restricted to authorized Jury/Admin after nominations close)
app.post('/api/public/votes', requireAuth, requireJury, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [settings] = await db.select().from(eventSettings).limit(1);
    const resolved = await resolveAndSyncUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    if (!resolved.isAdmin && isNominationsWindowOpen(settings)) {
      res.status(403).json({
        error: 'Voting opens only after the nominations deadline has closed.',
      });
      return;
    }
    if (settings && !settings.votingOpen && !resolved.isAdmin) {
      res.status(403).json({ error: 'Voting is currently closed.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const categoryId = Number(body.categoryId);
    const nominationId = Number(body.nominationId);
    const voterToken = req.user!.uid;

    if (
      !Number.isInteger(categoryId) ||
      !Number.isInteger(nominationId)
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
    logError('POST /api/public/votes error:', error);
    res.status(500).json({ error: 'Failed to record vote.' });
  }
});

// Public token-gated Winner RSVP lookup and submission
app.get('/api/public/rsvp/:inviteCode', rsvpLimit, async (req, res) => {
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
    logError('GET /api/public/rsvp error:', error);
    res.status(500).json({ error: 'Failed to retrieve invitation.' });
  }
});

app.post('/api/public/rsvp/:inviteCode', rsvpLimit, async (req, res) => {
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

    const existing = await getWinnerInviteByCode(inviteCode);
    if (!existing) {
      res.status(404).json({ error: 'Invitation code not found.' });
      return;
    }
    const { isMinor } = existing.invite;
    const guestName = String(body.guestName ?? '').trim().slice(0, 140);
    // Adults get one guest. A second is accepted only for winners under 18.
    const guestName2 = isMinor ? String(body.guestName2 ?? '').trim().slice(0, 140) : '';

    if (isMinor && rsvpStatus === 'attending') {
      res.status(400).json({ error: 'A winner under 18 must attend with a parent or guardian.' });
      return;
    }
    if (rsvpStatus === 'attending_with_guest' && guestName.length < 2) {
      res.status(400).json({
        error: isMinor
          ? 'Please provide the parent or guardian’s full name.'
          : 'Please provide your guest’s full name.',
      });
      return;
    }

    const updated = await submitWinnerRsvp(inviteCode, {
      rsvpStatus: rsvpStatus as 'attending' | 'attending_with_guest' | 'declined',
      guestName,
      guestName2,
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

    res.json({ invite: { ...updated, isMinor } });
  } catch (error) {
    logError('POST /api/public/rsvp error:', error);
    res.status(500).json({ error: 'Failed to save RSVP.' });
  }
});

// Non-Google Jury Member login using authorized email + server-issued Access Code
app.post('/api/auth/jury-login', async (req, res) => {
  try {
    await ensureSeeded();
    const body = req.body as Record<string, unknown>;
    const email = String(body.email ?? '').trim().toLowerCase();
    const accessCode = String(body.accessCode ?? '').trim();

    if (!email.includes('@') || accessCode.length < 6 || accessCode.length > 64) {
      res.status(400).json({ error: 'Please enter a valid email address and access code.' });
      return;
    }

    const rateKey = `${clientIp(req)}:${email}`;
    if (isJuryLoginRateLimited(rateKey)) {
      res.status(429).json({
        error: 'Too many unsuccessful sign-in attempts. Please wait 15 minutes and try again.',
      });
      return;
    }

    const [juror] = await db
      .select()
      .from(juryMembers)
      .where(and(eq(juryMembers.email, email), eq(juryMembers.isActive, true)))
      .limit(1);

    if (!juror || !verifyAccessCode(accessCode, juror.accessCodeHash)) {
      recordJuryLoginFailure(rateKey);
      res.status(401).json({
        error: 'Invalid email or access code. Please check your credentials with the IIW Administrator.',
      });
      return;
    }

    clearJuryLoginFailures(rateKey);

    const token = signJurySessionToken(juror.email, juror.name);
    const cookieHeader = buildJuryCookieHeader(req, token, 7 * 24 * 60 * 60);
    res.setHeader('Set-Cookie', cookieHeader);

    const uid = `jury-local:${juror.email}`;
    const resolved = await resolveAndSyncUser(uid, juror.email, juror.name);
    res.json({
      user: {
        ...resolved,
        authMethod: 'access_code',
      },
    });
  } catch (error) {
    logError('POST /api/auth/jury-login error:', error);
    res.status(500).json({ error: 'Unable to sign in with access code.' });
  }
});

app.post('/api/auth/jury-logout', (req, res) => {
  res.setHeader('Set-Cookie', buildJuryCookieHeader(req, '', 0));
  res.json({ ok: true });
});

// Auth session role check
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = req.user!.name ?? null;
    const resolved = await resolveAndSyncUser(uid, email, displayName);
    res.json({
      user: {
        ...resolved,
        authMethod: req.user!.authMethod,
      },
    });
  } catch (error) {
    logError('GET /api/auth/me error:', error);
    res.status(500).json({ error: 'Failed to verify user session.' });
  }
});

// Jury Portal routes (candidates strictly hidden until nominations close for non-Admin jurors)
app.get('/api/jury/workspace', requireAuth, requireJury, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const resolved = await resolveAndSyncUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const [settings] = await db.select().from(eventSettings).limit(1);
    if (!resolved.isAdmin && isNominationsWindowOpen(settings)) {
      res.json({
        nominationsStillOpen: true,
        nominationsCloseAt: settings?.nominationsCloseAt ?? null,
        categories: [],
        nominees: [],
      });
      return;
    }

    const data = await getJuryWorkspaceData(req.user!.uid);
    res.json({
      nominationsStillOpen: false,
      nominationsCloseAt: settings?.nominationsCloseAt ?? null,
      ...data,
    });
  } catch (error) {
    logError('GET /api/jury/workspace error:', error);
    res.status(500).json({ error: 'Failed to load jury workspace.' });
  }
});

app.get('/api/jury/evidence/:id', requireAuth, requireJury, async (req: AuthRequest, res) => {
  try {
    const resolved = await resolveAndSyncUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const [settings] = await db.select().from(eventSettings).limit(1);
    if (!resolved.isAdmin && isNominationsWindowOpen(settings)) {
      res.status(403).json({ error: 'Documents open after the nominations deadline has passed.' });
      return;
    }
    const id = Number(req.params.id);
    const file = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await getEvidenceFile(id) : null;
    if (!file || (!resolved.isAdmin && file.nominationStatus === 'archived')) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.setHeader('Content-Type', file.mime ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.end(file.data);
  } catch (error) {
    logError('GET /api/jury/evidence error:', error);
    res.status(500).json({ error: 'Failed to load the document.' });
  }
});

app.post('/api/jury/scores', requireAuth, requireJury, async (req: AuthRequest, res) => {
  try {
    const resolved = await resolveAndSyncUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const [settings] = await db.select().from(eventSettings).limit(1);
    if (!resolved.isAdmin && isNominationsWindowOpen(settings)) {
      res.status(403).json({
        error: 'Jury scoring opens after the nominations deadline has passed.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const nominationId = Number(body.nominationId);
    const visionScore = Number(body.visionScore);
    const impactScore = Number(body.impactScore);
    const executionScore = Number(body.executionScore);
    const governanceScore = Number(body.governanceScore);
    const xFactorScore = Number(body.xFactorScore);
    const comments = String(body.comments ?? '').trim();
    const isDraft = body.isDraft === true;

    const validScore = (v: number) => Number.isInteger(v) && v >= 1 && v <= 10;

    if (
      !Number.isInteger(nominationId) ||
      !validScore(visionScore) ||
      !validScore(impactScore) ||
      !validScore(executionScore) ||
      !validScore(governanceScore) ||
      !validScore(xFactorScore) ||
      (!isDraft && comments.length < 5) ||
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
      xFactorScore,
      comments,
      isDraft,
    });

    if (!saved) {
      res.status(409).json({ error: 'This evaluation is already submitted. Use Update Evaluation.' });
      return;
    }

    res.json({ score: saved });
  } catch (error) {
    logError('POST /api/jury/scores error:', error);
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
    logError('GET /api/admin/dashboard error:', error);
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
    logError('PATCH /api/admin/nominations error:', error);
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
    await deleteNominationWithEvidence(id);
    res.json({ ok: true });
  } catch (error) {
    logError('DELETE /api/admin/nominations error:', error);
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
    logError('POST /api/admin/categories error:', error);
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
    logError('PATCH /api/admin/categories error:', error);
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

    res.status(201).json({
      juryMember: {
        id: member.id,
        email: member.email,
        name: member.name,
        title: member.title,
        organization: member.organization,
        isActive: member.isActive,
        createdAt: member.createdAt,
        hasAccessCode: Boolean(member.accessCodeHash),
      },
    });
  } catch (error) {
    logError('POST /api/admin/jury error:', error);
    res.status(500).json({ error: 'Failed to authorize jury member.' });
  }
});

// Bulk authorize jury emails (paste comma/semicolon/newline-separated list)
app.post('/api/admin/jury/bulk', requireAuth, requireAdmin, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawList = Array.isArray(body.emails)
      ? body.emails.map((v) => String(v))
      : String(body.emails ?? '').split(/[\s,;]+/);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const uniqueEmails = Array.from(
      new Set(
        rawList
          .map((item) => item.trim().toLowerCase())
          .filter((item) => emailRegex.test(item)),
      ),
    );

    if (uniqueEmails.length === 0) {
      res.status(400).json({ error: 'No valid email addresses found in the list.' });
      return;
    }
    if (uniqueEmails.length > 200) {
      res.status(400).json({ error: 'Please authorize up to 200 emails at a time.' });
      return;
    }

    for (const email of uniqueEmails) {
      const localPart = email.split('@')[0] ?? 'Juror';
      const defaultName = localPart
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .slice(0, 80);

      await db
        .insert(juryMembers)
        .values({
          email,
          name: defaultName || 'Jury Panelist',
          title: 'IIW Jury Panelist',
          organization: 'IIW She Inspires Awards',
          isActive: true,
        })
        .onConflictDoUpdate({
          target: juryMembers.email,
          set: { isActive: true },
        });
    }

    res.status(201).json({ addedCount: uniqueEmails.length, emails: uniqueEmails });
  } catch (error) {
    logError('POST /api/admin/jury/bulk error:', error);
    res.status(500).json({ error: 'Failed to bulk authorize jury emails.' });
  }
});

// Generate a one-time scrypt-hashed Access Code for a non-Google (Outlook, Yahoo, iCloud, etc.) juror
app.post('/api/admin/jury/:id/generate-code', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid jury member ID.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(juryMembers)
      .where(eq(juryMembers.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Jury member not found.' });
      return;
    }

    const accessCode = generateAccessCode();
    const accessCodeHash = hashAccessCode(accessCode);

    await db
      .update(juryMembers)
      .set({ accessCodeHash, isActive: true })
      .where(eq(juryMembers.id, id));

    res.json({
      accessCode,
      email: existing.email,
      name: existing.name,
    });
  } catch (error) {
    logError('POST /api/admin/jury/:id/generate-code error:', error);
    res.status(500).json({ error: 'Failed to generate access code.' });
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
    logError('PATCH /api/admin/jury error:', error);
    res.status(500).json({ error: 'Failed to update juror.' });
  }
});

app.delete('/api/admin/jury/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(juryMembers).where(eq(juryMembers.id, id));
    res.json({ ok: true });
  } catch (error) {
    logError('DELETE /api/admin/jury error:', error);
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
        nominationsCloseAt:
          body.nominationsCloseAt === null || body.nominationsCloseAt === ''
            ? null
            : typeof body.nominationsCloseAt === 'string'
              ? body.nominationsCloseAt.trim()
              : current.nominationsCloseAt,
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
    logError('PATCH /api/admin/settings error:', error);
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
    logError('POST /api/admin/winner-invites error:', error);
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
    logError('PATCH /api/admin/winner-invites error:', error);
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
    console.log(`IIW She Inspires Awards server listening on http://0.0.0.0:${port}`);
  });
}

// Vercel runs the app as a function (see api/index.js), so it must not open its own port there.
if (!process.env['VERCEL']) {
  startServer();
}

export default app;
