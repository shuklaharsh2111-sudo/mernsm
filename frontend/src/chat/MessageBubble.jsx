
import { Check, CheckCheck } from 'lucide-react';

export default function MessageBubble({ message, mine }) {
  const read = (message.readBy || []).some(r => r.userId !== message.senderId || r.role !== message.senderRole);
  return (
    <div className={`chat-message-row ${mine ? 'mine' : 'theirs'}`}>
      {!mine && <div className="chat-message-sender">{message.senderName}</div>}
      <div className="chat-bubble">
        <p>{message.text}</p>
        <div className="chat-message-meta">
          <time>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          {mine && (read ? <CheckCheck size={14} /> : <Check size={14} />)}
        </div>
      </div>
    </div>
  );
}