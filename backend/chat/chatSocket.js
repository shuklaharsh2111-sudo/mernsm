
import jwt from 'jsonwebtoken';
import { roleModels } from '../admin/UserModels.js';
import Chat from './Chat.js';
import Message from './Message.js';

const identity = user => ({ userId: String(user.id), role: String(user.role).toLowerCase() });
const sameUser = (a, b) => String(a.userId) === String(b.userId) && String(a.role).toLowerCase() === String(b.role).toLowerCase();

function parseCookies(header = '') {
  return Object.fromEntries(
    header.split(';').map(part => {
      const index = part.indexOf('=');
      if (index === -1) return null;
      const key = part.slice(0, index).trim();
      const value = part.slice(index + 1).trim();
      try {
        return [key, decodeURIComponent(value)];
      } catch {
        return [key, value];
      }
    }).filter(Boolean)
  );
}

async function authenticateSocket(socket, next) {
  try {
    const cookies = parseCookies(socket.handshake.headers.cookie || '');
    if (!cookies.token) return next(new Error('Authentication required'));

    const decoded = jwt.verify(cookies.token, process.env.JWT_SECRET);
    let role = String(decoded.role || '').toLowerCase();
    let id = String(decoded.id || '');
    let Model = roleModels[role];
    if (!Model) return next(new Error('Invalid role'));

    let account = await Model.findById(id).select('name fullname email avatar profileImage isBanned isSuperAdmin').lean();
    if (!account || account.isBanned) return next(new Error('Account unavailable'));

    if (cookies.impersonation) {
      const impersonation = jwt.verify(cookies.impersonation, process.env.JWT_SECRET);
      if (impersonation.type !== 'impersonation' || role !== 'admin' || !account.isSuperAdmin || String(impersonation.actorId) !== id) {
        return next(new Error('Invalid impersonation session'));
      }
      role = String(impersonation.targetRole || '').toLowerCase();
      id = String(impersonation.targetId || '');
      Model = roleModels[role];
      if (!Model || role === 'admin') return next(new Error('Invalid impersonation target'));
      account = await Model.findById(id).select('name fullname email avatar profileImage isBanned').lean();
      if (!account || account.isBanned) return next(new Error('Account unavailable'));
    }

    socket.user = {
      id,
      role,
      name: account.name || account.fullname || account.email || 'User',
      email: account.email || '',
      avatar: account.avatar || account.profileImage || ''
    };
    next();
  } catch {
    next(new Error('Invalid or expired session'));
  }
}

export function initChatSocket(io) {
  io.use(authenticateSocket);

  io.on('connection', socket => {
    const current = identity(socket.user);
    const personalRoom = `${current.role}:${current.userId}`;
    socket.join(personalRoom);

    socket.on('chat:join', async ({ chatId } = {}, callback = () => {}) => {
      try {
        const chat = await Chat.findById(chatId).lean();
        if (!chat || !chat.participants.some(p => sameUser(p, current))) return callback({ error: 'Conversation not found' });
        socket.join(`chat:${chatId}`);
        callback({ success: true });
      } catch {
        callback({ error: 'Unable to join conversation' });
      }
    });

    socket.on('chat:message', async ({ chatId, text } = {}, callback = () => {}) => {
      try {
        const body = String(text || '').trim();
        if (!body || body.length > 10000) return callback({ error: 'Message must be between 1 and 10000 characters' });
        const chat = await Chat.findById(chatId);
        if (!chat || !chat.participants.some(p => sameUser(p, current))) return callback({ error: 'Conversation not found' });

        const message = await Message.create({
          chatId,
          senderId: current.userId,
          senderRole: current.role,
          senderName: socket.user.name,
          senderAvatar: socket.user.avatar,
          text: body,
          readBy: [{ ...current, readAt: new Date() }]
        });

        chat.lastMessage = {
          text: body,
          senderId: current.userId,
          senderRole: current.role,
          messageId: message._id,
          createdAt: message.createdAt
        };
        await chat.save();

        const payload = message.toObject();
        io.to(`chat:${chatId}`).emit('chat:new-message', payload);

        for (const participant of chat.participants) {
          if (!sameUser(participant, current)) {
            io.to(`${participant.role}:${participant.userId}`).emit('chat:conversation-update', {
              chatId: String(chat._id),
              message: payload
            });
          }
        }

        callback({ success: true, message: payload });
      } catch (error) {
        console.error('Socket message:', error);
        callback({ error: 'Message could not be sent' });
      }
    });

    socket.on('chat:typing', async ({ chatId, typing } = {}) => {
      try {
        const chat = await Chat.findById(chatId).lean();
        if (!chat || !chat.participants.some(p => sameUser(p, current))) return;
        socket.to(`chat:${chatId}`).emit('chat:typing', {
          chatId: String(chatId),
          user: socket.user,
          typing: !!typing
        });
      } catch {}
    });

    socket.on('chat:read', async ({ chatId } = {}) => {
      try {
        const chat = await Chat.findById(chatId);
        if (!chat || !chat.participants.some(p => sameUser(p, current))) return;
        const readAt = new Date();

        await Message.updateMany(
          {
            chatId,
            $nor: [{ senderId: current.userId, senderRole: current.role }],
            'readBy': {
              $not: {
                $elemMatch: { userId: current.userId, role: current.role }
              }
            }
          },
          { $push: { readBy: { ...current, readAt } } }
        );

        io.to(`chat:${chatId}`).emit('chat:read-update', {
          chatId: String(chatId),
          reader: current,
          readAt
        });
      } catch (error) {
        console.error('Socket read receipt:', error);
      }
    });

    socket.on('disconnect', () => {
      socket.broadcast.emit('chat:presence', {
        user: current,
        online: false
      });
    });

    socket.broadcast.emit('chat:presence', {
      user: current,
      online: true
    });
  });
}
