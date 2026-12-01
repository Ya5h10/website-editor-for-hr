import { NextResponse } from 'next/server';
import { httpErrorResponse, requireCompanyAccess } from '@/lib/auth/acl';
import { requireUser } from '@/lib/auth/session';
import { deleteJob, getJobCompanyId } from '@/lib/data';

export const runtime = 'nodejs';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const user = await requireUser(request);
    const { id } = await params;
    const companyId = await getJobCompanyId(id);
    if (!companyId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    await requireCompanyAccess(user, companyId, 'editor');
    await deleteJob(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    if (status >= 500) console.error('DELETE job error:', error);
    return NextResponse.json(status >= 500 ? { error: 'Failed to delete job' } : body, {
      status,
    });
  }
}
