import { NextResponse } from 'next/server';
import { httpErrorResponse, requireCompanyAccess } from '@/lib/auth/acl';
import { createInvite, getCompanyJoinInfo } from '@/lib/auth/companies';
import { requireUser } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();
    const companyId = typeof body.companyId === 'string' ? body.companyId : '';
    if (!companyId) {
      return NextResponse.json({ error: 'companyId is required' }, { status: 400 });
    }

    await requireCompanyAccess(user, companyId, 'owner');
    const invite = await createInvite({
      companyId,
      createdBy: user.id,
      email: typeof body.email === 'string' ? body.email : undefined,
      role: body.role === 'viewer' || body.role === 'owner' ? body.role : 'editor',
    });
    const company = await getCompanyJoinInfo(companyId);

    return NextResponse.json({
      invite,
      joinUrl: `/signup?invite=${invite.token}`,
      workspaceCode: company
        ? { slug: company.slug, accessCode: company.password_code }
        : null,
    });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
