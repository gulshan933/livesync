import { useState } from 'react';
import Board from './Board.jsx';

const read = () => {
  try { return sessionStorage.getItem('livesync-name') || ''; } catch { return ''; }
};
const write = (v) => {
  try { v ? sessionStorage.setItem('livesync-name', v) : sessionStorage.removeItem('livesync-name'); } catch { /* storage unavailable */ }
};

export default function App() {
  const [name, setName] = useState(read);
  const [draft, setDraft] = useState('');

  const join = (value) => {
    const n = value.trim().slice(0, 20);
    if (!n) return;
    write(n);
    setName(n);
  };
  const leave = () => { write(''); setName(''); };

  if (name) return <Board name={name} onLeave={leave} />;

  return (
    <main className="login">
      <div className="login-card">
        <div className="brand"><Logo /> Livesync</div>
        <h1>Plan together and watch the board update live.</h1>
        <p className="muted">Open this page in two windows to see changes sync instantly. No account needed.</p>
        <form onSubmit={(e) => { e.preventDefault(); join(draft); }}>
          <label htmlFor="name">Your name</label>
          <input id="name" value={draft} maxLength={20} autoFocus placeholder="e.g. Aarav"
                 onChange={(e) => setDraft(e.target.value)} />
          <button className="btn primary" type="submit" disabled={!draft.trim()}>Join board</button>
        </form>
        <button className="btn ghost" onClick={() => join(`Guest ${Math.floor(1000 + Math.random() * 9000)}`)}>
          Try the demo as a guest
        </button>
      </div>
    </main>
  );
}

export function Logo() {
  return (
    <span className="logo" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 16 16">
        <rect x="1" y="2" width="3.6" height="12" rx="1.2" fill="#fff" />
        <rect x="6.2" y="2" width="3.6" height="8" rx="1.2" fill="#fff" />
        <rect x="11.4" y="2" width="3.6" height="5" rx="1.2" fill="#fff" />
      </svg>
    </span>
  );
}
