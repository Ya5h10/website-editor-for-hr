import { createHash, randomBytes } from 'crypto';
import { cookies } from 'next/headers';
import { query } from '@/lib/db';

export const SESSION_COOKIE = 'orbit_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface AuthUser {
  id: string;
  email: string;
  display_name: string;
  avatar_color: string;
}

export interface SessionRecord {
  id: string;
  user_id: string;
  expires_at: string;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = createSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt.toISOString()]
  );

  return { token, expiresAt };
}

export async function destroySession(token: string | undefined | null) {
  if (!token) return;
  await query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
}

export async function getUserBySessionToken(
  token: string | undefined | null
): Promise<AuthUser | null> {
  if (!token) return null;

  const result = await query<AuthUser & { session_id: string; expires_at: Date }>(
    `SELECT u.id, u.email, u.display_name, u.avatar_color, s.id AS session_id, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
     LIMIT 1`,
    [hashToken(token)]
  );

  const row = result.rows[0];
  if (!row) return null;

  if (new Date(row.expires_at).getTime() < Date.now()) {
    await query(`DELETE FROM sessions WHERE id = $1`, [row.session_id]);
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    avatar_color: row.avatar_color,
  };
}

export async function getSessionUserFromCookies(): Promise<AuthUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  return getUserBySessionToken(token);
}

export async function getSessionTokenFromRequest(request: Request): Promise<string | null> {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  if (match?.[1]) {
    return decodeURIComponent(match[1]);
  }

  const auth = request.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    return auth.slice('Bearer '.length).trim();
  }

  return null;
}

export async function requireUser(request: Request): Promise<AuthUser> {
  const token = await getSessionTokenFromRequest(request);
  const user = await getUserBySessionToken(token);
  if (!user) {
    const err = new Error('Unauthorized');
    (err as Error & { status: number }).status = 401;
    throw err;
  }
  return user;
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  };
}
