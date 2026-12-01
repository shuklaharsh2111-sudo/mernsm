
import { useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble';

export default function Chatwindow({ messages = [], currentUser }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);
console.log('CHAT WINDOW MESSAGES:', messages);
  return (
    <section className="chat-window">
      {messages.length === 0 ? (
        <div className="chat-no-messages">
          <span>✦</span>
          <h3>Start the conversation</h3>
          <p>Send a message to get things going.</p>
        </div>
      ) : (
        messages.map(message => (
          <MessageBubble
            key={message._id}
            message={message}
            mine={
              String(message.senderId) === String(currentUser?.id) &&
              message.senderRole === currentUser?.role
            }
          />
        ))
      )}
      <div ref={bottomRef} />
    </section>
  );
}
