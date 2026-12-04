import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { roleModels } from './admin/UserModels.js';
import Attendance from './attendance/Attendance.js';
import { checkLocation } from './attendance/geo.js';
const router = express.Router();
const IMPERSONATION_COOKIE = 'impersonation';
const IMPERSONATION_MAX_AGE = 2 * 60 * 60 * 1000;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/'
};
const impersonationCookieOptions = {
  ...cookieOptions,
  maxAge: IMPERSONATION_MAX_AGE
};
const clearImpersonationCookie = (res) => {
  res.clearCookie(IMPERSONATION_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  });
};
const createToken = (user, role, sessionId) => jwt.sign(
  { id: user._id.toString(), role, sid: sessionId },
  process.env.JWT_SECRET,
  { expiresIn: '7d' }
);
const bannedPayload = (user) => ({
  code: 'ACCOUNT_BANNED',
  message: user.banReason
    ? `Your account has been banned. Message from admin: ${user.banReason}`
    : 'Your account has been banned. Please contact your admin.',
  reason: user.banReason || ''
});
// The person this user reports to (shown in the sidebar). Stored as reportingManagerId on every
// team account; the id points at a reporting manager (or, for older data, an admin).
const resolveReportingManager = async (account) => {
  if (!account?.reportingManagerId) return null;
  try {
    const found = (await roleModels.reporting_manager.findById(account.reportingManagerId).select('name fullname email').lean())
      || (await roleModels.admin.findById(account.reportingManagerId).select('name fullname email').lean());
    if (!found) return null;
    return { id: String(found._id), name: found.name || found.fullname || found.email, email: found.email || '' };
  } catch {
    return null;
  }
};
const getUserDetails = (user, role, reportingManager = null) => ({
  id: String(user._id),
  name: user.name || user.fullname || user.email,
  email: user.email,
  avatar: user.avatar || user.profileImage || '',
  role: role.toLowerCase(),
  isSuperAdmin: role === 'admin' && !!user.isSuperAdmin,
  reportingManager
});
const getAuthenticatedIdentity = async (req) => {
  const token = req.cookies?.token;
  if (!token) throw new Error('Authentication required');
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const BaseModel = roleModels[decoded.role];
  if (!BaseModel) throw new Error('Invalid role');
  const baseAccount = await BaseModel.findById(decoded.id).lean();
  if (!baseAccount) throw new Error('Account not found');
  if (baseAccount.isBanned) {
    const error = new Error('ACCOUNT_BANNED');
    error.payload = bannedPayload(baseAccount);
    throw error;
  }
  const baseUser = {
    ...decoded,
    id: String(baseAccount._id),
    name: baseAccount.name || baseAccount.fullname || baseAccount.email,
    email: baseAccount.email,
    isSuperAdmin: decoded.role === 'admin' && !!baseAccount.isSuperAdmin
  };
  const impersonationToken = req.cookies?.[IMPERSONATION_COOKIE];
  if (!impersonationToken) return { user: baseUser, impersonator: null };
  const impersonation = jwt.verify(impersonationToken, process.env.JWT_SECRET);
  if (
    impersonation.type !== 'impersonation' ||
    decoded.role !== 'admin' ||
    !baseUser.isSuperAdmin ||
    String(impersonation.actorId) !== String(baseAccount._id)
  ) {
    throw new Error('Invalid impersonation session');
  }
  const targetRole = String(impersonation.targetRole || '').toLowerCase();
  const TargetModel = roleModels[targetRole];
  if (!TargetModel || targetRole === 'admin') {
    throw new Error('Invalid impersonation target');
  }
  const target = await TargetModel.findById(impersonation.targetId).lean();
  if (!target) throw new Error('Impersonated account not found');
  if (target.isBanned) {
    const error = new Error('ACCOUNT_BANNED');
    error.payload = bannedPayload(target);
    throw error;
  }
  return {
    user: {
      id: String(target._id),
      role: targetRole,
      name: target.name || target.fullname || target.email,
      email: target.email,
      isSuperAdmin: false,
      isImpersonating: true
    },
    impersonator: {
      id: String(baseAccount._id),
      name: baseAccount.name || baseAccount.fullname || baseAccount.email,
      email: baseAccount.email
    }
  };
};
// LOGIN
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }
    let user = null;
    let role = '';
    for (const [roleName, Model] of Object.entries(roleModels)) {
      user = await Model.findOne({ email }).select('+password');
      if (user) {
        role = roleName;
        break;
      }
    }
    if (!user) return res.status(401).json({ message: 'Invalid email or password' });
    if (!user.password) return res.status(401).json({ message: 'Account password is not configured' });
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) return res.status(401).json({ message: 'Invalid email or password' });
    if (user.isBanned) return res.status(403).json(bannedPayload(user));
    const geo = checkLocation(role, req.body);
    if (!geo.ok) {
      return res.status(geo.status).json({ message: geo.message, code: geo.code });
    }
    const sessionId = crypto.randomUUID();
    await Attendance.create({
      userId: user._id,
      role,
      name: user.name || user.fullname || user.email,
      email: user.email,
      sessionId,
      loginAt: new Date(),
      loginLocation: geo.location,
      ipAddress: req.ip
    });
    const token = createToken(user, role, sessionId);
    res.cookie('token', token, cookieOptions);
    clearImpersonationCookie(res);
    return res.status(200).json({
      message: 'Login successful',
      user: getUserDetails(user, role, await resolveReportingManager(user))
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({ message: 'Server error during login' });
  }
});
// AUTHENTICATED USER
router.get('/me', async (req, res) => {
  try {
    const { user, impersonator } = await getAuthenticatedIdentity(req);
    const Model = roleModels[user.role];
    const account = await Model.findById(user.id).lean();
    return res.json({
      user: getUserDetails(account, user.role, await resolveReportingManager(account)),
      isImpersonating: !!impersonator,
      impersonator
    });
  } catch (error) {
    if (error.message === 'ACCOUNT_BANNED') {
      return res.status(403).json(error.payload);
    }
    return res.status(401).json({ message: 'Session expired or invalid' });
  }
});
// STOP IMPERSONATION - original superadmin cookie remains untouched
router.post('/impersonation/stop', async (req, res) => {
  try {
    const token = req.cookies?.token;
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.role !== 'admin') {
      return res.status(403).json({ message: 'Only the original admin can restore this session' });
    }
    const AdminModel = roleModels.admin;
    const admin = await AdminModel.findById(decoded.id).lean();
    if (!admin || admin.isBanned || !admin.isSuperAdmin) {
      clearImpersonationCookie(res);
      return res.status(403).json({ message: 'Super admin access is no longer available' });
    }
    clearImpersonationCookie(res);
    console.info(`[IMPERSONATION END] actor=${decoded.id} at=${new Date().toISOString()}`);
    return res.json({ message: 'Returned to Super Admin account' });
  } catch {
    clearImpersonationCookie(res);
    return res.status(401).json({ message: 'Original Super Admin session is invalid' });
  }
});
// LOGOUT
router.post('/logout', async (req, res) => {
  try {
    const token = req.cookies?.token;
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded.sid) {
        await Attendance.updateOne(
          { sessionId: decoded.sid, logoutAt: null },
          { $set: { logoutAt: new Date() } }
        );
      }
    }
  } catch {}
  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  });
  clearImpersonationCookie(res);
  return res.json({ message: 'Logged out successfully' });
});
// ROLE PROTECTION
export const protect = (allowedRoles = []) => {
  return async (req, res, next) => {
    try {
      const { user, impersonator } = await getAuthenticatedIdentity(req);
      if (allowedRoles.length && !allowedRoles.includes(user.role)) {
        return res.status(403).json({ message: 'Access denied' });
      }
      req.user = {
        ...user,
        isImpersonating: !!impersonator,
        impersonator
      };
      next();
    } catch (error) {
      if (error.message === 'ACCOUNT_BANNED') {
        return res.status(403).json(error.payload);
      }
      return res.status(401).json({ message: 'Invalid or expired session' });
    }
  };
};
export default router;
