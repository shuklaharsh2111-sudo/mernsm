
import { useState } from 'react';
import { Send } from 'lucide-react';

export default function MessageInput({ onSend, onTyping }) {
  const [text, setText] = useState('');
  const submit = e => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
    onTyping(false);
  };
  return (
    <form className="chat-input-area" onSubmit={submit}>
      <input value={text} onChange={e => { setText(e.target.value); onTyping(!!e.target.value.trim()); }} onBlur={() => onTyping(false)} placeholder="Write a message..." maxLength={10000} />
      <button type="submit" disabled={!text.trim()} aria-label="Send message"><Send size={19} /></button>
    </form>
  );
}