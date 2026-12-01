import { NextResponse } from 'next/server';
import { listUserCompanies, httpErrorResponse } from '@/lib/auth/acl';
import { createCompanyForUser } from '@/lib/auth/companies';
import { requireUser } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const companies = await listUserCompanies(user.id);
    return NextResponse.json({ companies });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }
    const company = await createCompanyForUser({
      userId: user.id,
      name,
      slug: typeof body.slug === 'string' ? body.slug : undefined,
    });
    return NextResponse.json({ company }, { status: 201 });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    return NextResponse.json(body, { status });
  }
}
