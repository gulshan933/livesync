import { useEffect, useState } from 'react';
import { COLUMNS, TAGS } from './constants.js';

export default function CardModal({ modal, onClose, onSave, onDelete }) {
  const editing = modal.mode === 'edit';
  const card = modal.card;
  const [title, setTitle] = useState(card?.title || '');
  const [description, setDescription] = useState(card?.description || '');
  const [tag, setTag] = useState(card?.tag || 'feature');
  const [column, setColumn] = useState(modal.column || 'todo');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({ id: card?.id, column, title, description, tag });
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-label={editing ? 'Edit card' : 'New card'}>
        <h2>{editing ? 'Edit card' : 'New card'}</h2>

        <label htmlFor="c-title">Title</label>
        <input id="c-title" value={title} maxLength={120} autoFocus onChange={(e) => setTitle(e.target.value)} />

        <label htmlFor="c-desc">Notes</label>
        <textarea id="c-desc" rows={4} value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />

        <div className="row">
          <div>
            <label htmlFor="c-tag">Tag</label>
            <select id="c-tag" value={tag} onChange={(e) => setTag(e.target.value)}>
              {TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {!editing && (
            <div>
              <label htmlFor="c-col">Column</label>
              <select id="c-col" value={column} onChange={(e) => setColumn(e.target.value)}>
                {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="actions">
          {editing && (
            <button type="button" className={`btn danger ${confirmDelete ? 'armed' : ''}`}
                    onClick={() => (confirmDelete ? onDelete(card.id) : setConfirmDelete(true))}>
              {confirmDelete ? 'Click again to delete' : 'Delete'}
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            {editing ? 'Save changes' : 'Add card'}
          </button>
        </div>
      </form>
    </div>
  );
}
