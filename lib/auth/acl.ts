import { query } from '@/lib/db';
import type { AuthUser } from './session';

export type MemberRole = 'owner' | 'editor' | 'viewer';

const ROLE_RANK: Record<MemberRole, number> = {
  viewer: 1,
  editor: 2,
  owner: 3,
};

export async function getMembership(
  companyId: string,
  userId: string
): Promise<{ role: MemberRole } | null> {
  const result = await query<{ role: MemberRole }>(
    `SELECT role FROM company_members
     WHERE company_id = $1 AND user_id = $2
     LIMIT 1`,
    [companyId, userId]
  );
  return result.rows[0] ?? null;
}

export async function requireCompanyAccess(
  user: AuthUser,
  companyId: string,
  minRole: MemberRole = 'viewer'
): Promise<MemberRole> {
  const membership = await getMembership(companyId, user.id);
  if (!membership || ROLE_RANK[membership.role] < ROLE_RANK[minRole]) {
    const err = new Error('Forbidden');
    (err as Error & { status: number }).status = 403;
    throw err;
  }
  return membership.role;
}

export async function listUserCompanies(userId: string) {
  const result = await query<{
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    role: MemberRole;
  }>(
    `SELECT c.id, c.name, c.slug, c.logo_url, m.role
     FROM company_members m
     JOIN companies c ON c.id = m.company_id
     WHERE m.user_id = $1
     ORDER BY c.name ASC`,
    [userId]
  );
  return result.rows;
}

export function httpErrorResponse(error: unknown) {
  const status =
    typeof error === 'object' && error && 'status' in error
      ? Number((error as { status: number }).status)
      : 500;
  if (status === 401) {
    return { status, body: { error: 'Unauthorized' } };
  }
  if (status === 403) {
    return { status, body: { error: 'Forbidden' } };
  }
  if (status === 409) {
    return {
      status,
      body: {
        error: (error as Error).message || 'Conflict',
        ...(typeof error === 'object' && error && 'payload' in error
          ? ((error as { payload: Record<string, unknown> }).payload as object)
          : {}),
      },
    };
  }
  console.error(error);
  return { status: 500, body: { error: 'Internal server error' } };
}
