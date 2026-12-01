import { NextResponse } from 'next/server';
import { createCompanyForUser, acceptInvite } from '@/lib/auth/companies';
import { createUser, findUserByEmail } from '@/lib/auth/users';
import { createSession, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const companyName = typeof body.companyName === 'string' ? body.companyName.trim() : '';
    const inviteToken = typeof body.inviteToken === 'string' ? body.inviteToken.trim() : '';

    if (!email || !password || password.length < 6 || !displayName) {
      return NextResponse.json(
        { error: 'Email, display name, and password (6+ chars) are required' },
        { status: 400 }
      );
    }

    if (await findUserByEmail(email)) {
      return NextResponse.json({ error: 'Email already registered' }, { status: 409 });
    }

    const user = await createUser({ email, password, displayName });
    let company: { id: string; slug: string; name: string } | null = null;

    if (inviteToken) {
      company = await acceptInvite(user.id, inviteToken, email);
      if (!company) {
        return NextResponse.json({ error: 'Invalid or expired invite' }, { status: 400 });
      }
    } else if (companyName) {
      company = await createCompanyForUser({
        userId: user.id,
        name: companyName,
      });
    }

    const { token, expiresAt } = await createSession(user.id);
    const response = NextResponse.json({
      user,
      company,
    });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return response;
  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json({ error: 'Signup failed' }, { status: 500 });
  }
}
