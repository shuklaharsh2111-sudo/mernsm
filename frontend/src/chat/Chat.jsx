import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import ChatSidebar from './ChatSidebar';
import ChatHeader from './ChatHeader';
import Chatwindow from './Chatwindow';
import MessageInput from './MessageInput';
import NewChatModal from './NewChatModal';
import '../styles/chat.css';
const API = '/api/chat';
export default function Chat() {
  const [conversations, setConversations] = useState([]);
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [typingUser, setTypingUser] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [showNewChat, setShowNewChat] = useState(false);
  const [loading, setLoading] = useState(true);
  const socketRef = useRef(null);
  const selectedRef = useRef(null);
  const currentUserRef = useRef(null);
  const typingTimer = useRef(null);
  const messageRequestRef = useRef(0);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);
  const loadConversations = useCallback(async () => {
    const response = await fetch(`${API}/conversations`, {
      credentials: 'include'
    });
    if (!response.ok) throw new Error('Unable to load conversations');
    const data = await response.json();
    setConversations(data.conversations || []);
  }, []);
  const loadMessages = useCallback(async chat => {
    if (!chat?._id) return;
    const requestId = ++messageRequestRef.current;
    try {
      const response = await fetch(`${API}/${chat._id}/messages`, {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Unable to load messages');
      const data = await response.json();
      if (
        requestId !== messageRequestRef.current ||
        String(selectedRef.current?._id) !== String(chat._id)
      ) return;
      setMessages(data.messages || []);
      socketRef.current?.emit('chat:join', { chatId: chat._id });
      socketRef.current?.emit('chat:read', { chatId: chat._id });
      fetch(`${API}/${chat._id}/read`, {
        method: 'POST',
        credentials: 'include'
      }).catch(() => {});
    } catch (error) {
      console.error('Load messages:', error);
    }
  }, []);
  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const [meResponse, userResponse, chatResponse] = await Promise.all([
          fetch('/api/auth/me', { credentials: 'include' }),
          fetch(`${API}/users`, { credentials: 'include' }),
          fetch(`${API}/conversations`, { credentials: 'include' })
        ]);
        if (!meResponse.ok || !userResponse.ok || !chatResponse.ok) {
          throw new Error('Unable to initialize chat');
        }
        const [me, userData, chatData] = await Promise.all([
          meResponse.json(),
          userResponse.json(),
          chatResponse.json()
        ]);
        if (!active) return;
        currentUserRef.current = me.user;
        setCurrentUser(me.user);
        setUsers(userData.users || []);
        setConversations(chatData.conversations || []);
      } catch (error) {
        console.error('Chat initialization:', error);
      } finally {
        if (active) setLoading(false);
      }
    }
    initialize();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const socket = io({
      withCredentials: true
    });
    socketRef.current = socket;
    socket.on('connect', () => {
      console.log('Chat socket connected:', socket.id);
      const chatId = selectedRef.current?._id;
      if (chatId) {
        socket.emit('chat:join', { chatId });
      }
    });
    socket.on('connect_error', error => {
      console.error('Chat socket connection:', error.message);
    });
    socket.on('chat:new-message', message => {
      if (String(selectedRef.current?._id) === String(message.chatId)) {
        setMessages(prev =>
          prev.some(m => String(m._id) === String(message._id))
            ? prev
            : [...prev, message]
        );
        socket.emit('chat:read', { chatId: message.chatId });
      }
      loadConversations().catch(error =>
        console.error('Conversation update:', error)
      );
    });
