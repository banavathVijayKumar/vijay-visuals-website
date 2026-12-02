import type { Request, Response, NextFunction } from 'express';
import { getOrCreateUser } from '../db/users.ts';

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  role: string;
  preferredLang: string;
  savedAddressesJson: string;
}

export interface VerifiedSupabaseUser {
  id: string;
  email: string;
  fullName: string;
}

export interface AuthRequest extends Request {
  user?: VerifiedSupabaseUser;
  dbUser?: AuthUserRecord;
}

const SUPABASE_USER_PATH = '/auth/v1/user';
const SAFE_ERROR_NAMES = new Set(['Error', 'TypeError', 'SyntaxError', 'AbortError']);

function normalizeSupabaseBaseUrl(value: string): string {
  let normalized = value.trim().replace(/\/+$/, '');
  normalized = normalized.replace(/\/(auth|rest)\/v1$/, '');
  return normalized.replace(/\/+$/, '');
}

function getSupabaseConfig(): { url: string; anonKey: string } {
  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const rawAnonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  return {
    url: normalizeSupabaseBaseUrl(rawUrl),
    anonKey: rawAnonKey.trim(),
  };
}

function logAuthFailure(error: unknown): void {
  const name = error instanceof Error && SAFE_ERROR_NAMES.has(error.name) ? error.name : 'Error';
  console.error(`Supabase authentication failed: ${name}`);
}

interface GoTrueUserPayload {
  id?: unknown;
  email?: unknown;
  user_metadata?: unknown;
}

async function verifySupabaseAccessToken(token: string): Promise<VerifiedSupabaseUser> {
  if (!token) throw new Error('Missing access token');

  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) throw new Error('Supabase auth is not configured');

  const userRes = await fetch(`${url}${SUPABASE_USER_PATH}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: anonKey,
    },
  });
  if (!userRes.ok) throw new Error('Supabase user lookup failed');

  const payload = ((await userRes.json()) ?? {}) as GoTrueUserPayload;
  const id = typeof payload.id === 'string' ? payload.id : '';
  if (!id) throw new Error('Supabase user id is missing');

  const metadata =
    payload.user_metadata && typeof payload.user_metadata === 'object'
      ? (payload.user_metadata as { full_name?: unknown; name?: unknown })
      : {};
  const fullName =
    typeof metadata.full_name === 'string' && metadata.full_name
      ? metadata.full_name
      : typeof metadata.name === 'string'
        ? metadata.name
        : '';

  return {
    id,
    email: typeof payload.email === 'string' ? payload.email : '',
    fullName,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const supaUser = await verifySupabaseAccessToken(token);
    req.user = supaUser;
    req.dbUser = await getOrCreateUser(supaUser.id, supaUser.email, supaUser.fullName);
  } catch (error) {
    logAuthFailure(error);
    return res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
  next();
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const supaUser = await verifySupabaseAccessToken(token);
    req.user = supaUser;
    req.dbUser = await getOrCreateUser(supaUser.id, supaUser.email, supaUser.fullName);
  } catch (error) {
    logAuthFailure(error);
  }
  next();
};
