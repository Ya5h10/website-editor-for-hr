import { randomBytes } from 'crypto';
import { query } from '@/lib/db';
import type { MemberRole } from './acl';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export async function createCompanyForUser(input: {
  userId: string;
  name: string;
  slug?: string;
}): Promise<{ id: string; slug: string; name: string }> {
  const base = slugify(input.slug || input.name) || 'company';
  let slug = base;
  for (let i = 0; i < 8; i++) {
    const exists = await query(`SELECT 1 FROM companies WHERE slug = $1`, [slug]);
    if (exists.rowCount === 0) break;
    slug = `${base}-${Math.floor(Math.random() * 9000 + 1000)}`;
  }

  const joinCode = randomBytes(4).toString('hex');
  const company = await query<{ id: string; slug: string; name: string }>(
    `INSERT INTO companies (name, slug, password_code, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id, slug, name`,
    [input.name.trim(), slug, joinCode, input.userId]
  );

  const row = company.rows[0];
  await query(
    `INSERT INTO company_members (company_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [row.id, input.userId]
  );
  await query(
    `INSERT INTO page_configs (company_id, brand_color, config, published_config, version)
     VALUES ($1, '#3b82f6', '[]'::jsonb, '[]'::jsonb, 1)`,
    [row.id]
  );

  return row;
}

export async function joinCompanyByCode(
  userId: string,
  slug: string,
  accessCode: string
): Promise<{ id: string; slug: string; name: string; role: MemberRole } | null> {
  const company = await query<{ id: string; slug: string; name: string }>(
    `SELECT id, slug, name FROM companies
     WHERE slug = $1 AND password_code = $2
     LIMIT 1`,
    [slug.trim().toLowerCase(), accessCode]
  );
  const row = company.rows[0];
  if (!row) return null;

  await query(
    `INSERT INTO company_members (company_id, user_id, role)
     VALUES ($1, $2, 'editor')
     ON CONFLICT (company_id, user_id) DO NOTHING`,
    [row.id, userId]
  );

  return { ...row, role: 'editor' };
}

export async function acceptInvite(
  userId: string,
  token: string,
  email?: string
): Promise<{ id: string; slug: string; name: string; role: MemberRole } | null> {
  const invite = await query<{
    id: string;
    company_id: string;
    role: MemberRole;
    email: string | null;
    expires_at: Date;
    accepted_at: Date | null;
  }>(
    `SELECT id, company_id, role, email, expires_at, accepted_at
     FROM invites WHERE token = $1 LIMIT 1`,
    [token.trim()]
  );
  const row = invite.rows[0];
  if (!row || row.accepted_at) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  if (row.email && email && row.email.toLowerCase() !== email.toLowerCase()) {
    return null;
  }

  await query(
    `INSERT INTO company_members (company_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (company_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
    [row.company_id, userId, row.role]
  );
  await query(`UPDATE invites SET accepted_at = NOW() WHERE id = $1`, [row.id]);

  const company = await query<{ id: string; slug: string; name: string }>(
    `SELECT id, slug, name FROM companies WHERE id = $1`,
    [row.company_id]
  );
  const c = company.rows[0];
  if (!c) return null;
  return { ...c, role: row.role };
}

export async function createInvite(input: {
  companyId: string;
  createdBy: string;
  email?: string;
  role?: MemberRole;
  daysValid?: number;
}) {
  const token = randomBytes(16).toString('base64url');
  const days = input.daysValid ?? 14;
  const result = await query<{
    id: string;
    token: string;
    role: MemberRole;
    expires_at: string;
  }>(
    `INSERT INTO invites (company_id, email, token, role, created_by, expires_at)
     VALUES ($1, $2, $3, $4, $5, NOW() + ($6 || ' days')::interval)
     RETURNING id, token, role, expires_at::text`,
    [
      input.companyId,
      input.email?.trim().toLowerCase() || null,
      token,
      input.role || 'editor',
      input.createdBy,
      String(days),
    ]
  );
  return result.rows[0];
}

export async function getCompanyJoinInfo(companyId: string) {
  const result = await query<{
    id: string;
    slug: string;
    name: string;
    password_code: string;
  }>(
    `SELECT id, slug, name, password_code FROM companies WHERE id = $1`,
    [companyId]
  );
  return result.rows[0] ?? null;
}
