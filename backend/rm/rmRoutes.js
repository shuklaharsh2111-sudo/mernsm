import express from 'express';
import { protect } from '../auth.js';
import Sme from '../sme/Sme.js';
import Creative from '../sme/Creative.js';
import Task from '../sme/Tasks.js';
import Meeting from '../meeting/Meeting.js';
import Company from '../company/Company.js';
import Attendance from '../attendance/Attendance.js';
import { getOfficeConfig } from '../attendance/geo.js';
import { getLateAfter } from '../attendance/settings.js';
import { Smi, Des, Hr, ReportingManager } from '../admin/UserModels.js';
import mongoose from 'mongoose';
import { notifyUsers } from '../notifications/notify.js';
import SopAssignment from '../sop/SopAssignment.js';
import SmiSopAssignment from '../sop/SmiSopAssignment.js';
import Candidate from '../hr/Candidate.js';
import { momItemView, creativeItemView, reviewMom, reviewCreative } from '../review/reviewCore.js';

// Reporting manager panel. A reporting manager only ever sees the people who report to them
// (users whose reportingManagerId is this manager) and the work those people submit.
const router = express.Router();
router.use(protect(['reporting_manager']));

export const TEAM_ROLES = [
  { role: 'sme', collection: 'smes', Model: Sme },
  { role: 'smi', collection: 'smis', Model: Smi },
  { role: 'des', collection: 'des', Model: Des },
  { role: 'hr', collection: 'hrs', Model: Hr },
];

const loadTeam = async (managerId) => {
  const groups = await Promise.all(
    TEAM_ROLES.map(async ({ role, collection, Model }) => {
      const docs = await Model.find({ reportingManagerId: managerId }).sort({ name: 1 }).lean();
      return docs.map((u) => ({ ...u, _role: role, _collection: collection }));
    })
  );
  return groups.flat();
};

export const memberView = (u, companyById = {}) => ({
  id: String(u._id),
  name: u.name || u.fullname || u.email,
  email: u.email,
  role: String(u.role || u._role).toUpperCase(),
  collection: u._collection,
  contact: u.contact || '',
  reportingManagerId: u.reportingManagerId ? String(u.reportingManagerId) : '',
  profileImage: u.profileImage || u.avatar || '',
  companies: (u.companies || []).map((id) => companyById[String(id)]).filter(Boolean),
  createdAt: u.createdAt,
});

const smeIdsOf = (team) => team.filter((u) => u._role === 'sme').map((u) => u._id);

// Same shape the admin attendance page expects from /admin/users, but only this manager's team.
router.get('/users', async (req, res) => {
  const team = await loadTeam(req.user.id);
  res.json({ users: team.map((u) => ({ ...memberView(u), companies: (u.companies || []).map(String) })) });
});

