import { NextResponse } from 'next/server';
import { listUserCompanies } from '@/lib/auth/acl';
import { joinCompanyByCode } from '@/lib/auth/companies';
import { authenticateUser } from '@/lib/auth/users';
import { createSession, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Use email + password. Optional: slug + accessCode to join a workspace.' },
        { status: 400 }
      );
    }

    const user = await authenticateUser(email, password);
    if (!user) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const slug = typeof body.slug === 'string' ? body.slug : '';
    const accessCode = typeof body.accessCode === 'string' ? body.accessCode : '';
    let joined = null;
    if (slug && accessCode) {
      joined = await joinCompanyByCode(user.id, slug, accessCode);
      if (!joined) {
        return NextResponse.json({ error: 'Invalid company credentials' }, { status: 401 });
      }
    }

    const { token, expiresAt } = await createSession(user.id);
    const companies = await listUserCompanies(user.id);
    const response = NextResponse.json({ user, companies, joined });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'An error occurred. Please try again.' }, { status: 500 });
  }
}
