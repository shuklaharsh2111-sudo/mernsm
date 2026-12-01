
import express from 'express';
import mongoose from 'mongoose';
import { protect } from '../auth.js';
import { roleModels } from '../admin/UserModels.js';
import Chat from './Chat.js';
import Message from './Message.js';

const router = express.Router();
router.use(protect());

const identity = user => ({ userId: String(user.id), role: String(user.role).toLowerCase() });
const sameUser = (a, b) => String(a.userId) === String(b.userId) && String(a.role).toLowerCase() === String(b.role).toLowerCase();
const memberQuery = user => ({ participants: { $elemMatch: { userId: String(user.id), role: String(user.role).toLowerCase() } } });
const isMember = (chat, user) => chat.participants.some(p => sameUser(p, identity(user)));

async function getProfile(userId, role) {
  const Model = roleModels[String(role).toLowerCase()];
  if (!Model) return null;
  const user = await Model.findById(userId).select('name fullname email avatar profileImage isBanned').lean();
  if (!user || user.isBanned) return null;
  return {
    userId: String(user._id),
    role: String(role).toLowerCase(),
    name: user.name || user.fullname || user.email || 'User',
    email: user.email || '',
    avatar: user.avatar || user.profileImage || ''
  };
}

router.get('/users', async (req, res) => {
  try {
    const current = identity(req.user);
    const users = [];
    for (const [role, Model] of Object.entries(roleModels)) {
      const records = await Model.find({ isBanned: { $ne: true } })
        .select('name fullname email avatar profileImage isBanned')
        .lean();
      for (const user of records) {
        const profile = {
          userId: String(user._id),
          role,
          name: user.name || user.fullname || user.email || 'User',
          email: user.email || '',
          avatar: user.avatar || user.profileImage || ''
        };
        if (!sameUser(profile, current)) users.push(profile);
      }
    }
    res.json({ users });
  } catch (error) {
    console.error('Chat users:', error);
    res.status(500).json({ message: 'Unable to load users' });
  }
});

router.get('/conversations', async (req, res) => {
  try {
    const chats = await Chat.find(memberQuery(req.user)).sort({ updatedAt: -1 }).lean();
    const result = await Promise.all(chats.map(async chat => {
      const unreadCount = await Message.countDocuments({
        chatId: chat._id,
        deletedAt: null,
        senderId: { $ne: String(req.user.id) },
        'readBy.userId': { $ne: String(req.user.id) }
      });
      const others = chat.participants.filter(p => !sameUser(p, identity(req.user)));
      return { ...chat, unreadCount, otherParticipants: others };
    }));
    res.json({ conversations: result });
  } catch (error) {
    console.error('Chat conversations:', error);
    res.status(500).json({ message: 'Unable to load conversations' });
  }
});

router.post('/personal', async (req, res) => {
  try {
    const { userId, role } = req.body;
    if (!userId || !role) return res.status(400).json({ message: 'User and role are required' });
    const current = await getProfile(req.user.id, req.user.role);
    const target = await getProfile(userId, role);
    if (!current || !target) return res.status(404).json({ message: 'User not found' });
    if (sameUser(current, target)) return res.status(400).json({ message: 'You cannot chat with yourself' });

    let chat = await Chat.findOne({
      type: 'personal',
      participants: { $all: [
        { $elemMatch: { userId: current.userId, role: current.role } },
        { $elemMatch: { userId: target.userId, role: target.role } }
      ] }
    });

    if (!chat) {
      chat = await Chat.create({
        type: 'personal',
        participants: [current, target],
        createdBy: identity(req.user)
      });
    }
    res.status(200).json({ conversation: chat });
  } catch (error) {
    console.error('Create personal chat:', error);
    res.status(500).json({ message: 'Unable to create conversation' });
  }
});

router.post('/group', async (req, res) => {
  try {
    const groupName = String(req.body.groupName || '').trim();
    const selected = Array.isArray(req.body.participants) ? req.body.participants : [];
    if (!groupName) return res.status(400).json({ message: 'Group name is required' });
    if (groupName.length > 80) return res.status(400).json({ message: 'Group name is too long' });
    if (!selected.length) return res.status(400).json({ message: 'Select at least one participant' });

    const current = await getProfile(req.user.id, req.user.role);
    const profiles = [current];
    for (const item of selected) {
      const profile = await getProfile(item.userId, item.role);
      if (profile && !profiles.some(p => sameUser(p, profile))) profiles.push(profile);
    }
    if (profiles.length < 2) return res.status(400).json({ message: 'Select valid participants' });

    const chat = await Chat.create({
      type: 'group',
      groupName,
      participants: profiles,
      admins: [identity(req.user)],
      createdBy: identity(req.user)
    });
    res.status(201).json({ conversation: chat });
  } catch (error) {
    console.error('Create group:', error);
    res.status(500).json({ message: 'Unable to create group' });
  }
});

router.get('/:chatId/messages', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.chatId)) return res.status(400).json({ message: 'Invalid conversation' });
    const chat = await Chat.findById(req.params.chatId).lean();
    if (!chat || !isMember(chat, req.user)) return res.status(404).json({ message: 'Conversation not found' });

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const before = req.query.before && !Number.isNaN(Date.parse(req.query.before)) ? new Date(req.query.before) : null;
    const filter = { chatId: chat._id, deletedAt: null };
    if (before) filter.createdAt = { $lt: before };

    const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ messages: messages.reverse() });
  } catch (error) {
    console.error('Chat messages:', error);
    res.status(500).json({ message: 'Unable to load messages' });
  }
});

router.post('/:chatId/read', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.chatId)) return res.status(400).json({ message: 'Invalid conversation' });
    const chat = await Chat.findById(req.params.chatId);
    if (!chat || !isMember(chat, req.user)) return res.status(404).json({ message: 'Conversation not found' });

    const current = identity(req.user);
    const readAt = new Date();
    await Message.updateMany(
      { chatId: chat._id, senderId: { $ne: current.userId }, 'readBy.userId': { $ne: current.userId } },
      { $push: { readBy: { ...current, readAt } } }
    );
    await Chat.updateOne(
      { _id: chat._id, 'participants.userId': current.userId, 'participants.role': current.role },
      { $set: { 'participants.$.lastReadAt': readAt } }
    );
    res.json({ message: 'Messages marked as read', readAt });
  } catch (error) {
    console.error('Mark chat read:', error);
    res.status(500).json({ message: 'Unable to mark messages as read' });
  }
});

export default router;
