import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import CardModal from './CardModal.jsx';
import { Logo } from './App.jsx';
import { SERVER, COLUMNS, timeAgo } from './constants.js';

const initials = (n) => n.trim().slice(0, 2).toUpperCase();

export default function Board({ name, onLeave }) {
  const [board, setBoard] = useState(null);
  const [activity, setActivity] = useState([]);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState('connecting');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [flash, setFlash] = useState({});
  const [toast, setToast] = useState('');
  const [, setTick] = useState(0);

  const socketRef = useRef(null);
  const seenRef = useRef(null); // card id -> updatedAt from the previous state

  useEffect(() => {
    const socket = io(SERVER, { auth: { name } });
    socketRef.current = socket;

    socket.on('connect', () => setStatus('online'));
    socket.on('disconnect', () => setStatus('offline'));
    socket.on('connect_error', () => setStatus('offline'));
    socket.on('presence', setUsers);
    socket.on('state', (s) => {
      // Briefly highlight cards that someone else just changed.
      const next = {};
      const changed = {};
      for (const col of COLUMNS) {
        for (const c of s.board[col.id]) {
          next[c.id] = c.updatedAt;
          if (seenRef.current && seenRef.current[c.id] !== c.updatedAt && c.updatedById && c.updatedById !== socket.id) {
            changed[c.id] = true;
          }
        }
      }
      seenRef.current = next;
      setBoard(s.board);
      setActivity(s.activity);
      if (Object.keys(changed).length) {
        setFlash((f) => ({ ...f, ...changed }));
        setTimeout(() => setFlash((f) => {
          const copy = { ...f };
          Object.keys(changed).forEach((id) => delete copy[id]);
          return copy;
        }), 1600);
      }
    });

    const tick = setInterval(() => setTick((t) => t + 1), 30000);
    return () => { clearInterval(tick); socket.disconnect(); };
  }, [name]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const send = useCallback((event, payload) => {
    const s = socketRef.current;
    if (!s || !s.connected) { setToast('You’re offline. Reconnecting…'); return; }
    s.emit(event, payload, (res) => { if (res && !res.ok) setToast(res.error || 'Something went wrong.'); });
  }, []);

  const onDragEnd = ({ source, destination, draggableId }) => {
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;
    // Optimistic update so the card doesn’t snap back; the server then confirms to everyone.
    setBoard((b) => {
      const next = { ...b };
      const from = [...next[source.droppableId]];
      const [moved] = from.splice(source.index, 1);
      if (source.droppableId === destination.droppableId) {
        from.splice(destination.index, 0, moved);
        next[source.droppableId] = from;
      } else {
        const to = [...next[destination.droppableId]];
        to.splice(destination.index, 0, moved);
        next[source.droppableId] = from;
        next[destination.droppableId] = to;
      }
      return next;
    });
    send('card:move', { id: draggableId, to: destination.droppableId, index: destination.index });
  };

  const save = ({ id, column, title, description, tag }) => {
    send(id ? 'card:update' : 'card:create', { id, column, title, description, tag });
    setModal(null);
  };
  const remove = (id) => { send('card:delete', { id }); setModal(null); };

  const q = query.trim().toLowerCase();
  const visible = (col) => (q ? board[col].filter((c) => (c.title + ' ' + c.description).toLowerCase().includes(q)) : board[col]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Logo /> Livesync</div>
        <input className="search" type="search" placeholder="Search cards" value={query}
               aria-label="Search cards" onChange={(e) => setQuery(e.target.value)} />
        <span className="spacer" />
        <div className="presence" aria-label={`${users.length} online`}>
          {users.slice(0, 5).map((u) => (
            <span key={u.id} className="avatar" style={{ background: u.color }} title={u.name}>{initials(u.name)}</span>
          ))}
          {users.length > 5 && <span className="avatar more">+{users.length - 5}</span>}
        </div>
        <span className={`status ${status}`}><i /> {status === 'online' ? `${users.length} online` : status === 'offline' ? 'Offline' : 'Connecting'}</span>
        <button className="btn ghost small" onClick={onLeave}>Leave</button>
      </header>

      {!board ? (
        <div className="loading">{status === 'offline' ? 'Can’t reach the server. Check that it’s running, then reload.' : 'Loading board…'}</div>
      ) : (
        <div className="main">
          <DragDropContext onDragEnd={onDragEnd}>
            <section className="columns">
              {COLUMNS.map((col) => {
                const cards = visible(col.id);
                return (
                  <div className={`col ${col.id}`} key={col.id}>
                    <div className="col-head">
                      <h2><i className="dot" /> {col.title}</h2>
                      <span className="count">{board[col.id].length}</span>
                      <button className="icon-btn" aria-label={`Add card to ${col.title}`}
                              onClick={() => setModal({ mode: 'create', column: col.id })}>+</button>
                    </div>
                    <Droppable droppableId={col.id}>
                      {(p, snap) => (
                        <div ref={p.innerRef} {...p.droppableProps} className={`col-list ${snap.isDraggingOver ? 'over' : ''}`}>
                          {cards.map((c, i) => (
                            <Draggable key={c.id} draggableId={c.id} index={i} isDragDisabled={!!q}>
                              {(dp, ds) => (
                                <article ref={dp.innerRef} {...dp.draggableProps} {...dp.dragHandleProps}
                                         className={`card ${ds.isDragging ? 'dragging' : ''} ${flash[c.id] ? 'flash' : ''}`}
                                         onClick={() => setModal({ mode: 'edit', card: c })}>
                                  <span className={`tag ${c.tag}`}>{c.tag}</span>
                                  <h3>{c.title}</h3>
                                  {c.description && <p>{c.description}</p>}
                                  <footer>{c.updatedBy} · {timeAgo(c.updatedAt)}</footer>
                                </article>
                              )}
                            </Draggable>
                          ))}
                          {p.placeholder}
                          {cards.length === 0 && !snap.isDraggingOver && (
                            <div className="empty">{q ? 'No cards match your search.' : 'Nothing here yet. Add a card or drag one in.'}</div>
                          )}
                        </div>
                      )}
                    </Droppable>
                  </div>
                );
              })}
            </section>
          </DragDropContext>

          <aside className="side">
            <h2>Activity</h2>
            {activity.length === 0 && <p className="muted">Changes will show up here as they happen.</p>}
            <ul>
              {activity.map((a) => (
                <li key={a.id}><span>{a.text}</span><time>{timeAgo(a.at)}</time></li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      {modal && <CardModal modal={modal} onClose={() => setModal(null)} onSave={save} onDelete={remove} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
