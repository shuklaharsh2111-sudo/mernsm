
import mongoose from 'mongoose';

const participantSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  role: { type: String, required: true },
  name: { type: String, default: '' },
  avatar: { type: String, default: '' },
  joinedAt: { type: Date, default: Date.now },
  lastReadAt: { type: Date, default: null }
}, { _id: false });

const chatSchema = new mongoose.Schema({
  type: { type: String, enum: ['personal', 'group'], default: 'personal' },
  participants: { type: [participantSchema], required: true },
  createdBy: { userId: String, role: String },
  groupName: { type: String, default: '' },
  groupAvatar: { type: String, default: '' },
  admins: [{ userId: String, role: String }],
  lastMessage: {
    text: { type: String, default: '' },
    senderId: { type: String, default: '' },
    senderRole: { type: String, default: '' },
    messageId: { type: mongoose.Schema.Types.ObjectId, default: null },
    createdAt: { type: Date, default: null }
  }
}, { timestamps: true });

chatSchema.index({ 'participants.userId': 1, 'participants.role': 1 });
chatSchema.index({ updatedAt: -1 });

export default mongoose.models.Chat || mongoose.model('Chat', chatSchema);
