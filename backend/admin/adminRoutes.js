import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { protect } from '../auth.js';
import Admin from './Admin.js';
import Sme from '../sme/Sme.js';
import Company, { MAX_ASSIGNED } from '../company/Company.js';
import SopAssignment, { SOP_TYPE_VALUES } from '../sop/SopAssignment.js';
import SmiSopAssignment from '../sop/SmiSopAssignment.js';
import { isRealDate } from '../sop/period.js';
import Meeting from '../meeting/Meeting.js';
import { momItemView, creativeItemView, reviewMom, reviewCreative } from '../review/reviewCore.js';
import { mountIntegrationRoutes } from '../meeting/integrationRoutes.js';
import Creative from '../sme/Creative.js';
import Task from '../sme/Tasks.js';
import Attendance from '../attendance/Attendance.js';
import { getOfficeConfig } from '../attendance/geo.js';
import { getLateAfter } from '../attendance/settings.js';
import { ReportingManager, Smi, Des, Client, roleModels } from './UserModels.js';
import { validId, userView, getRoleCollection } from './userHelpers.js';
import { notifyUsers } from '../notifications/notify.js';
const router = express.Router();
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only JPG, PNG and WEBP images are allowed'));
  }
});
const uploadToCloudinary = (file, folder = 'creative-manager/profiles') => new Promise((resolve, reject) => {
  cloudinary.uploader.upload_stream(
    { folder, resource_type: 'image' },
    (error, result) => {
      if (error) return reject(error);
      resolve(result);
    }
  ).end(file.buffer);
});
const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
};
// The Operation Manager panel reuses every admin endpoint, so both roles are allowed here.
router.use(protect(['admin', 'operation_manager']));
// Operation managers can read users/companies (dashboard, calendar, attendance) but never add, change or delete them.
router.use((req, res, next) => {
  if (req.user.role === 'operation_manager' && req.method !== 'GET' && /^\/(users|companies)(\/|$)/.test(req.path)) {
    return res.status(403).json({ message: 'Operation managers cannot add or change users and companies.' });
  }
  next();
});
mountIntegrationRoutes(router);
// GET /api/admin/presence -> who is online / offline right now. Users only: admin accounts (and so the
// super admin) are never listed. Online = today's latest session has no sign-out yet.
router.get('/presence', async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ message: 'Only an admin can see who is online.' });
    const roles = Object.keys(roleModels).filter((r) => r !== 'admin');
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const [lists, records] = await Promise.all([
      Promise.all(roles.map(async (role) => (await roleModels[role].find().lean()).map((u) => ({
        id: String(u._id),
        name: u.name || u.fullname || u.email,
        role,
        profileImage: u.profileImage || u.avatar || ''
      })))),
      Attendance.find({ role: { $in: roles }, loginAt: { $gte: startOfToday } }).sort({ loginAt: 1 }).lean()
    ]);
    const byUser = new Map();
    records.forEach((r) => {
      const k = String(r.userId);
      if (!byUser.has(k)) byUser.set(k, []);
      byUser.get(k).push(r);
    });
    const people = lists.flat().map((p) => {
      const sessions = byUser.get(p.id) || [];
      const first = sessions[0];
      const last = sessions[sessions.length - 1];
      const online = !!last && !last.logoutAt;
      return { ...p, online, firstLogin: first?.loginAt || null, lastLogout: online ? null : last?.logoutAt || null };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const online = people.filter((p) => p.online).length;
    res.json({ summary: { total: people.length, online, offline: people.length - online }, people });
  } catch (error) {
    console.error('Admin presence error:', error);
    res.status(500).json({ message: 'Unable to load who is online' });
  }
});
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const companyView = (c) => ({
  id: String(c._id),
  name: c.name,
  logo: c.logo || '',
  logoPublicId: c.logoPublicId || '',
  email: c.email || '',
  hasLogin: Boolean(c.clientUser)
});
const sopView = (a) => ({
  id: a._id,
  company: String(a.company),
  type: a.type,
  text: a.text,
  date: a.date,
  doneCount: (a.completions || []).length,
});
// ---------------- Users ----------------
router.get('/users', async (req, res) => {
  const collections = Object.entries(roleModels);
  const results = await Promise.all(
    collections.map(async ([role, Model]) => {
      const collection = getRoleCollection(role);
      // Only a super admin can see admin accounts. A normal admin sees only their own account;
      // an operation manager sees none.
      let filter = {};
      if (collection === 'admins' && !req.user.isSuperAdmin) {
        filter = req.user.role === 'admin' ? { _id: req.user.id } : { _id: null };
      }
      const users = await Model.find(filter).sort({ createdAt: -1 }).lean();
      return users.map((u) => userView(u, collection));
    })
  );
  const users = results.flat().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  res.json({ users, maxAssigned: MAX_ASSIGNED });
});
router.get('/reporting-managers', async (req, res) => {
  const managers = await ReportingManager.find()
    .select('name fullname email profileImage')
    .sort({ name: 1 })
    .lean();
  res.json({
    reportingManagers: managers.map((m) => ({
      id: String(m._id),
      name: m.name || m.fullname || m.email,
      email: m.email,
      profileImage: m.profileImage || ''
    }))
  });
});
router.post('/users', imageUpload.single('image'), async (req, res) => {
  const isSuperAdmin = Boolean(req.user.isSuperAdmin);
  const isAdmin = req.user.role === 'admin';
  if (!isSuperAdmin && !isAdmin) {
    return res.status(403).json({ message: 'Only admins can create users.' });
  }
  const name = String(req.body.name || '').trim();
  const contact = String(req.body.contact || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = String(req.body.role || '').trim().toLowerCase();
  if (!name || !contact || !email || !password || !role) {
    return res.status(400).json({ message: 'Name, contact, email, password and role are required' });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ message: 'Enter a valid email address' });
  }
  if (password.length < 8) {
    return res.status(400).json({ message: 'Password must be at least 8 characters' });
  }
  const UserModel = roleModels[role];
  if (!UserModel) {
    return res.status(400).json({ message: 'Invalid user role' });
  }
  if (role === 'admin' && !isSuperAdmin) {
    return res.status(403).json({ message: 'Only a super admin can create admin accounts.' });
  }
  const duplicateChecks = await Promise.all(
    Object.values(roleModels).map((Model) => Model.exists({ email }))
  );
  if (duplicateChecks.some(Boolean)) {
    return res.status(409).json({ message: 'That email is already in use' });
  }
  let reportingManagerId = null;
  if (req.body.reportingManagerId) {
    if (!validId(req.body.reportingManagerId)) {
      return res.status(400).json({ message: 'Invalid reporting manager' });
    }
    const managerExists = await ReportingManager.exists({ _id: req.body.reportingManagerId });
    if (!managerExists) {
      return res.status(400).json({ message: 'Selected reporting manager does not exist' });
    }
    reportingManagerId = req.body.reportingManagerId;
  }
  let imageUrl = '';
  if (req.file) {
    const uploadedImage = await uploadToCloudinary(req.file);
    imageUrl = uploadedImage.secure_url;
  }
  const userData = {
    name,
    fullname: name,
    contact,
    email,
    password: await bcrypt.hash(password, 10),
    role,
    profileImage: imageUrl,
    avatar: imageUrl,
    reportingManagerId
  };
  if (role === 'sme' || role === 'smi') {
    userData.companies = [];
  }
  const user = await UserModel.create(userData);
  if (reportingManagerId) {
    notifyUsers(
      [{ id: reportingManagerId, role: 'reporting_manager' }],
      {
        topic: 'team',
        tone: 'info',
        title: 'New team member',
        message: `${name} was added to your team.`
      },
      req.user
    );
  }
  res.status(201).json({
    user: userView(user, getRoleCollection(role))
  });
});
// Companies can be assigned to SME and SMI users.
const ASSIGNABLE = [
  { Model: Sme, role: 'sme', collection: 'smes' },
  { Model: Smi, role: 'smi', collection: 'smis' },
];
// Some old records stored createdAt/updatedAt as { $date: ... } objects, which breaks save(). Repair them first.
const repairTimestamps = (Model, userId) => Model.collection.updateOne(
  {
    _id: userId,
    $or: [
      { createdAt: { $type: 'object' } },
      { updatedAt: { $type: 'object' } }
    ]
  },
  [
    {
      $set: {
        createdAt: {
          $cond: [
            { $eq: [{ $type: '$createdAt' }, 'object'] },
            {
              $convert: {
                input: { $getField: { field: { $literal: '$date' }, input: '$createdAt' } },
                to: 'date',
                onError: '$$NOW',
                onNull: '$$NOW'
              }
            },
            '$createdAt'
          ]
        },
        updatedAt: {
          $cond: [
            { $eq: [{ $type: '$updatedAt' }, 'object'] },
            {
              $convert: {
                input: { $getField: { field: { $literal: '$date' }, input: '$updatedAt' } },
                to: 'date',
                onError: '$$NOW',
                onNull: '$$NOW'
              }
            },
            '$updatedAt'
          ]
        }
      }
    }
  ]
);
// Finds the SME or SMI with this id. Sends the error response itself and returns null when there is none.
const findAssignable = async (req, res) => {
  if (!validId(req.params.id)) {
    res.status(404).json({ message: 'User not found' });
    return null;
  }
  const userId = new mongoose.Types.ObjectId(req.params.id);
  for (const entry of ASSIGNABLE) {
    await repairTimestamps(entry.Model, userId);
    const user = await entry.Model.findById(userId);
    if (!user) continue;
    if (String(user.role || '').toLowerCase() !== entry.role) {
      res.status(403).json({ message: 'Companies and SOPs can only be assigned to SME and SMI users.' });
      return null;
    }
    return { user, ...entry };
  }
  res.status(404).json({ message: 'User not found' });
  return null;
};
router.put('/users/:id/companies', async (req, res) => {
  const ids = Array.isArray(req.body.companies)
    ? [...new Set(req.body.companies.map(String))]
    : null;
  if (!ids || ids.some(id => !validId(id))) {
    return res.status(400).json({ message: 'Invalid companies' });
  }
  if (ids.length > MAX_ASSIGNED) {
    return res.status(400).json({ message: `You can assign at most ${MAX_ASSIGNED} companies` });
  }
  if ((await Company.countDocuments({ _id: { $in: ids } })) !== ids.length) {
    return res.status(400).json({ message: 'One of the companies no longer exists' });
  }
  const found = await findAssignable(req, res);
  if (!found) return;
  found.user.companies = ids;
  await found.user.save();
  notifyUsers([{ id: found.user._id, role: found.role }], { topic: 'home', tone: 'info', title: 'Companies updated', message: '{actor} updated the companies assigned to you.' }, req.user);
  res.json({ user: userView(found.user, found.collection) });
});
// ---------------- Ban / unban ----------------
// PUT /api/admin/users/:id/ban    body: { collection, reason }  -> the person can no longer sign in and sees the message
// PUT /api/admin/users/:id/unban  body: { collection }
const findByCollection = (collection) => {
  const entry = Object.entries(roleModels).find(([role]) => getRoleCollection(role).toLowerCase() === String(collection || '').toLowerCase());
  return entry ? { role: entry[0], Model: entry[1], collection: getRoleCollection(entry[0]) } : null;
};
router.put('/users/:id/ban', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ message: 'User not found' });
  const target = findByCollection(req.body.collection);
  if (!target) return res.status(400).json({ message: 'Valid user collection is required' });
  if (String(req.user.id) === String(req.params.id)) {
    return res.status(403).json({ message: 'You cannot ban your own account.' });
  }
  if (target.collection === 'admins') {
    return res.status(403).json({ message: 'Admin accounts can only be banned by a super admin.' });
  }
  const reason = String(req.body.reason || '').trim();
  if (!reason) return res.status(400).json({ message: 'Please write a message. The user will see it when they try to sign in.' });
  if (reason.length > 300) return res.status(400).json({ message: 'The message can be at most 300 characters.' });
  const user = await target.Model.findByIdAndUpdate(
    req.params.id,
    { $set: { isBanned: true, banReason: reason, bannedAt: new Date(), bannedBy: String(req.user.id) } },
    { new: true }
  );
  if (!user) return res.status(404).json({ message: 'User not found in selected collection' });
  // end any session that is still open so attendance shows the right logout time
  await Attendance.updateMany({ userId: user._id, logoutAt: null }, { $set: { logoutAt: new Date() } });
  res.json({ message: 'User banned', user: userView(user, target.collection) });
});
router.put('/users/:id/unban', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ message: 'User not found' });
  const target = findByCollection(req.body.collection);
  if (!target) return res.status(400).json({ message: 'Valid user collection is required' });
  if (target.collection === 'admins' && !req.user.isSuperAdmin) {
    return res.status(403).json({ message: 'Only a super admin can unban an admin.' });
  }
  const user = await target.Model.findByIdAndUpdate(
    req.params.id,
    { $set: { isBanned: false, banReason: '', bannedAt: null, bannedBy: '' } },
    { new: true }
  );
  if (!user) return res.status(404).json({ message: 'User not found in selected collection' });
  res.json({ message: 'User unbanned', user: userView(user, target.collection) });
});
// PUT /api/admin/users/:id/password   body: { collection, password }  -> the admin sets a new password for that user
router.put('/users/:id/password', async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ message: 'User not found' });
    const target = findByCollection(req.body.collection);
    if (!target) return res.status(400).json({ message: 'Valid user collection is required' });
    const password = String(req.body.password || '');
    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({ message: 'Password must be 8 to 72 characters' });
    }
    const user = await target.Model.findById(req.params.id).select('+password').lean();
    if (!user) return res.status(404).json({ message: 'User not found in selected collection' });
    if (target.collection === 'admins' && String(user._id) !== String(req.user.id)) {
      if (!req.user.isSuperAdmin) return res.status(403).json({ message: 'Only a super admin can change another admin\'s password.' });
      if (user.isSuperAdmin) return res.status(403).json({ message: 'A super admin\'s password can only be changed by that super admin.' });
    }
    if (user.password && (await bcrypt.compare(password, user.password))) {
      return res.status(400).json({ message: 'New password must be different from the current one' });
    }
    const hashed = await bcrypt.hash(password, 10);
    await target.Model.collection.updateOne({ _id: user._id }, { $set: { password: hashed } });
    // close any session that is still open so attendance shows the right logout time
    await Attendance.updateMany({ userId: user._id, logoutAt: null }, { $set: { logoutAt: new Date() } });
    res.json({ message: 'Password changed' });
  } catch (error) {
    console.error('Admin change password error:', error);
    res.status(500).json({ message: 'Unable to change password' });
  }
});
router.delete('/users/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ message: 'User not found' });
  const collection = String(req.query.collection || '').toLowerCase();
  const entry = Object.entries(roleModels).find(([role]) => getRoleCollection(role).toLowerCase() === collection);
  if (!entry) return res.status(400).json({ message: 'Valid user collection is required' });
  const [, UserModel] = entry;
  // An admin can never delete the account they are signed in with, and the last admin can never be deleted.
  if (String(req.user.id) === String(req.params.id)) {
    return res.status(403).json({ message: 'You cannot delete your own account.' });
  }
  if (collection === 'admins') {
    if (!req.user.isSuperAdmin) return res.status(403).json({ message: 'Only a super admin can delete admin accounts.' });
    if ((await Admin.countDocuments()) <= 1) {
      return res.status(403).json({ message: 'The last admin account cannot be deleted.' });
    }
    const victim = await Admin.findById(req.params.id).select('isSuperAdmin').lean();
    if (victim?.isSuperAdmin && (await Admin.countDocuments({ isSuperAdmin: true })) <= 1) {
      return res.status(403).json({ message: 'The last super admin cannot be deleted.' });
    }
  }
  const user = await UserModel.findByIdAndDelete(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found in selected collection' });
  if (collection === 'smes') {
    await SopAssignment.deleteMany({ user: user._id });
    await SmiSopAssignment.deleteMany({ assignedBy: user._id });
  }
  if (collection === 'smis') await SmiSopAssignment.deleteMany({ smi: user._id });
  res.json({ message: 'User deleted' });
});
// ---------------- Attendance (login / logout times) ----------------
// GET /api/admin/attendance?from=YYYY-MM-DD&to=YYYY-MM-DD&userId=<id>&role=sme|admin
router.get('/attendance', async (req, res) => {
  const filter = {};
  if (req.query.userId) {
    if (!validId(req.query.userId)) return res.status(400).json({ message: 'Invalid user' });
    filter.userId = req.query.userId;
  }
  if (['admin', 'operation_manager', 'reporting_manager', 'sme', 'smi', 'des', 'hr', 'finance', 'clients'].includes(req.query.role)) filter.role = req.query.role;
  const range = {};
  if (req.query.from) {
    const d = new Date(`${req.query.from}T00:00:00`);
    if (!isNaN(d)) range.$gte = d;
  }
  if (req.query.to) {
    const d = new Date(`${req.query.to}T23:59:59.999`);
    if (!isNaN(d)) range.$lte = d;
  }
  if (Object.keys(range).length) filter.loginAt = range;
  // admin sessions are only visible to a super admin (a normal admin still sees their own)
  if (!req.user.isSuperAdmin) {
    filter.$and = [{ $or: [{ role: { $ne: 'admin' } }, ...(req.user.role === 'admin' ? [{ userId: req.user.id }] : [])] }];
  }
  const limit = Math.min(parseInt(req.query.limit, 10) || 500, 2000);
  const records = await Attendance.find(filter).sort({ loginAt: -1 }).limit(limit).lean();
  const office = getOfficeConfig();
  res.json({
    office: { configured: office.configured, radius: office.radius },
    lateAfter: getLateAfter(),
    records: records.map((r) => ({
      id: r._id,
      userId: r.userId,
      name: r.name,
      email: r.email,
      role: r.role,
      loginAt: r.loginAt,
      logoutAt: r.logoutAt,
      distance: r.loginLocation?.distance ?? null,
      accuracy: r.loginLocation?.accuracy ?? null
    }))
  });
});
// An email may belong to only one account across every role.
const emailInUse = async (email, exceptId = null) => {
  const checks = await Promise.all(Object.values(roleModels).map((Model) => Model.exists(exceptId ? { email, _id: { $ne: exceptId } } : { email })));
  return checks.some(Boolean);
};
// ---------------- Companies ----------------
router.get('/companies', async (req, res) => {
  const list = await Company.find().sort({ name: 1 });
  res.json({ companies: list.map(companyView) });
});
router.post('/companies', imageUpload.single('logo'), async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ message: 'Company name is required' });
  if (name.length > 60) return res.status(400).json({ message: 'Company name is too long (max 60)' });
  if (!req.file) return res.status(400).json({ message: 'Company logo is required' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Company email and password are required' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'Enter a valid email address' });
  if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' });
  const nameKey = name.toLowerCase();
  if (await Company.exists({ nameKey })) {
    return res.status(409).json({ message: 'That company already exists' });
  }
  if (await emailInUse(email)) {
    return res.status(409).json({ message: 'That email is already in use' });
  }
  const uploadedLogo = await uploadToCloudinary(req.file, 'creative-manager/company-logos');
  try {
    const company = await Company.create({
      name,
      nameKey,
      email,
      logo: uploadedLogo.secure_url,
      logoPublicId: uploadedLogo.public_id
    });
    try {
      // the company's login: a "clients" account linked to this company -> client dashboard
      const client = await Client.create({
        name,
        fullname: name,
        contact: 'N/A',
        email,
        password: await bcrypt.hash(password, 10),
        role: 'clients',
        avatar: company.logo,
        profileImage: company.logo,
        companies: [company._id]
      });
      company.clientUser = client._id;
      await company.save();
    } catch (clientError) {
      await Company.deleteOne({ _id: company._id });
  if (company.clientUser) await Client.deleteOne({ _id: company.clientUser });
      throw clientError;
    }
    res.status(201).json({ company: companyView(company) });
  } catch (error) {
    await deleteFromCloudinary(uploadedLogo.public_id).catch(() => { });
    throw error;
  }
});
// Set or change the login of a company (also used for companies created before logins existed).
router.put('/companies/:id/login', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ message: 'Company not found' });
  const company = await Company.findById(req.params.id);
  if (!company) return res.status(404).json({ message: 'Company not found' });
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'Enter a valid email address' });
  if (password && password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters' });
  let client = company.clientUser ? await Client.findById(company.clientUser).select('+password') : null;
  if (!client && !password) return res.status(400).json({ message: 'Set a password (min 8 characters) to create this company login' });
  if (await emailInUse(email, client?._id)) return res.status(409).json({ message: 'That email is already in use' });
  if (client) {
    client.email = email;
    if (password) client.password = await bcrypt.hash(password, 10);
    await client.save();
  } else {
    client = await Client.create({
      name: company.name,
      fullname: company.name,
      contact: 'N/A',
      email,
      password: await bcrypt.hash(password, 10),
      role: 'clients',
      avatar: company.logo,
      profileImage: company.logo,
      companies: [company._id]
    });
    company.clientUser = client._id;
  }
  company.email = email;
  await company.save();
  res.json({ company: companyView(company) });
});
router.delete('/companies/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ message: 'Company not found' });
  const company = await Company.findById(req.params.id);
  if (!company) return res.status(404).json({ message: 'Company not found' });
  await Sme.updateMany({ companies: company._id }, { $pull: { companies: company._id } });
  await Smi.updateMany({ companies: company._id }, { $pull: { companies: company._id } });
  await SopAssignment.deleteMany({ company: company._id });
  await SmiSopAssignment.deleteMany({ company: company._id });
  await Company.deleteOne({ _id: company._id });
  if (company.logoPublicId) {
    await deleteFromCloudinary(company.logoPublicId).catch((error) => {
      console.error('Company logo deletion failed:', error.message);
    });
  }
  res.json({ message: 'Company deleted' });
});
// ---------------- Manage SOPs (assigned to a user) ----------------
// SME SOPs live in SopAssignment (field "user"); SMI SOPs live in SmiSopAssignment (field "smi").
const sopStoreFor = (found) => (found.role === 'smi'
  ? { Model: SmiSopAssignment, field: 'smi' }
  : { Model: SopAssignment, field: 'user' });
