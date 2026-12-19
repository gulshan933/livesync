import express from 'express';
import cors from 'cors';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { Server } from 'socket.io';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, 'data.json');
const PORT = process.env.PORT || 4000;

const COLUMNS = ['todo', 'doing', 'done'];
const LABELS = { todo: 'To do', doing: 'In progress', done: 'Done' };
const TAGS = ['feature', 'bug', 'design', 'research'];
const AVATAR_COLORS = ['#3347FF', '#1F9D6B', '#C2410C', '#8A3FC7', '#0F7F8A', '#B4234F'];

// CLIENT_ORIGIN can be a comma-separated list. If unset, any origin is allowed (fine for a demo).
const ORIGINS = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((s) => s.trim())
  : true;

/* ---------- state + persistence ---------- */
const clean = (s, max) => String(s ?? '').trim().slice(0, max);

const makeCard = (title, description, tag) => {
  const now = Date.now();
  return {
    id: randomUUID(), title, description, tag,
    createdAt: now, updatedAt: now, updatedBy: 'Livesync', updatedById: null,
  };
};

function seed() {
  return {
    board: {
      todo: [
        makeCard('Open this board in a second window', 'Drag a card in one window and watch it move in the other.', 'feature'),
        makeCard('Invite a teammate', 'Share the link. Their avatar appears at the top right.', 'research'),
      ],
      doing: [makeCard('Try editing a card', 'Click any card to change its title, notes or tag.', 'design')],
      done: [makeCard('Board is live', 'Changes sync to everyone instantly.', 'feature')],
    },
    activity: [],
  };
}

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (raw && raw.board && COLUMNS.every((c) => Array.isArray(raw.board[c]))) {
      return { board: raw.board, activity: Array.isArray(raw.activity) ? raw.activity : [] };
    }
  } catch { /* first run or unreadable file: start fresh */ }
  return seed();
}

const state = load();

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(DATA_FILE, JSON.stringify(state)); }
    catch (e) { console.warn('Could not save data:', e.message); }
  }, 300);
}

function log(text) {
  state.activity.unshift({ id: randomUUID(), text, at: Date.now() });
  state.activity = state.activity.slice(0, 20);
}

function locate(id) {
  for (const col of COLUMNS) {
    const i = state.board[col].findIndex((c) => c.id === id);
    if (i > -1) return { col, i };
  }
  return null;
}

/* ---------- http + sockets ---------- */
const app = express();
app.use(cors({ origin: ORIGINS }));
app.get('/', (_req, res) => res.json({ ok: true, name: 'livesync-server' }));
app.get('/health', (_req, res) => res.json({ ok: true, online: users.size }));
app.get('/api/board', (_req, res) => res.json(state));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: ORIGINS } });

const users = new Map(); // socket.id -> { id, name, color }
const colorFor = (name) => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

const broadcastState = () => { io.emit('state', state); save(); };
const broadcastPresence = () => io.emit('presence', [...users.values()]);

io.on('connection', (socket) => {
  const name = clean(socket.handshake.auth?.name, 20) || 'Guest';
  users.set(socket.id, { id: socket.id, name, color: colorFor(name) });
  socket.emit('state', state);
  broadcastPresence();

  // Each handler returns an error string, or nothing on success.
  const on = (event, fn) =>
    socket.on(event, (payload, cb) => {
      const reply = typeof cb === 'function' ? cb : () => {};
      try {
        const error = fn(payload && typeof payload === 'object' ? payload : {});
        if (error) return reply({ ok: false, error });
        broadcastState();
        reply({ ok: true });
      } catch (e) {
        console.error(e);
        reply({ ok: false, error: 'Server error. Please try again.' });
      }
    });

  const stamp = (card) => {
    card.updatedAt = Date.now();
    card.updatedBy = name;
    card.updatedById = socket.id;
  };

  on('card:create', ({ column, title, description, tag }) => {
    if (!COLUMNS.includes(column)) return 'Unknown column.';
    const t = clean(title, 120);
    if (!t) return 'Add a title before saving.';
    const card = makeCard(t, clean(description, 500), TAGS.includes(tag) ? tag : 'feature');
    stamp(card);
    card.createdAt = card.updatedAt;
    state.board[column].push(card);
    log(`${name} added “${t}” to ${LABELS[column]}`);
  });

  on('card:update', ({ id, title, description, tag }) => {
    const loc = locate(id);
    if (!loc) return 'That card no longer exists.';
    const t = clean(title, 120);
    if (!t) return 'Add a title before saving.';
    const card = state.board[loc.col][loc.i];
    card.title = t;
    card.description = clean(description, 500);
    if (TAGS.includes(tag)) card.tag = tag;
    stamp(card);
    log(`${name} edited “${t}”`);
  });

  on('card:delete', ({ id }) => {
    const loc = locate(id);
    if (!loc) return 'That card no longer exists.';
    const [card] = state.board[loc.col].splice(loc.i, 1);
    log(`${name} deleted “${card.title}”`);
  });

  on('card:move', ({ id, to, index }) => {
    const loc = locate(id);
    if (!loc) return 'That card no longer exists.';
    if (!COLUMNS.includes(to)) return 'Unknown column.';
    const [card] = state.board[loc.col].splice(loc.i, 1);
    const target = state.board[to];
    const at = Number.isInteger(index) ? Math.max(0, Math.min(index, target.length)) : target.length;
    target.splice(at, 0, card);
    stamp(card);
    if (loc.col !== to) log(`${name} moved “${card.title}” to ${LABELS[to]}`);
  });

  socket.on('disconnect', () => {
    users.delete(socket.id);
    broadcastPresence();
  });
});

server.listen(PORT, () => console.log(`Livesync server running on port ${PORT}`));
