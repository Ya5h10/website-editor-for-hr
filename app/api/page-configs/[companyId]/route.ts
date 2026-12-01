import { NextResponse } from 'next/server';
import { httpErrorResponse, requireCompanyAccess } from '@/lib/auth/acl';
import { requireUser } from '@/lib/auth/session';
import { getPageConfig, parseBlocks, updatePageConfigDraft } from '@/lib/data';
import type { Block } from '@/types/schema';

export const runtime = 'nodejs';

interface RouteParams {
  params: Promise<{ companyId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireUser(request);
    const { companyId } = await params;
    await requireCompanyAccess(user, companyId, 'viewer');

    const pageConfig = await getPageConfig(companyId);

    if (!pageConfig) {
      return NextResponse.json({
        company_id: companyId,
        brand_color: '#3b82f6',
        logo_url: '',
        hero_background_url: '',
        config: [],
        version: 0,
      });
    }

    return NextResponse.json({
      company_id: pageConfig.company_id,
      brand_color: pageConfig.brand_color || '#3b82f6',
      logo_url: pageConfig.logo_url || '',
      hero_background_url: pageConfig.hero_background_url || '',
      config: parseBlocks(pageConfig.config),
      published_config: parseBlocks(pageConfig.published_config),
      version: pageConfig.version ?? 1,
    });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    if (status >= 500) {
      console.error('GET page-config error:', error);
    }
    return NextResponse.json(
      status >= 500 ? { error: 'Failed to load page config' } : body,
      { status }
    );
  }
}

export async function PUT(request: Request, { params }: RouteParams) {
  try {
    const user = await requireUser(request);
    const { companyId } = await params;
    await requireCompanyAccess(user, companyId, 'editor');

    const body = await request.json();
    const config = Array.isArray(body.config) ? (body.config as Block[]) : [];
    const brand_color = typeof body.brand_color === 'string' ? body.brand_color : '#3b82f6';
    const logo_url = body.logo_url ? String(body.logo_url) : null;
    const hero_background_url = body.hero_background_url
      ? String(body.hero_background_url)
      : null;
    const expectedVersion =
      typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined;

    const { version } = await updatePageConfigDraft(companyId, {
      config,
      brand_color,
      logo_url,
      hero_background_url,
      expectedVersion,
    });

    return NextResponse.json({ ok: true, version });
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    if (status >= 500) {
      console.error('PUT page-config error:', error);
    }
    return NextResponse.json(
      status >= 500 ? { error: 'Failed to save page config' } : body,
      { status }
    );
  }
}