// Returns an error message, or null when the body is fine for this user.
const validateSop = (user, { company, type, text, date }) => {
  if (!company || !type || !String(text || '').trim() || !date) {
    return 'Company, SOP type, SOP text and SOP date are required';
  }
  if (!validId(company) || !(user.companies || []).some((id) => String(id) === String(company))) {
    return 'Choose one of the companies assigned to this user';
  }
  if (!SOP_TYPE_VALUES.includes(type)) return 'Choose Daily, Weekly or Monthly';
  if (String(text).trim().length > 5000) return 'SOP text is too long (max 5000 characters)';
  if (!isRealDate(date)) return 'Enter a valid SOP date';
  return null;
};
router.get('/users/:id/sop-assignments', async (req, res) => {
  const found = await findAssignable(req, res);
  if (!found) return;
  const { Model, field } = sopStoreFor(found);
  const filter = { [field]: found.user._id };
  // For an SMI, only the SOPs the admin assigned are managed here (SME-assigned ones belong to that SME).
  if (found.role === 'smi') filter.createdBy = { $ne: null };
  const list = await Model.find(filter).sort({ date: -1, createdAt: -1 }).limit(300);
  res.json({ assignments: list.map(sopView) });
});
router.post('/users/:id/sop-assignments', async (req, res) => {
  const found = await findAssignable(req, res);
  if (!found) return;
  const problem = validateSop(found.user, req.body);
  if (problem) return res.status(400).json({ message: problem });
  const { company, type, text, date } = req.body;
  const { Model, field } = sopStoreFor(found);
  const doc = await Model.create({ [field]: found.user._id, company, type, text, date, createdBy: req.user.id });
  notifyUsers([{ id: found.user._id, role: found.role }], { topic: 'sops', tone: 'info', title: 'New SOP assigned', message: '{actor} assigned you a new SOP.' }, req.user);
  res.status(201).json({ assignment: sopView(doc) });
});
router.put('/users/:id/sop-assignments/:sopId', async (req, res) => {
  const found = await findAssignable(req, res);
  if (!found) return;
  if (!validId(req.params.sopId)) return res.status(404).json({ message: 'SOP not found' });
  const { Model, field } = sopStoreFor(found);
  const filter = { _id: req.params.sopId, [field]: found.user._id };
  if (found.role === 'smi') filter.createdBy = { $ne: null };
  const doc = await Model.findOne(filter);
  if (!doc) return res.status(404).json({ message: 'SOP not found' });
  const problem = validateSop(found.user, req.body);
  if (problem) return res.status(400).json({ message: problem });
  const { company, type, text, date } = req.body;
  Object.assign(doc, { company, type, text, date });
  await doc.save();
  res.json({ assignment: sopView(doc) });
});
router.delete('/users/:id/sop-assignments/:sopId', async (req, res) => {
  const found = await findAssignable(req, res);
  if (!found) return;
  if (!validId(req.params.sopId)) return res.status(404).json({ message: 'SOP not found' });
  const { Model, field } = sopStoreFor(found);
  const filter = { _id: req.params.sopId, [field]: found.user._id };
  if (found.role === 'smi') filter.createdBy = { $ne: null };
  const doc = await Model.findOneAndDelete(filter);
  if (!doc) return res.status(404).json({ message: 'SOP not found' });
  res.json({ message: 'SOP deleted' });
});
// ---------------- MOM approvals ----------------
// The review logic is shared with the reporting manager panel (review/reviewCore.js).
// Every MOM an SME has submitted, newest first.
router.get('/moms', async (req, res) => {
  const list = await Meeting.find({ 'mom.submittedAt': { $exists: true } })
    .sort({ 'mom.submittedAt': -1 })
    .limit(300)
    .populate('company', 'name')
    .populate('user', 'name fullname email');
  res.json({ moms: list.map(momItemView) });
});
router.put('/moms/:id/approve', (req, res) => reviewMom(req, res, 'approve'));
router.put('/moms/:id/send-back', (req, res) => reviewMom(req, res, 'send-back'));
router.put('/moms/:id/reject', (req, res) => reviewMom(req, res, 'reject'));
// ---------------- Creative approvals ----------------
// Every creative an SME has submitted, newest first.
router.get('/creatives', async (req, res) => {
  const list = await Creative.find({})
    .sort({ createdAt: -1 })
    .limit(500)
    .populate('company', 'name')
    .populate('user', 'name fullname email')
    .populate('assignedDesigner', 'name email');
  res.json({ creatives: list.map(creativeItemView) });
});
router.put('/creatives/:id/approve', (req, res) => reviewCreative(req, res, 'approve'));
router.put('/creatives/:id/reject', (req, res) => reviewCreative(req, res, 'reject'));
// ---------------- Dashboard stats (graphs on the admin / operation manager dashboard) ----------------
// Last 6 months of creatives and meetings, creatives per SME and per company, tasks by status / priority, MOM status, team size.
router.get('/dashboard-stats', async (req, res) => {
  try {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('en-IN', { month: 'short' }) };
    });
    const monthIdx = Object.fromEntries(months.map((m, i) => [m.key, i]));
    const [creatives, tasks, meetings, smes, companies, counts] = await Promise.all([
      Creative.find({}).select('user company date status designOutput.status').limit(10000).lean(),
      Task.find({}).select('status priority').limit(10000).lean(),
      Meeting.find({ date: { $gte: `${months[0].key}-01` } }).select('date mom.status').limit(10000).lean(),
      Sme.find({}).select('name fullname email').lean(),
      Company.find({}).select('name').lean(),
      Promise.all([Sme.countDocuments(), Smi.countDocuments(), Des.countDocuments(), ReportingManager.countDocuments(), Client.countDocuments()])
    ]);
    const smeName = Object.fromEntries(smes.map((u) => [String(u._id), u.name || u.fullname || u.email || 'SME']));
    const companyName = Object.fromEntries(companies.map((c) => [String(c._id), c.name]));
    const byMonth = months.map((m) => ({ label: m.label, approved: 0, pending: 0, rejected: 0 }));
    const bySme = {};
    const byCompany = {};
    const totals = { approved: 0, pending: 0, rejected: 0, redo: 0 };
    const bump = (map, id, label, status) => {
      map[id] = map[id] || { label, approved: 0, pending: 0, rejected: 0 };
      map[id][status] += 1;
    };
    for (const c of creatives) {
      if (!(c.status in totals)) continue;
      totals[c.status] += 1;
      if (c.designOutput?.status === 'redo') totals.redo += 1;
      const mi = monthIdx[String(c.date).slice(0, 7)];
      if (mi !== undefined) byMonth[mi][c.status] += 1;
      if (smeName[String(c.user)]) bump(bySme, String(c.user), smeName[String(c.user)], c.status);
      if (companyName[String(c.company)]) bump(byCompany, String(c.company), companyName[String(c.company)], c.status);
    }
    const top = (map) => Object.values(map)
      .sort((a, b) => (b.approved + b.pending + b.rejected) - (a.approved + a.pending + a.rejected))
      .slice(0, 8);
    const taskStatus = { new: 0, 'in-progress': 0, completed: 0 };
    const taskPriority = { Critical: 0, High: 0, Low: 0 };
    for (const t of tasks) {
      if (t.status in taskStatus) taskStatus[t.status] += 1;
      if (t.status !== 'completed' && t.priority in taskPriority) taskPriority[t.priority] += 1; // open work only
    }
    const meetingsByMonth = months.map((m) => ({ label: m.label, value: 0 }));
    const momStatus = { none: 0, pending: 0, approved: 0, sent_back: 0, rejected: 0 };
    for (const m of meetings) {
      const mi = monthIdx[String(m.date).slice(0, 7)];
      if (mi !== undefined) meetingsByMonth[mi].value += 1;
      momStatus[m.mom?.status && m.mom.status in momStatus ? m.mom.status : 'none'] += 1;
    }
    const [sme, smi, des, rm, clients] = counts;
    res.json({
      creativesByMonth: byMonth,
      creativesBySme: top(bySme),
      creativesByCompany: top(byCompany),
      creativeTotals: totals,
      taskStatus,
      taskPriority,
      meetingsByMonth,
      momStatus,
      team: [
        { label: 'SMEs', value: sme },
        { label: 'SMIs', value: smi },
        { label: 'Designers', value: des },
        { label: 'Reporting mgrs', value: rm },
        { label: 'Clients', value: clients }
      ]
    });
  } catch (error) {
    console.error('Admin dashboard stats error:', error);
    res.status(500).json({ message: 'Unable to load dashboard stats' });
  }
});
export default router;
