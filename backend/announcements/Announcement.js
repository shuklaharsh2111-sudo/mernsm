
import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema({
  url: { type: String, required: true },
  publicId: { type: String, default: '' },
  name: { type: String, required: true },
  mimeType: { type: String, default: '' },
  resourceType: { type: String, default: 'auto' },
  size: { type: Number, default: 0 }
}, { _id: true });

const readSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  role: { type: String, default: '' },
  readAt: { type: Date, default: Date.now }
}, { _id: false });

const announcementSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, required: true, trim: true },
  priority: {
    type: String,
    enum: ['normal', 'important', 'urgent'],
    default: 'normal'
  },
  audienceType: {
    type: String,
    enum: ['everyone', 'roles', 'users'],
    default: 'everyone'
  },
  audienceRoles: [{
    type: String,
    enum: ['admin', 'operation_manager', 'reporting_manager', 'sme', 'smi', 'des', 'hr', 'finance', 'clients']
  }],
  audienceUsers: [{
    type: mongoose.Schema.Types.ObjectId
  }],
  attachments: [attachmentSchema],
  publishAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: null },
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'published'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  creatorName: { type: String, default: '' },
  creatorRole: { type: String, default: 'admin' },
  // true while a scheduled announcement is waiting for its publish time to send notifications
  notifyPending: { type: Boolean, default: false },
  readBy: [readSchema]
}, { timestamps: true });

announcementSchema.index({ status: 1, publishAt: 1, expiresAt: 1 });
announcementSchema.index({ createdBy: 1, createdAt: -1 });
announcementSchema.index({ notifyPending: 1, publishAt: 1 });

const Announcement = mongoose.models.Announcement ||
  mongoose.model('Announcement', announcementSchema);

export default Announcement;
