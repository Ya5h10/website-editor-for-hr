import { NextResponse } from 'next/server';
import {
  getSessionTokenFromRequest,
  getUserBySessionToken,
} from '@/lib/auth/session';

export const runtime = 'nodejs';

/**
 * Returns the raw session token for the collab WebSocket handshake.
 * Cookie is httpOnly; the browser cannot read it, so the app fetches it over HTTPS/same-origin.
 */
export async function GET(request: Request) {
  const token = await getSessionTokenFromRequest(request);
  const user = await getUserBySessionToken(token);
  if (!user || !token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({ token, user });
}
