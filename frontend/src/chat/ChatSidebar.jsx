
import { MessageCircle, Plus, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';

const titleCase = value => String(value || '').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());

export default function ChatSidebar({ conversations, selected, currentUser, onlineUsers, onSelect, onNewChat }) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => conversations.filter(chat => {
    const other = chat.participants?.find(p => !(p.userId === currentUser?.id && p.role === currentUser?.role));
    const name = chat.type === 'group' ? chat.groupName : other?.name;
    return String(name || '').toLowerCase().includes(search.toLowerCase());
  }), [conversations, search, currentUser]);

  return (
    <aside className="chat-sidebar">
      <div className="chat-sidebar-top">
        <div><span className="chat-eyebrow">NEURO WORKSPACE</span><h2>Messages</h2></div>
        <button className="chat-icon-button" onClick={onNewChat} title="New chat"><Plus size={20} /></button>
      </div>
      <div className="chat-search"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search conversations..." /></div>
      <div className="chat-list-heading"><span>RECENT CHATS</span><span>{filtered.length}</span></div>
      <div className="chat-conversation-list">
        {filtered.map(chat => {
          const other = chat.participants?.find(p => !(p.userId === currentUser?.id && p.role === currentUser?.role));
          const name = chat.type === 'group' ? chat.groupName : other?.name || 'User';
          const avatar = chat.type === 'group' ? chat.groupAvatar : other?.avatar;
          const online = other && onlineUsers.some(u => u.userId === other.userId && u.role === other.role);
          return (
            <button key={chat._id} className={`chat-conversation ${selected?._id === chat._id ? 'active' : ''}`} onClick={() => onSelect(chat)}>
              <div className="chat-avatar-wrap">
                {avatar ? <img src={avatar} alt="" className="chat-avatar" /> : <div className="chat-avatar chat-avatar-fallback">{chat.type === 'group' ? <Users size={19} /> : name?.charAt(0)?.toUpperCase()}</div>}
                {chat.type === 'personal' && <span className={`chat-online-dot ${online ? 'online' : ''}`} />}
              </div>
              <div className="chat-conversation-info">
                <div className="chat-conversation-title"><strong>{name}</strong><time>{chat.lastMessage?.createdAt ? new Date(chat.lastMessage.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</time></div>
                <div className="chat-conversation-preview"><span>{chat.lastMessage?.text || 'Start a conversation'}</span>{chat.unreadCount > 0 && <b>{chat.unreadCount}</b>}</div>
                <small>{chat.type === 'group' ? 'Group chat' : titleCase(other?.role)}</small>
              </div>
            </button>
          );
        })}
        {!filtered.length && <div className="chat-list-empty"><MessageCircle size={22} /><p>No conversations yet</p><button onClick={onNewChat}>Start a chat</button></div>}
      </div>
    </aside>
  );
}