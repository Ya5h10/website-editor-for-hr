## Assumptions
* **Users:** Recruiters collaborate on hiring pages; jobseekers browse published pages.
* **Database:** PostgreSQL via the Node `pg` client with connection pooling.
* **Realtime:** Self-hosted Socket.IO (`services/collab`), not a paid SaaS.
* **Content:** Image uploads under 5MB to local filesystem.

## Architecture
* **Frontend:** Next.js App Router.
* **Hosting:** Docker Compose (`db`, `migrate`, `app`, `collab`).
* **Auth:** Email/password users, httpOnly session cookies, `company_members` ACL.
* **Storage:** `UPLOAD_DIR` filesystem volume.
* **Collab:** Socket.IO rooms per company — presence, cursors, revisioned doc broadcast.

## Database
Versioned migrations in `db/migrations/`:
* `users`, `sessions`
* `companies`, `company_members`, `invites`
* `page_configs` (+ `version` optimistic lock)
* `jobs`
* `collaboration_presence`

## Test Plan
1. `docker compose up --build` → health on `:3000` and `:3001/health`
2. Sign in as Alice and Bob in two browsers → `/orbit/edit`
3. Confirm live cursors + presence avatars
4. Edit on both sides; Save with version conflict handling
5. Unauthenticated PUT `/api/page-configs/:id` returns 401
