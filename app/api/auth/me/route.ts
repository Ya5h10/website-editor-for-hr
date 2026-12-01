import { NextResponse } from 'next/server';
import { listUserCompanies } from '@/lib/auth/acl';
import {
  getSessionTokenFromRequest,
  getUserBySessionToken,
} from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const token = await getSessionTokenFromRequest(request);
  const user = await getUserBySessionToken(token);
  if (!user) {
    return NextResponse.json({ user: null, companies: [] }, { status: 401 });
  }
  const companies = await listUserCompanies(user.id);
  return NextResponse.json({ user, companies });
}
