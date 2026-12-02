
import { useState } from 'react';
import { Send } from 'lucide-react';
import { useConfirm } from '../ConfirmContext';

export default function MessageInput({ onSend, onTyping }) {
  const [text, setText] = useState('');
  const confirm = useConfirm();
  const submit = async e => {
    e.preventDefault();
    if (!text.trim()) return;
    if (!(await confirm({ title: 'Send message?', message: 'Are you sure you want to send this message?' }))) return;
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