// Team members with their companies and what is waiting on the manager.
router.get('/team', async (req, res) => {
  const team = await loadTeam(req.user.id);
  const smeIds = smeIdsOf(team);
  const companyIds = [...new Set(team.flatMap((u) => (u.companies || []).map(String)))];
  const companies = await Company.find({ _id: { $in: companyIds } }).lean();
  const companyById = Object.fromEntries(
    companies.map((c) => [String(c._id), { id: String(c._id), name: c.name, logo: c.logo || '' }])
  );

  const [pendingCreatives, pendingMoms, openTasks] = await Promise.all([
    Creative.aggregate([{ $match: { user: { $in: smeIds }, status: 'pending' } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
    Meeting.aggregate([{ $match: { user: { $in: smeIds }, 'mom.status': 'pending', 'mom.submittedAt': { $exists: true } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
    Task.aggregate([{ $match: { user: { $in: smeIds }, status: { $ne: 'completed' } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
  ]);
  const toMap = (rows) => Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
  const pc = toMap(pendingCreatives);
  const pm = toMap(pendingMoms);
  const ot = toMap(openTasks);

  res.json({
    members: team.map((u) => ({
      ...memberView(u, companyById),
      pendingCreatives: pc[String(u._id)] || 0,
      pendingMoms: pm[String(u._id)] || 0,
      openTasks: ot[String(u._id)] || 0,
    })),
  });
});

// ---------------- Add team members (from any department) ----------------
// Every department (SME, SMI, DES, HR) can be added to this manager's team. A person can only report
// to one manager, so people who already report to somebody else are listed but cannot be taken over
// here (the admin changes that).
router.get('/available-users', async (req, res) => {
  const managers = await ReportingManager.find().select('name fullname email').lean();
  const managerName = Object.fromEntries(managers.map((m) => [String(m._id), m.name || m.fullname || m.email]));
  const groups = await Promise.all(
    TEAM_ROLES.map(async ({ role, collection, Model }) => {
      const docs = await Model.find({ isBanned: { $ne: true } }).sort({ name: 1 }).lean();
      return docs.map((u) => {
        const mgr = u.reportingManagerId ? String(u.reportingManagerId) : '';
        return {
          id: String(u._id),
          name: u.name || u.fullname || u.email,
          email: u.email,
          role: role.toUpperCase(),
          collection,
          contact: u.contact || '',
          profileImage: u.profileImage || u.avatar || '',
          onMyTeam: mgr === String(req.user.id),
          reportsTo: mgr && mgr !== String(req.user.id) ? { id: mgr, name: managerName[mgr] || 'another manager' } : null,
        };
      });
    })
  );
  res.json({ users: groups.flat().filter((u) => !u.onMyTeam) });
});

// body: { members: [{ id, collection }] }
router.post('/team/add', async (req, res) => {
  const members = Array.isArray(req.body.members) ? req.body.members : [];
  if (!members.length) return res.status(400).json({ message: 'Select at least one person to add' });
  if (members.length > 200) return res.status(400).json({ message: 'Too many people selected at once' });

  const added = [];
  const skipped = [];
  for (const m of members) {
    const entry = TEAM_ROLES.find((r) => r.collection === m?.collection);
    if (!entry || !mongoose.isValidObjectId(m?.id)) {
      skipped.push({ id: String(m?.id || ''), reason: 'Invalid person' });
      continue;
    }
    // Only take people nobody manages yet (or who are already ours); never steal from another manager.
    const result = await entry.Model.updateOne(
      {
        _id: m.id,
        isBanned: { $ne: true },
        $or: [{ reportingManagerId: null }, { reportingManagerId: { $exists: false } }],
      },
      { $set: { reportingManagerId: req.user.id } }
    );
    if (result.modifiedCount) added.push({ id: String(m.id), role: entry.role });
    else skipped.push({ id: String(m.id), reason: 'Already reports to someone else or no longer available' });
  }

  if (added.length) {
    notifyUsers(
      added.map((a) => ({ id: a.id, role: a.role })),
      { topic: 'team', tone: 'info', title: 'Added to a team', message: '{actor} added you to their team as your reporting manager.' },
      req.user
    );
  }
  res.status(added.length ? 200 : 409).json({
    added: added.length,
    skipped,
    message: added.length
      ? `${added.length} ${added.length === 1 ? 'person' : 'people'} added to your team`
      : 'Nobody could be added — they may already report to another manager',
  });
});

// ---------------- Work done by one team member ----------------
const RANGES = { week: 7, month: 30, all: null };
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const countBy = (list, fn) => list.reduce((acc, x) => { const k = fn(x); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
const tile = (label, value, tone = '') => ({ label, value, tone });

// Shared by the reporting manager (their own team) and the super admin (every employee).
export const buildMemberWork = async (entry, member, rangeKey) => {
  const range = Object.hasOwn(RANGES, rangeKey) ? rangeKey : 'month';
  const days = RANGES[range];
  const start = days ? new Date(Date.now() - days * 86400000) : null;
  const since = (field) => (start ? { [field]: { $gte: start } } : {});
  const uid = member._id;
  const sections = [];
  const recent = [];
  let taskList = null;
  const taskRow = (t, who) => ({
    id: String(t._id),
    title: t.title,
    company: t.company?.name || '',
    status: t.status,
    priority: t.priority || '',
    taskType: t.taskType || '',
    category: t.category || '',
    dueDate: t.dueDate || null,
    createdAt: t.createdAt,
    startedAt: t.startedAt || null,
    endedAt: t.endedAt || null,
    person: who || '',
  });

  if (entry.role === 'sme') {
    const [creatives, tasks, moms, sops] = await Promise.all([
      Creative.find({ user: uid, ...since('createdAt') }).sort({ createdAt: -1 }).limit(1000).populate('company', 'name').lean(),
      Task.find({ user: uid, ...since('createdAt') }).sort({ createdAt: -1 }).limit(1000).populate('company', 'name').populate('assignedSmi', 'name email').lean(),
      Meeting.find({ user: uid, 'mom.submittedAt': start ? { $gte: start } : { $exists: true } }).sort({ 'mom.submittedAt': -1 }).limit(500).populate('company', 'name').lean(),
      SopAssignment.find({ user: uid }).lean(),
    ]);
    const cs = countBy(creatives, (c) => c.status);
    const ts = countBy(tasks, (t) => t.status);
    const ms = countBy(moms, (m) => m.mom?.status || 'pending');
    const ticks = sops.reduce((n, a) => n + (a.completions || []).filter((c) => !start || new Date(c.at) >= start).length, 0);
    sections.push(
      { title: 'Creatives', stats: [tile('Created', creatives.length), tile('Approved', cs.approved || 0, 'good'), tile('Pending review', cs.pending || 0, 'warn'), tile('Rejected', cs.rejected || 0, 'bad')] },
      { title: 'Tasks', stats: [tile('Total', tasks.length), tile('Completed', ts.completed || 0, 'good'), tile('In progress', ts['in-progress'] || 0, 'warn'), tile('New', ts.new || 0)] },
      { title: 'Meeting MOMs', stats: [tile('Submitted', moms.length), tile('Approved', ms.approved || 0, 'good'), tile('Pending review', ms.pending || 0, 'warn')] },
      { title: 'SOPs', stats: [tile('Assigned SOPs', sops.length), tile('Ticks done', ticks, 'good')] },
    );
    taskList = tasks.slice(0, 200).map((t) => taskRow(t, t.assignedSmi ? `Assigned to ${t.assignedSmi.name || t.assignedSmi.email}` : ''));
    creatives.slice(0, 8).forEach((c) => recent.push({ kind: 'Creative', title: c.contentPillar?.title || 'Creative', sub: c.company?.name || '', status: c.status, at: c.createdAt }));
    tasks.slice(0, 8).forEach((t) => recent.push({ kind: 'Task', title: t.title, sub: t.company?.name || '', status: t.status, at: t.createdAt }));
    moms.slice(0, 5).forEach((m) => recent.push({ kind: 'MOM', title: m.title || 'Meeting MOM', sub: m.company?.name || '', status: m.mom?.status || 'pending', at: m.mom?.submittedAt }));
  } else if (entry.role === 'smi') {
    const [tasks, sops] = await Promise.all([
      Task.find({ assignedSmi: uid, ...since('createdAt') }).sort({ createdAt: -1 }).limit(1000).populate('company', 'name').populate('user', 'name email').lean(),
      SmiSopAssignment.find({ smi: uid }).lean(),
    ]);
    const ts = countBy(tasks, (t) => t.status);
    const ticks = sops.reduce((n, a) => n + (a.completions || []).filter((c) => !start || new Date(c.at) >= start).length, 0);
    sections.push(
      { title: 'Tasks', stats: [tile('Assigned', tasks.length), tile('Completed', ts.completed || 0, 'good'), tile('In progress', ts['in-progress'] || 0, 'warn'), tile('New', ts.new || 0)] },
      { title: 'SOPs', stats: [tile('Assigned SOPs', sops.length), tile('Ticks done', ticks, 'good')] },
    );
    taskList = tasks.slice(0, 200).map((t) => taskRow(t, t.user ? `From ${t.user.name || t.user.email}` : ''));
    tasks.slice(0, 10).forEach((t) => recent.push({ kind: 'Task', title: t.title, sub: t.company?.name || '', status: t.status, at: t.createdAt }));
  } else if (entry.role === 'des') {
    const filter = { assignedDesigner: uid };
    if (start) filter.$or = [{ assignedAt: { $gte: start } }, { 'designOutput.uploadedAt': { $gte: start } }];
    const list = await Creative.find(filter).sort({ assignedAt: -1 }).limit(1000).populate('company', 'name').lean();
    const delivered = list.filter((c) => c.designOutput);
    const os = countBy(delivered, (c) => c.designOutput.status);
    sections.push({
      title: 'Design work',
      stats: [
        tile('Assigned', list.length),
        tile('Delivered', delivered.length),
        tile('Approved', os.approved || 0, 'good'),
        tile('Awaiting review', os.submitted || 0, 'warn'),
        tile('Redo requested', os.redo || 0, 'bad'),
        tile('Not delivered yet', list.length - delivered.length),
      ],
    });
    list.slice(0, 10).forEach((c) => recent.push({
      kind: 'Design', title: c.contentPillar?.title || 'Creative', sub: c.company?.name || '',
      status: c.designOutput ? c.designOutput.status : 'assigned', at: c.designOutput?.uploadedAt || c.assignedAt,
    }));
  } else if (entry.role === 'hr') {
    const list = await Candidate.find({ createdBy: uid, ...since('createdAt') }).sort({ createdAt: -1 }).limit(2000).lean();
    sections.push({
      title: 'Recruitment',
      stats: [
        tile('Candidates added', list.length),
        tile('Shortlisted', list.filter((c) => c.shortlisted).length, 'good'),
        tile('Calls done', list.filter((c) => c.callDone).length),
        tile('Interviews scheduled', list.filter((c) => c.interviewAt).length, 'warn'),
        tile('Selected', list.filter((c) => c.interviewStatus === 'Selected').length, 'good'),
      ],
    });
    list.slice(0, 10).forEach((c) => recent.push({
      kind: 'Candidate', title: c.name, sub: c.position || '',
      status: c.interviewStatus || c.remarkStatus || (c.shortlisted ? 'Shortlisted' : 'Added'), at: c.createdAt,
    }));
  }

  // attendance for everyone
  const sessions = await Attendance.find({ userId: uid, ...since('loginAt') }).sort({ loginAt: -1 }).limit(2000).lean();
  const hours = sessions.reduce((ms, a) => (a.logoutAt ? ms + (new Date(a.logoutAt) - new Date(a.loginAt)) : ms), 0) / 3600000;
  sections.push({
    title: 'Attendance',
    stats: [
      tile('Days present', new Set(sessions.map((a) => dayKey(a.loginAt))).size, 'good'),
      tile('Logins', sessions.length),
      tile('Hours logged', Math.round(hours * 10) / 10),
      tile('Last login', sessions[0] ? new Date(sessions[0].loginAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' }) : '—'),
    ],
  });

  recent.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0));
  return {
    member: memberView({ ...member, _role: entry.role, _collection: entry.collection }),
    range,
    sections,
    tasks: taskList,
    recent: recent.slice(0, 12),
  };
};

router.get('/team/:collection/:id/work', async (req, res) => {
  const entry = TEAM_ROLES.find((r) => r.collection === req.params.collection);
  if (!entry || !mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid team member' });
  const member = await entry.Model.findOne({ _id: req.params.id, reportingManagerId: req.user.id }).lean();
  if (!member) return res.status(404).json({ message: 'That person does not report to you' });
  res.json(await buildMemberWork(entry, member, req.query.range));
});

// Numbers for the dashboard.
router.get('/overview', async (req, res) => {
  const team = await loadTeam(req.user.id);
  const smeIds = smeIdsOf(team);
  const companyIds = new Set(team.flatMap((u) => (u.companies || []).map(String)));

  const [creativeRows, momRows, taskRows, recentCreatives, recentMoms] = await Promise.all([
    Creative.aggregate([{ $match: { user: { $in: smeIds } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Meeting.aggregate([{ $match: { user: { $in: smeIds }, 'mom.submittedAt': { $exists: true } } }, { $group: { _id: '$mom.status', n: { $sum: 1 } } }]),
    Task.aggregate([{ $match: { user: { $in: smeIds } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Creative.find({ user: { $in: smeIds }, status: 'pending' }).sort({ createdAt: 1 }).limit(5)
      .populate('company', 'name').populate('user', 'name fullname email').populate('assignedDesigner', 'name email'),
    Meeting.find({ user: { $in: smeIds }, 'mom.status': 'pending', 'mom.submittedAt': { $exists: true } })
      .sort({ 'mom.submittedAt': 1 }).limit(5)
      .populate('company', 'name').populate('user', 'name fullname email'),
  ]);
  // chart data: last 6 months, status totals and the busiest teammates (same shapes as /admin/dashboard-stats)
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('en-IN', { month: 'short' }) };
  });
  const monthIdx = Object.fromEntries(months.map((m, i) => [m.key, i]));
  const creativeDocs = smeIds.length
    ? await Creative.find({ user: { $in: smeIds } }).select('user date status designOutput.status').limit(10000).lean()
    : [];
  const smeName = Object.fromEntries(team.filter((u) => u._role === 'sme').map((u) => [String(u._id), u.name || u.fullname || u.email || 'SME']));
  const creativesByMonth = months.map((m) => ({ label: m.label, approved: 0, pending: 0, rejected: 0 }));
  const bySme = {};
  const creativeTotals = { approved: 0, pending: 0, rejected: 0, redo: 0 };
  for (const c of creativeDocs) {
    if (!(c.status in creativeTotals)) continue;
    creativeTotals[c.status] += 1;
    if (c.designOutput?.status === 'redo') creativeTotals.redo += 1;
    const mi = monthIdx[String(c.date).slice(0, 7)];
    if (mi !== undefined) creativesByMonth[mi][c.status] += 1;
    const id = String(c.user);
    if (smeName[id]) {
      bySme[id] = bySme[id] || { label: smeName[id], approved: 0, pending: 0, rejected: 0 };
      bySme[id][c.status] += 1;
    }
  }
  const creativesBySme = Object.values(bySme)
    .sort((a, b) => (b.approved + b.pending + b.rejected) - (a.approved + a.pending + a.rejected))
    .slice(0, 5);

  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const cr = toMap(creativeRows);
  const mm = toMap(momRows);
  const tk = toMap(taskRows);
  const creativeTotal = Object.values(cr).reduce((a, b) => a + b, 0);

  res.json({
    counts: {
      team: team.length,
      smes: smeIds.length,
      companies: companyIds.size,
      creativesPending: cr.pending || 0,
      creativesApproved: cr.approved || 0,
      creativesRejected: cr.rejected || 0,
      creativesTotal: creativeTotal,
      momsPending: mm.pending || 0,
      momsApproved: mm.approved || 0,
      tasksNew: tk.new || 0,
      tasksInProgress: tk['in-progress'] || 0,
      tasksCompleted: tk.completed || 0,
    },
    team: team.map((u) => ({
      id: String(u._id),
      name: u.name || u.fullname || u.email,
      email: u.email,
      role: String(u.role || u._role).toUpperCase(),
      profileImage: u.profileImage || u.avatar || '',
    })),
    charts: { creativesByMonth, creativeTotals, creativesBySme },
    pendingCreatives: recentCreatives.map(creativeItemView),
    pendingMoms: recentMoms.map(momItemView),
  });
});

// ---------------- Creative approvals (only the team's SMEs) ----------------
router.get('/creatives', async (req, res) => {
  const smeIds = smeIdsOf(await loadTeam(req.user.id));
  const list = await Creative.find({ user: { $in: smeIds } })
    .sort({ createdAt: -1 })
    .limit(500)
    .populate('company', 'name')
    .populate('user', 'name fullname email')
    .populate('assignedDesigner', 'name email');
  res.json({ creatives: list.map(creativeItemView) });
});
const creativeScope = async (req) => ({ user: { $in: smeIdsOf(await loadTeam(req.user.id)) } });
router.put('/creatives/:id/approve', async (req, res) => reviewCreative(req, res, 'approve', await creativeScope(req)));
router.put('/creatives/:id/reject', async (req, res) => reviewCreative(req, res, 'reject', await creativeScope(req)));

// ---------------- MOM approvals (only the team's SMEs) ----------------
router.get('/moms', async (req, res) => {
  const smeIds = smeIdsOf(await loadTeam(req.user.id));
  const list = await Meeting.find({ user: { $in: smeIds }, 'mom.submittedAt': { $exists: true } })
    .sort({ 'mom.submittedAt': -1 })
    .limit(300)
    .populate('company', 'name')
    .populate('user', 'name fullname email');
  res.json({ moms: list.map(momItemView) });
});
router.put('/moms/:id/approve', async (req, res) => reviewMom(req, res, 'approve', await creativeScope(req)));
router.put('/moms/:id/send-back', async (req, res) => reviewMom(req, res, 'send-back', await creativeScope(req)));
router.put('/moms/:id/reject', async (req, res) => reviewMom(req, res, 'reject', await creativeScope(req)));

// ---------------- Attendance (the team, plus the manager's own sessions) ----------------
router.get('/attendance', async (req, res) => {
  const team = await loadTeam(req.user.id);
  const allowed = team.map((u) => String(u._id));
  const filter = {};
  if (req.query.userId) {
    if (!allowed.includes(String(req.query.userId))) {
      return res.status(403).json({ message: 'That person does not report to you' });
    }
    filter.userId = req.query.userId;
  } else {
    filter.userId = { $in: allowed };
  }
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
      accuracy: r.loginLocation?.accuracy ?? null,
    })),
  });
});

export default router;
