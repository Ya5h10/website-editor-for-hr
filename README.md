# Orbit Careers Page Builder

Orbit is a mini‑SaaS for building branded careers pages with **multi-user auth**, **workspace membership**, and **realtime collaborative editing** (live cursors + presence).

Built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **PostgreSQL** (`pg`), **Socket.IO** (self-hosted collab service), **react-hook-form**, and **zod**. The full stack runs with Docker Compose — no paid realtime SaaS.

---

## Quick start (Docker)

```bash
docker compose up --build
```

Then open [http://localhost:3000](http://localhost:3000).

Compose services:

| Service | Role |
| --- | --- |
| `db` | Postgres 16 (+ published ports `5432`, `3000`, `3001`) |
| `migrate` | Applies `db/migrations/*.sql` then exits |
| `app` | Next.js standalone on `:3000` |
| `collab` | Socket.IO collaboration server on `:3001` |

App + collab use `network_mode: service:db` so they reach Postgres on `127.0.0.1` inside the shared network namespace.

### Demo accounts (seeded)

| Email | Password | Role on `orbit` |
| --- | --- | --- |
| `alice@orbit.demo` | `demo123` | owner |
| `bob@orbit.demo` | `demo123` | editor |

Invite token: `orbit-invite-demo` · workspace join code still `orbit` / `demo123`.

### Two-browser collab demo

1. `docker compose up --build`
2. Browser A: sign in as Alice → opens `/orbit/edit`
3. Browser B (incognito): sign in as Bob → `/orbit/edit`
4. Move the pointer — the other browser shows a named/colored cursor
5. Edit canvas elements — changes broadcast live; **Save** uses optimistic `version` locking

---

## Environment variables

Copy `.env.example` for local (non-Docker) runs:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres URL |
| `DATABASE_POOL_MAX` | no | `pg` pool size (default 10) |
| `UPLOAD_DIR` | no | Image upload directory |
| `DATABASE_SSL` | no | Set `true` if SSL required |
| `NEXT_PUBLIC_COLLAB_URL` | yes (for collab) | Browser URL for Socket.IO (`http://localhost:3001`) |

---

## Auth & ACL

- **Signup** `/signup` — creates a user (+ optional company, or accept invite token)
- **Login** `/login` — email/password; sets httpOnly `orbit_session` cookie
- **Sessions** stored hashed in `sessions`; server validates on every write API
- **Membership** `company_members` roles: `owner` / `editor` / `viewer`
- **Join** via invite token (`POST /api/companies/join`) or slug + workspace access code
- **Invites** `POST /api/invites` (owners) returns token + join URL

Write APIs (`page-configs`, `jobs`, `uploads`, publish) require an authenticated session **and** membership.

---

## Realtime collaboration

Self-hosted service: `services/collab` (Socket.IO).

- Auth: session token via `/api/auth/session-token` → Socket.IO `auth.token`
- Room: `company:{id}`
- Events: `presence:sync`, `cursor:move`, `doc:update` (revision / conflict-aware)
- Soft presence also written to `collaboration_presence` in Postgres

Concurrent edits:

1. Live: in-memory revision on the collab server; clients broadcast canvas JSON
2. Persist: `page_configs.version` optimistic lock (`expectedVersion` on PUT → `409` on conflict)

---

## Migrations

```bash
# Against a running Postgres
DATABASE_URL=postgresql://orbit:orbit@localhost:5432/orbit npm run db:migrate
```

Files live in `db/migrations/` and are recorded in `schema_migrations`. Docker runs migrate automatically before `app` / `collab` start. `db/init.sql` only bootstraps the migrations table on empty volumes.

---

## Local development (without full Docker app)

```bash
docker compose up -d db
DATABASE_URL=postgresql://orbit:orbit@localhost:5432/orbit npm run db:migrate
cp .env.example .env.local
npm install
npm run collab:dev   # terminal 1 — :3001
npm run dev          # terminal 2 — :3000
```

Production-style Node build (what Docker uses):

```bash
npm run build:app
npm start
```

> `npm run build` / `pages:build` still invoke the Cloudflare Pages adapter. Docker uses `build:app`.

---

## Core flows

- `/` landing → editor / login / signup
- `/companies` public directory
- `/[slug]/careers` published page (`?preview=true` for draft)
- `/[slug]/edit` authenticated Framer-style editor with live cursors

---

## Project structure

- `app/` – App Router pages + `app/api/*`
- `lib/db.ts` – pooled `pg` client
- `lib/auth/` – passwords, sessions, ACL, companies/invites
- `lib/data.ts` – page configs / jobs / presence helpers
- `db/migrations/` – versioned SQL
- `services/collab/` – Socket.IO realtime service
- `components/collab/` – presence bar, remote cursors, `useCollab`
- `components/framer-editor/` – editor shell
- `Dockerfile` / `docker-compose.yml`

---

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server |
| `npm run build:app` | `next build` (standalone, Docker) |
| `npm start` | Run production Next server |
| `npm run db:migrate` | Apply SQL migrations |
| `npm run collab:dev` | Run collab Socket.IO server |
| `npm run lint` | ESLint |

---

## Production-ready vs gaps

**Ready for a self-hosted demo / small team**

- Real Postgres schema + migrations + pooling
- User signup/login with httpOnly sessions
- Workspace membership + invites + join codes
- Server-gated write APIs
- Self-hosted realtime cursors / presence / live doc broadcast
- Optimistic save versioning

**Known gaps (not blockers for the multi-user demo)**

- Doc sync is JSON LWW + revision, not a full CRDT/OT text model
- Collab room state is in-memory (multi-replica collab needs sticky sessions or Redis adapter)
- No email delivery for invites (token/URL only)
- Cloudflare Pages CI remains incompatible with Node `pg` / WebSocket collab (use Docker)
