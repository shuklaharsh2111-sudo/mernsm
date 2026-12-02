import express from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import cloudinary from '../config/cloudinary.js';
import Announcement from './Announcement.js';
import { protect } from '../auth.js';
import {
  ANNOUNCEMENT_ROLES,
  canManageAnnouncement,
  canViewAnnouncement,
  isAnnouncementActive,
  isAnnouncementRead
} from './announcementHelpers.js';
import { notifyUsers, roleRecipients } from '../notifications/notify.js';
const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 10
  },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain'
    ];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Only images, PDF, DOC, DOCX, XLS, XLSX and TXT files are allowed'));
    }
    cb(null, true);
  }
});
const uploadToCloudinary = (buffer, resourceType = 'auto') => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: 'creative-manager/announcements',
      resource_type: resourceType
    }, (error, result) => {
      if (error) return reject(error);
      resolve(result);
    });
    stream.end(buffer);
  });
};
const deleteCloudinaryFile = async (file) => {
  if (!file?.publicId) return;
  try {
    await cloudinary.uploader.destroy(file.publicId, {
      resource_type: file.resourceType || 'image'
    });
  } catch (error) {
    console.error('Announcement attachment cleanup failed:', error.message);
  }
};
const parseArray = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return value.split(',').map(item => item.trim()).filter(Boolean);
    }
  }
  return [];
};
const uploadAttachments = async (files = []) => {
  const uploaded = [];
  try {
    for (const file of files) {
      const result = await uploadToCloudinary(file.buffer, 'auto');
      uploaded.push({
        url: result.secure_url,
        publicId: result.public_id,
        name: file.originalname,
        mimeType: file.mimetype,
        resourceType: result.resource_type || 'raw',
        size: file.size
      });
    }
    return uploaded;
  } catch (error) {
    await Promise.all(uploaded.map(deleteCloudinaryFile));
    throw error;
  }
};
const sendAnnouncementNotifications = async (announcement, actor) => {
  try {
    if (
      announcement.status !== 'published' ||
      new Date(announcement.publishAt) > new Date()
    ) return;
    let recipients = [];
    if (announcement.audienceType === 'everyone') {
      recipients = await roleRecipients(ANNOUNCEMENT_ROLES);
    } else if (announcement.audienceType === 'roles') {
      recipients = await roleRecipients(announcement.audienceRoles);
    } else if (announcement.audienceType === 'users') {
      const allRecipients = await roleRecipients(ANNOUNCEMENT_ROLES);
      const selectedIds = announcement.audienceUsers.map(String);
      recipients = allRecipients.filter(user =>
        selectedIds.includes(String(user.userId || user.id || user.id))
      );
    }
    if (!recipients.length) return;
await notifyUsers(recipients, {
  topic: 'announcement',
  tone: announcement.priority === 'urgent'
    ? 'danger'
    : announcement.priority === 'important'
      ? 'warning'
      : 'info',
  title: announcement.title,
  message: announcement.description.slice(0, 180)
}, actor);
  } catch (error) {
    console.error('Announcement notification failed:', error.message);
  }
};
const validateAudience = (type, roles, users) => {
  if (!['everyone', 'roles', 'users'].includes(type)) {
    return 'Invalid announcement audience';
  }
  if (type === 'roles') {
    if (!roles.length) return 'Select at least one role';
    if (roles.some(role => !ANNOUNCEMENT_ROLES.includes(role))) {
      return 'Invalid audience role';
    }
  }
  if (type === 'users') {
    if (!users.length) return 'Select at least one employee';
    if (users.some(id => !mongoose.isValidObjectId(id))) {
      return 'Invalid employee ID';
    }
  }
  return null;
};
const buildAnnouncementData = (body) => {
  const audienceType = body.audienceType || 'everyone';
  const audienceRoles = parseArray(body.audienceRoles);
  const audienceUsers = parseArray(body.audienceUsers);
  const priority = body.priority || 'normal';
  if (!['normal', 'important', 'urgent'].includes(priority)) {
    throw new Error('Invalid announcement priority');
  }
  const audienceError = validateAudience(
    audienceType,
    audienceRoles,
    audienceUsers
  );
  if (audienceError) throw new Error(audienceError);
  const publishAt = body.publishAt ? new Date(body.publishAt) : new Date();
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
  if (Number.isNaN(publishAt.getTime())) {
    throw new Error('Invalid publish date');
  }
  if (expiresAt && Number.isNaN(expiresAt.getTime())) {
    throw new Error('Invalid expiry date');
  }
  if (expiresAt && expiresAt <= publishAt) {
    throw new Error('Expiry date must be after publish date');
  }
  const status = body.status || 'published';
  if (!['draft', 'published', 'archived'].includes(status)) {
    throw new Error('Invalid announcement status');
  }
  return {
    title: String(body.title || '').trim(),
    description: String(body.description || '').trim(),
    priority,
    audienceType,
    audienceRoles: audienceType === 'roles' ? audienceRoles : [],
    audienceUsers: audienceType === 'users' ? audienceUsers : [],
    publishAt,
    expiresAt,
    status
  };
};
// Employee announcement feed
router.get('/feed', protect(ANNOUNCEMENT_ROLES), async (req, res) => {
  try {
    const announcements = await Announcement.find({
      status: 'published',
      publishAt: { $lte: new Date() },
      $or: [
        { expiresAt: null },
        { expiresAt: { $gt: new Date() } }
      ]
    }).sort({ priority: -1, publishAt: -1, createdAt: -1 });
    const feed = announcements
      .filter(item => canViewAnnouncement(item, req.user))
      .map(item => ({
        ...item.toObject(),
        isRead: isAnnouncementRead(item, req.user)
      }));
    res.json(feed);
  } catch (error) {
    console.error('Announcement feed error:', error);
    res.status(500).json({ message: 'Failed to load announcements' });
  }
});
// Admin announcement list
router.get('/', protect(['admin']), async (req, res) => {
  try {
    const filter = req.user.isSuperAdmin
      ? {}
      : { createdBy: req.user.id };
    const announcements = await Announcement.find(filter)
      .sort({ createdAt: -1 });
    res.json(announcements);
  } catch (error) {
    console.error('Announcement list error:', error);
    res.status(500).json({ message: 'Failed to load announcements' });
  }
});
// Create announcement
router.post('/', protect(['admin']), upload.array('attachments', 10), async (req, res) => {
  let attachments = [];
  try {
    const data = buildAnnouncementData(req.body);
    if (!data.title || !data.description) {
      return res.status(400).json({
        message: 'Title and description are required'
      });
    }
    attachments = await uploadAttachments(req.files || []);
    const announcement = await Announcement.create({
      ...data,
      attachments,
      createdBy: req.user.id,
      creatorName: req.user.name || req.user.fullname || req.user.email || 'Admin',
      creatorRole: req.user.role || 'admin'
    });
    await sendAnnouncementNotifications(announcement, req.user);
    res.status(201).json({
      message: 'Announcement created successfully',
      announcement
    });
  } catch (error) {
    await Promise.all(attachments.map(deleteCloudinaryFile));
    console.error('Announcement create error:', error);
    res.status(400).json({
      message: error.message || 'Failed to create announcement'
    });
  }
});
// Mark announcement as read
router.post('/:id/read', protect(ANNOUNCEMENT_ROLES), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const announcement = await Announcement.findById(req.params.id);
    if (
      !announcement ||
      !isAnnouncementActive(announcement) ||
      !canViewAnnouncement(announcement, req.user)
    ) {
      return res.status(404).json({ message: 'Announcement not found' });
    }
    const userId = String(req.user.id || req.user.id);
    const alreadyRead = announcement.readBy.some(
      item => String(item.userId) === userId
    );
    if (!alreadyRead) {
      announcement.readBy.push({
        userId: req.user.id || req.user.id,
        role: req.user.role,
        readAt: new Date()
      });
      await announcement.save();
    }
    res.json({
      message: 'Announcement marked as read',
      isRead: true
    });
  } catch (error) {
    console.error('Announcement read error:', error);
    res.status(500).json({ message: 'Failed to update read status' });
  }
});
// Announcement details
router.get('/:id', protect(ANNOUNCEMENT_ROLES), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const announcement = await Announcement.findById(req.params.id);
    if (
      !announcement ||
      !canViewAnnouncement(announcement, req.user) ||
      !isAnnouncementActive(announcement)
    ) {
      return res.status(404).json({ message: 'Announcement not found' });
    }
    res.json({
      ...announcement.toObject(),
      isRead: isAnnouncementRead(announcement, req.user)
    });
  } catch (error) {
    console.error('Announcement detail error:', error);
    res.status(500).json({ message: 'Failed to load announcement' });
  }
});
// Update announcement
router.patch('/:id', protect(['admin']), upload.array('attachments', 10), async (req, res) => {
  let newAttachments = [];
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement || !canManageAnnouncement(req.user, announcement)) {
      return res.status(404).json({ message: 'Announcement not found' });
    }
    const wasAlreadyPublished =
  announcement.status === 'published' &&
  new Date(announcement.publishAt) <= new Date();
    const data = buildAnnouncementData({
      ...announcement.toObject(),
      ...req.body,
      audienceRoles: req.body.audienceRoles ?? announcement.audienceRoles,
      audienceUsers: req.body.audienceUsers ?? announcement.audienceUsers,
      audienceType: req.body.audienceType || announcement.audienceType,
      publishAt: req.body.publishAt || announcement.publishAt,
      expiresAt: req.body.expiresAt === ''
        ? null
        : req.body.expiresAt || announcement.expiresAt,
      status: req.body.status || announcement.status
    });
    if (!data.title || !data.description) {
      return res.status(400).json({
        message: 'Title and description are required'
      });
    }
    const removeIds = parseArray(req.body.removeAttachmentIds);
    const removedAttachments = announcement.attachments.filter(
      item => removeIds.includes(String(item._id))
    );
    newAttachments = await uploadAttachments(req.files || []);
    Object.assign(announcement, data);
    announcement.attachments = [
      ...announcement.attachments.filter(
        item => !removeIds.includes(String(item._id))
      ),
      ...newAttachments
    ];
    await announcement.save();
    await Promise.all(removedAttachments.map(deleteCloudinaryFile));
    if (!wasAlreadyPublished) {
  await sendAnnouncementNotifications(announcement, req.user);
}
    res.json({
      message: 'Announcement updated successfully',
      announcement
    });
  } catch (error) {
    await Promise.all(newAttachments.map(deleteCloudinaryFile));
    console.error('Announcement update error:', error);
    res.status(400).json({
      message: error.message || 'Failed to update announcement'
    });
  }
});
// Delete announcement
router.delete('/:id', protect(['admin']), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement || !canManageAnnouncement(req.user, announcement)) {
      return res.status(404).json({ message: 'Announcement not found' });
    }
    await Promise.all(announcement.attachments.map(deleteCloudinaryFile));
    await announcement.deleteOne();
    res.json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    console.error('Announcement delete error:', error);
    res.status(500).json({ message: 'Failed to delete announcement' });
  }
});
// Read analytics
router.get('/:id/readers', protect(['admin']), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid announcement ID' });
    }
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement || !canManageAnnouncement(req.user, announcement)) {
      return res.status(404).json({ message: 'Announcement not found' });
    }
    res.json({
      totalReads: announcement.readBy.length,
      readers: announcement.readBy
    });
  } catch (error) {
    console.error('Announcement readers error:', error);
    res.status(500).json({ message: 'Failed to load read analytics' });
  }
});
export default router;
