
import { Users } from 'lucide-react';

export default function ChatHeader({ chat, currentUser, onlineUsers, typingUser }) {
  const other = chat?.participants?.find(p => !(p.userId === currentUser?.id && p.role === currentUser?.role));
  const isGroup = chat?.type === 'group';
  const name = isGroup ? chat.groupName : other?.name || 'User';
  const online = other && onlineUsers.some(u => u.userId === other.userId && u.role === other.role);
  return (
    <header className="chat-header">
      <div className="chat-header-profile">
        {isGroup ? <div className="chat-header-avatar"><Users size={21} /></div> : other?.avatar ? <img className="chat-header-avatar" src={other.avatar} alt="" /> : <div className="chat-header-avatar">{name?.charAt(0)?.toUpperCase()}</div>}
        <div><h3>{name}</h3><p>{typingUser ? `${typingUser.name} is typing...` : isGroup ? `${chat.participants?.length || 0} members` : online ? 'Online' : 'Offline'}</p></div>
      </div>
      <span className="chat-header-role">{isGroup ? 'GROUP' : String(other?.role || '').replaceAll('_', ' ').toUpperCase()}</span>
    </header>
  );
}