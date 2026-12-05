import mongoose from 'mongoose';
const adminSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  fullname: String,
  contact: { type: String, trim: true, default: '' },
  email: { type: String, lowercase: true, trim: true },
  password: { type: String, select: false },
  avatar: { type: String, default: '' },
  profileImage: { type: String, default: '' },
  avatarPublicId: { type: String, default: '' },
  role: { type: String, default: 'admin' },
  isDefault: { type: Boolean, default: false },
  isSuperAdmin: { type: Boolean, default: false },
  isBanned: { type: Boolean, default: false },
  banReason: { type: String, default: '' },
  bannedAt: { type: Date, default: null },
  bannedBy: { type: String, default: '' }
}, {
  timestamps: true,
  strict: false,
  collection: 'admins'
});
const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);
export default Admin;