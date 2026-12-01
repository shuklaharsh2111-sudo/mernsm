
import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  chatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chat', required: true, index: true },
  senderId: { type: String, required: true },
  senderRole: { type: String, required: true },
  senderName: { type: String, default: '' },
  senderAvatar: { type: String, default: '' },
  text: { type: String, default: '', trim: true, maxlength: 10000 },
  messageType: { type: String, enum: ['text'], default: 'text' },
  readBy: [{ userId: String, role: String, readAt: Date }],
  editedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null }
}, { timestamps: true });

messageSchema.index({ chatId: 1, createdAt: -1 });

export default mongoose.models.Message || mongoose.model('Message', messageSchema);
