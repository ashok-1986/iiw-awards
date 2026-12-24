import crypto from 'crypto';

export const JURY_SESSION_COOKIE = '__session' /* Firebase Hosting forwards only this cookie */;
export const JURY_TOKEN_PREFIX = 'iiw.';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

if ((process.env['SESSION_SECRET']?.length ?? 0) < 16) {
  console.warn('SESSION_SECRET is missing or short: jurors will be signed out on every restart.');
}

// Session signing key from env with secure per-process fallback
const SECRET =
  process.env['SESSION_SECRET'] && process.env['SESSION_SECRET'].length >= 16
    ? process.env['SESSION_SECRET']
    : crypto.randomBytes(32).toString('hex');

export interface JurySessionPayload {
  email: string;
  name: string;
  exp: number;
}

export function generateAccessCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < bytes.length; i += 1) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `IIW-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function hashAccessCode(code: string): string {
  const normalized = code.trim().toUpperCase().replace(/\s+/g, '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAccessCode(code: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const normalized = code.trim().toUpperCase().replace(/\s+/g, '');
  try {
    const derived = crypto.scryptSync(normalized, salt, 64);
    const storedBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function signJurySessionToken(email: string, name: string): string {
  const payload: JurySessionPayload = {
    email: email.trim().toLowerCase(),
    name: name.trim() || email.trim(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SECRET)
    .update(data)
    .digest('base64url');
  return `${JURY_TOKEN_PREFIX}${data}.${sig}`;
}

export function verifyJurySessionToken(rawToken: string): JurySessionPayload | null {
  if (!rawToken || !rawToken.startsWith(JURY_TOKEN_PREFIX)) return null;
  const body = rawToken.slice(JURY_TOKEN_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0) return null;

  const data = body.slice(0, dotIdx);
  const sig = body.slice(dotIdx + 1);
  if (!data || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SECRET)
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8'),
    ) as Partial<JurySessionPayload>;
    if (
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      email: parsed.email.toLowerCase(),
      name: typeof parsed.name === 'string' ? parsed.name : parsed.email,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

// Lets the person who has just submitted a nomination add files to it, for one hour.
const UPLOAD_TTL_MS = 60 * 60 * 1000;
const uploadSignature = (body: string) =>
  crypto.createHmac('sha256', SECRET).update(`evidence.${body}`).digest('base64url');

export function signUploadToken(nominationId: number): string {
  const body = `${nominationId}.${Date.now() + UPLOAD_TTL_MS}`;
  return `${body}.${uploadSignature(body)}`;
}

export function verifyUploadToken(token: string): number | null {
  const [id, exp, signature] = token.split('.');
  if (!id || !exp || !signature) return null;
  const given = Buffer.from(signature);
  const expected = Buffer.from(uploadSignature(`${id}.${exp}`));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  return Number(exp) > Date.now() ? Number(id) : null;
}
