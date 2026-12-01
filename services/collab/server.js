/**
 * Self-hosted Socket.IO collaboration service.
 * - Presence + live cursors per company room
 * - Conflict-aware document broadcast (revision / last-writer-wins in memory)
 * Auth: session token (SHA-256 hashed against sessions table) + company membership.
 */
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');
const { Pool } = require('pg');

const PORT = Number(process.env.COLLAB_PORT || 3001);
const DATABASE_URL = process.env.DATABASE_URL;
const CORS_ORIGIN = process.env.COLLAB_CORS_ORIGIN || '*';

if (!DATABASE_URL) {
  console.error('collab: Missing DATABASE_URL');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: Number(process.env.DATABASE_POOL_MAX || 5),
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function authenticateToken(token) {
  if (!token) return null;
  const result = await pool.query(
    `SELECT u.id, u.email, u.display_name, u.avatar_color, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
     LIMIT 1`,
    [hashToken(token)]
  );
  const row = result.rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    avatar_color: row.avatar_color,
  };
}

async function assertMembership(userId, companyId) {
  const result = await pool.query(
    `SELECT role FROM company_members WHERE user_id = $1 AND company_id = $2 LIMIT 1`,
    [userId, companyId]
  );
  return result.rows[0] || null;
}

async function touchPresence(companyId, user, cursor) {
  await pool.query(
    `INSERT INTO collaboration_presence
       (company_id, user_id, display_name, avatar_color, last_seen_at, cursor_x, cursor_y)
     VALUES ($1, $2, $3, $4, NOW(), $5, $6)
     ON CONFLICT (company_id, user_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       avatar_color = EXCLUDED.avatar_color,
       last_seen_at = NOW(),
       cursor_x = EXCLUDED.cursor_x,
       cursor_y = EXCLUDED.cursor_y`,
    [
      companyId,
      user.id,
      user.display_name,
      user.avatar_color,
      cursor?.x ?? null,
      cursor?.y ?? null,
    ]
  );
}

/** In-memory room state for live edits (persisted via Next.js save API). */
const rooms = new Map();

function getRoom(companyId) {
  if (!rooms.has(companyId)) {
    rooms.set(companyId, {
      peers: new Map(),
      doc: null,
      revision: 0,
    });
  }
  return rooms.get(companyId);
}

function roomPresence(room) {
  return Array.from(room.peers.values()).map((p) => ({
    userId: p.userId,
    displayName: p.displayName,
    color: p.color,
    cursor: p.cursor,
    socketId: p.socketId,
  }));
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'collab' }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(server, {
  cors: {
    origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(','),
    credentials: true,
  },
  path: '/socket.io',
});

io.use(async (socket, next) => {
  try {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token ||
      (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const user = await authenticateToken(token);
    if (!user) {
      return next(new Error('Unauthorized'));
    }
    socket.data.user = user;
    socket.data.token = token;
    next();
  } catch (err) {
    next(err);
  }
});

io.on('connection', (socket) => {
  const user = socket.data.user;
  let joinedCompanyId = null;

  socket.on('room:join', async (payload, ack) => {
    try {
      const companyId = payload?.companyId;
      if (!companyId) {
        ack?.({ ok: false, error: 'companyId required' });
        return;
      }
      const membership = await assertMembership(user.id, companyId);
      if (!membership) {
        ack?.({ ok: false, error: 'Forbidden' });
        return;
      }

      if (joinedCompanyId) {
        socket.leave(`company:${joinedCompanyId}`);
        const prev = getRoom(joinedCompanyId);
        prev.peers.delete(socket.id);
        socket.to(`company:${joinedCompanyId}`).emit('presence:sync', roomPresence(prev));
      }

      joinedCompanyId = companyId;
      socket.join(`company:${companyId}`);
      const room = getRoom(companyId);
      room.peers.set(socket.id, {
        socketId: socket.id,
        userId: user.id,
        displayName: user.display_name,
        color: user.avatar_color,
        cursor: null,
      });

      await touchPresence(companyId, user, null);

      const presence = roomPresence(room);
      socket.to(`company:${companyId}`).emit('presence:sync', presence);
      ack?.({
        ok: true,
        presence,
        doc: room.doc,
        revision: room.revision,
        self: {
          userId: user.id,
          displayName: user.display_name,
          color: user.avatar_color,
        },
      });
    } catch (err) {
      console.error('room:join', err);
      ack?.({ ok: false, error: 'join failed' });
    }
  });

  socket.on('cursor:move', async (payload) => {
    if (!joinedCompanyId) return;
    const room = getRoom(joinedCompanyId);
    const peer = room.peers.get(socket.id);
    if (!peer) return;
    const cursor = {
      x: Number(payload?.x) || 0,
      y: Number(payload?.y) || 0,
    };
    peer.cursor = cursor;
    socket.to(`company:${joinedCompanyId}`).emit('cursor:move', {
      userId: user.id,
      displayName: user.display_name,
      color: user.avatar_color,
      cursor,
      socketId: socket.id,
    });

    // Throttled DB touch is fine occasionally; skip every move for load.
    if (Math.random() < 0.02) {
      touchPresence(joinedCompanyId, user, cursor).catch(() => {});
    }
  });

  socket.on('doc:update', (payload, ack) => {
    if (!joinedCompanyId) {
      ack?.({ ok: false, error: 'not in room' });
      return;
    }
    const room = getRoom(joinedCompanyId);
    const clientBase = Number(payload?.baseRevision ?? -1);
    const elements = payload?.elements;
    if (!Array.isArray(elements)) {
      ack?.({ ok: false, error: 'elements required' });
      return;
    }

    // Accept if client is caught up or room empty; otherwise return conflict snapshot.
    if (room.revision > 0 && clientBase >= 0 && clientBase < room.revision) {
      ack?.({
        ok: false,
        conflict: true,
        revision: room.revision,
        doc: room.doc,
      });
      return;
    }

    room.revision += 1;
    room.doc = {
      elements,
      brandColor: payload?.brandColor || null,
      updatedBy: user.id,
      updatedAt: Date.now(),
    };

    socket.to(`company:${joinedCompanyId}`).emit('doc:update', {
      revision: room.revision,
      doc: room.doc,
      from: {
        userId: user.id,
        displayName: user.display_name,
        color: user.avatar_color,
      },
    });

    ack?.({ ok: true, revision: room.revision });
  });

  socket.on('disconnect', () => {
    if (!joinedCompanyId) return;
    const room = getRoom(joinedCompanyId);
    room.peers.delete(socket.id);
    socket.to(`company:${joinedCompanyId}`).emit('presence:sync', roomPresence(room));
    if (room.peers.size === 0) {
      // Keep last doc briefly; drop room after idle to free memory.
      setTimeout(() => {
        const current = rooms.get(joinedCompanyId);
        if (current && current.peers.size === 0) {
          rooms.delete(joinedCompanyId);
        }
      }, 5 * 60 * 1000);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`collab: listening on :${PORT}`);
});