socket.on('chat:conversation-update', data => {
  const message = data?.message;
  const chatId = data?.chatId;

  if (
    message &&
    String(selectedRef.current?._id) === String(chatId)
  ) {
    setMessages(prev =>
      prev.some(item => String(item._id) === String(message._id))
        ? prev
        : [...prev, message]
    );

    socket.emit('chat:read', { chatId });
  }

  loadConversations().catch(error => {
    console.error('Conversation update:', error);
  });
});
    socket.on('chat:presence', ({ user, online }) => {
      setOnlineUsers(prev =>
        online
          ? [
              ...prev.filter(
                x => !(x.userId === user.userId && x.role === user.role)
              ),
              user
            ]
          : prev.filter(
              x => !(x.userId === user.userId && x.role === user.role)
            )
      );
    });
    socket.on('chat:typing', data => {
      if (String(selectedRef.current?._id) === String(data.chatId)) {
        setTypingUser(data.typing ? data.user : null);
      }
    });
    socket.on('chat:read-update', data => {
      if (String(selectedRef.current?._id) !== String(data.chatId)) return;
      const me = currentUserRef.current;
      setMessages(prev =>
        prev.map(message => {
          const isMine =
            String(message.senderId) === String(me?.id) &&
            message.senderRole === me?.role;
          if (!isMine) return message;
          const alreadyRead = (message.readBy || []).some(
            reader =>
              String(reader.userId) === String(data.reader.userId) &&
              reader.role === data.reader.role
          );
          if (alreadyRead) return message;
          return {
            ...message,
            readBy: [
              ...(message.readBy || []),
              {
                ...data.reader,
                readAt: data.readAt
              }
            ]
          };
        })
      );
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
      clearTimeout(typingTimer.current);
    };
  }, [loadConversations]);
  useEffect(() => {
    if (!selected?._id) {
      messageRequestRef.current++;
      setMessages([]);
      return;
    }
    setMessages([]);
    setTypingUser(null);
    loadMessages(selected);
  }, [selected?._id, loadMessages]);
  const createPersonal = async user => {
    const response = await fetch(`${API}/personal`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.userId,
        role: user.role
      })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Unable to start chat');
    }
    setShowNewChat(false);
    await loadConversations();
    setSelected(data.conversation);
  };
  const createGroup = async (groupName, participants) => {
    const response = await fetch(`${API}/group`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupName, participants })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || 'Unable to create group');
    }
    setShowNewChat(false);
    await loadConversations();
    setSelected(data.conversation);
  };
const sendMessage = text => {
  const chat = selectedRef.current;
  const socket = socketRef.current;

  console.log('Selected chat:', chat?._id);
  console.log('Socket connected:', socket?.connected);
  console.log('Sending text:', text);

  if (!chat?._id || !text.trim()) return;

  if (!socket?.connected) {
    console.error('SOCKET NOT CONNECTED');
    return;
  }

  socket.emit(
    'chat:message',
    { chatId: chat._id, text: text.trim() },
    result => {
      console.log('MESSAGE SERVER RESPONSE:', result);

      if (result?.error) {
        console.error('MESSAGE ERROR:', result.error);
        return;
      }

      if (result?.message) {
        console.log('MESSAGE RECEIVED:', result.message);

        setMessages(prev => [
          ...prev.filter(m => String(m._id) !== String(result.message._id)),
          result.message
        ]);

        loadConversations().catch(console.error);
      }
    }
  );
};
  const handleTyping = typing => {
    const chat = selectedRef.current;
    const socket = socketRef.current;
    if (!chat?._id || !socket?.connected) return;
    socket.emit('chat:typing', {
      chatId: chat._id,
      typing
    });
    clearTimeout(typingTimer.current);
    if (typing) {
      typingTimer.current = setTimeout(() => {
        socketRef.current?.emit('chat:typing', {
          chatId: chat._id,
          typing: false
        });
      }, 1500);
    }
  };
  if (loading) {
    return <div className="chat-loading">Loading chats...</div>;
  }
  return (
    <div className="chat-page">
      <ChatSidebar
        conversations={conversations}
        selected={selected}
        currentUser={currentUser}
        onlineUsers={onlineUsers}
        onSelect={setSelected}
        onNewChat={() => setShowNewChat(true)}
      />
      <main className="chat-main">
        {selected ? (
          <>
            <ChatHeader
              chat={selected}
              currentUser={currentUser}
              onlineUsers={onlineUsers}
              typingUser={typingUser}
            />
            <Chatwindow
              messages={messages}
              currentUser={currentUser}
            />
            <MessageInput
              onSend={sendMessage}
              onTyping={handleTyping}
            />
          </>
        ) : (
          <div className="chat-empty">
            <div className="chat-empty-icon">✉</div>
            <h2>Your conversations</h2>
            <p>Select a chat or start a new conversation.</p>
            <button onClick={() => setShowNewChat(true)}>
              Start a conversation
            </button>
          </div>
        )}
      </main>
      {showNewChat && (
        <NewChatModal
          users={users}
          onClose={() => setShowNewChat(false)}
          onPersonal={createPersonal}
          onGroup={createGroup}
        />
      )}
    </div>
  );
}
