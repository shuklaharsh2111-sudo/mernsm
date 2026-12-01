
import { useMemo, useState } from 'react';
import { Search, Users, X } from 'lucide-react';

export default function NewChatModal({ users, onClose, onPersonal, onGroup }) {
  const [mode, setMode] = useState('personal');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [groupName, setGroupName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const filtered = useMemo(() => users.filter(u => `${u.name} ${u.role} ${u.email}`.toLowerCase().includes(search.toLowerCase())), [users, search]);

  const toggle = user => setSelected(prev => prev.some(p => p.userId === user.userId && p.role === user.role)
    ? prev.filter(p => !(p.userId === user.userId && p.role === user.role))
    : [...prev, { userId: user.userId, role: user.role }]);

  const submit = async user => {
    try {
      setBusy(true);
      setError('');
      if (mode === 'personal') await onPersonal(user);
      else {
        if (!groupName.trim()) throw new Error('Enter a group name');
        if (!selected.length) throw new Error('Select group members');
        await onGroup(groupName.trim(), selected);
      }
    } catch (e) {
      setError(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="chat-modal">
        <div className="chat-modal-head"><div><span className="chat-eyebrow">NEW CONVERSATION</span><h2>Start chatting</h2></div><button className="chat-icon-button" onClick={onClose}><X size={20} /></button></div>
        <div className="chat-modal-tabs"><button className={mode === 'personal' ? 'active' : ''} onClick={() => setMode('personal')}>Personal chat</button><button className={mode === 'group' ? 'active' : ''} onClick={() => setMode('group')}> <Users size={15} /> Group chat</button></div>
        {mode === 'group' && <input className="chat-group-name" value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Group name" maxLength={80} />}
        <div className="chat-search chat-modal-search"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find people by name or role..." /></div>
        <div className="chat-user-list">
          {filtered.map(user => {
            const checked = selected.some(p => p.userId === user.userId && p.role === user.role);
            return (
              <button key={`${user.role}:${user.userId}`} className={`chat-user-option ${checked ? 'selected' : ''}`} onClick={() => mode === 'personal' ? submit(user) : toggle(user)} disabled={busy}>
                {user.avatar ? <img src={user.avatar} alt="" /> : <span className="chat-user-fallback">{user.name?.charAt(0)?.toUpperCase()}</span>}
                <span><strong>{user.name}</strong><small>{String(user.role).replaceAll('_', ' ')}</small></span>
                {mode === 'group' && <input type="checkbox" checked={checked} readOnly />}
              </button>
            );
          })}
          {!filtered.length && <p className="chat-modal-empty">No users found.</p>}
        </div>
        {error && <p className="chat-modal-error">{error}</p>}
        {mode === 'group' && <button className="chat-create-group" onClick={() => submit()} disabled={busy}>{busy ? 'Creating...' : `Create group (${selected.length})`}</button>}
      </div>
    </div>
  );
}