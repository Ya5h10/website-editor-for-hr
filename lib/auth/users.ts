import { query } from '@/lib/db';
import { hashPassword, pickAvatarColor, verifyPassword } from './password';
import type { AuthUser } from './session';

export async function findUserByEmail(email: string): Promise<(AuthUser & { password_hash: string }) | null> {
  const result = await query<AuthUser & { password_hash: string }>(
    `SELECT id, email, display_name, avatar_color, password_hash
     FROM users WHERE lower(email) = lower($1) LIMIT 1`,
    [email.trim()]
  );
  return result.rows[0] ?? null;
}

export async function createUser(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthUser> {
  const passwordHash = await hashPassword(input.password);
  const color = pickAvatarColor(input.email);
  const result = await query<AuthUser>(
    `INSERT INTO users (email, password_hash, display_name, avatar_color)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, display_name, avatar_color`,
    [input.email.trim().toLowerCase(), passwordHash, input.displayName.trim(), color]
  );
  return result.rows[0];
}

export async function authenticateUser(
  email: string,
  password: string
): Promise<AuthUser | null> {
  const user = await findUserByEmail(email);
  if (!user) return null;
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) return null;
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    avatar_color: user.avatar_color,
  };
}
