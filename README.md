# Livesync: real-time collaborative task board

A Trello-style board where every change (add, edit, delete, drag) appears instantly in every open browser, with live "who's online" presence and an activity feed.

**Stack:** React (Vite), Node, Express, Socket.io, `@hello-pangea/dnd`. Data is persisted to a JSON file, so there is nothing to set up.

## Run locally (needs Node 18+)

```bash
# terminal 1
cd server && npm install && npm run dev      # http://localhost:4000

# terminal 2
cd client && npm install && npm run dev      # http://localhost:5173
```

Open http://localhost:5173 in two windows, click "Try the demo as a guest" in each, and drag a card.

## Deploy

1. **Backend → Render** (Web Service): root directory `server`, build `npm install`, start `npm start`. Optional env var: `CLIENT_ORIGIN=https://your-app.vercel.app`.
2. **Frontend → Vercel**: root directory `client`, framework Vite. Env var: `VITE_SERVER_URL=https://your-render-url.onrender.com`.

Render's free tier sleeps when idle; open the backend URL once before showing the demo. Its disk is also ephemeral, so data resets on redeploy.

## How it works

- Clients send events (`card:create`, `card:update`, `card:delete`, `card:move`). The server validates them, updates state, and broadcasts the full board with `state` to everyone.
- Dragging updates the UI optimistically, then the server’s state confirms it. Concurrent edits are last-write-wins, which keeps all clients consistent.
- Presence is tracked per socket connection and broadcast on connect and disconnect.
- Cards changed by someone else flash briefly, so remote updates are visible.

## Future improvements

Workspaces and roles, comments, a real database (PostgreSQL or MongoDB), Redis adapter for multiple server instances, and tests with CI.
