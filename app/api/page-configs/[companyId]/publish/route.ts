import { NextResponse } from 'next/server';
import { httpErrorResponse, requireCompanyAccess } from '@/lib/auth/acl';
import { requireUser } from '@/lib/auth/session';
import { publishPageConfig } from '@/lib/data';

export const runtime = 'nodejs';

interface RouteParams {
  params: Promise<{ companyId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const user = await requireUser(request);
    const { companyId } = await params;
    await requireCompanyAccess(user, companyId, 'editor');
    await publishPageConfig(companyId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    if (status >= 500) {
      console.error('Publish error:', error);
    }
    return NextResponse.json(status >= 500 ? { error: 'Failed to publish' } : body, {
      status,
    });
  }
}
