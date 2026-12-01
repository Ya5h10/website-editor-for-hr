import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE,
  destroySession,
  getSessionTokenFromRequest,
  sessionCookieOptions,
} from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const token = await getSessionTokenFromRequest(request);
  await destroySession(token);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', {
    ...sessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
  return response;
}
