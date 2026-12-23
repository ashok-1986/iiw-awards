import { logError } from '../lib/logError.ts';
import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  JURY_SESSION_COOKIE,
  JURY_TOKEN_PREFIX,
  parseCookieValue,
  verifyJurySessionToken,
} from '../lib/jurySession.ts';

export interface AuthenticatedPrincipal {
  uid: string;
  email: string;
  name?: string;
  authMethod: 'google' | 'access_code';
}

export interface AuthRequest extends Request {
  user?: AuthenticatedPrincipal;
}

async function resolvePrincipalFromRequest(
  req: AuthRequest,
): Promise<AuthenticatedPrincipal | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      if (token.startsWith(JURY_TOKEN_PREFIX)) {
        const parsed = verifyJurySessionToken(token);
        if (parsed) {
          return {
            uid: `jury-local:${parsed.email}`,
            email: parsed.email,
            name: parsed.name,
            authMethod: 'access_code',
          };
        }
        return null;
      }

      const decoded = await adminAuth.verifyIdToken(token);
      return {
        uid: decoded.uid,
        // Roles are granted by email, so only a verified email counts.
        email: decoded.email_verified ? (decoded.email ?? '').toLowerCase() : '',
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
        authMethod: 'google',
      };
    }
  }

  const cookieToken = parseCookieValue(req.headers.cookie, JURY_SESSION_COOKIE);
  if (cookieToken) {
    const parsed = verifyJurySessionToken(cookieToken);
    if (parsed) {
      return {
        uid: `jury-local:${parsed.email}`,
        email: parsed.email,
        name: parsed.name,
        authMethod: 'access_code',
      };
    }
  }

  return null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const principal = await resolvePrincipalFromRequest(req);
    if (!principal) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    req.user = principal;
    next();
  } catch (error) {
    logError('Error verifying authentication:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const principal = await resolvePrincipalFromRequest(req);
    req.user = principal ?? undefined;
  } catch {
    req.user = undefined;
  }
  next();
};
