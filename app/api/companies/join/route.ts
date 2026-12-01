import { NextResponse } from 'next/server';
import { httpErrorResponse } from '@/lib/auth/acl';
import { acceptInvite, joinCompanyByCode } from '@/lib/auth/companies';
import { requireUser } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();

    if (typeof body.inviteToken === 'string' && body.inviteToken.trim()) {
      const company = await acceptInvite(user.id, body.inviteToken, user.email);
      if (!company) {
        return NextResponse.json({ error: 'Invalid or expired invite' }, { status: 400 });
      }
      return NextResponse.json({ company });
    }

    const slug = typeof body.slug === 'string' ? body.slug : '';
    const accessCode = typeof body.accessCode === 'string' ? body.accessCode : '';
    if (!slug || !accessCode) {
      return NextResponse.json(
        { error: 'Provide inviteToken or slug + accessCode' },
        { status: 400 }
      );
    }

    const company = await joinCompanyByCode(user.id, slug, accessCode);
    if (!company) {
      return NextResponse.json({ error: 'Invalid company credentials' }, { status: 401 });
    }
    return NextResponse.json({ company });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
