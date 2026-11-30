import express from 'express';
import mongoose from 'mongoose';
import { protect } from '../auth.js';
import WorkflowRule from './WorkflowRule.js';
import WorkflowRun from './WorkflowRun.js';
import { runWorkflows } from './engine.js';

const router = express.Router();
// admins (incl. super admin) and operation managers build automations
router.use(protect(['admin', 'operation_manager']));

const validId = (id) => mongoose.isValidObjectId(id);

// Turn the request body into a safe rule document (or an error message).
const parseRule = (body) => {
  const name = String(body.name || '').trim();
  if (!name) return { error: 'Give the automation a name' };
  if (name.length > 80) return { error: 'Name must be 80 characters or fewer' };

  const type = body.trigger?.type || 'task_overdue';
  if (type !== 'task_overdue') return { error: 'Unknown trigger' };
  const graceHours = Number(body.trigger?.graceHours ?? 0);
  if (!Number.isFinite(graceHours) || graceHours < 0 || graceHours > 720) {
    return { error: 'Wait time must be between 0 and 720 hours' };
  }

  const notify = {
    manager: !!body.notify?.manager,
    assignee: !!body.notify?.assignee,
    admins: !!body.notify?.admins,
    fallbackToAdmins: body.notify?.fallbackToAdmins !== false
  };
  if (!notify.manager && !notify.assignee && !notify.admins) return { error: 'Choose at least one person to notify' };

  const title = String(body.title || '').trim().slice(0, 120);
  const message = String(body.message || '').trim().slice(0, 300);

  return {
    value: {
      name,
      trigger: { type, graceHours: Math.floor(graceHours) },
      notify,
      ...(title ? { title } : {}),
      ...(message ? { message } : {})
    }
  };
};

router.get('/rules', async (req, res) => {
  try {
    const rules = await WorkflowRule.find().sort({ createdAt: 1 }).lean();
    res.json({ rules });
  } catch (error) {
    console.error('List workflows error:', error);
    res.status(500).json({ message: 'Unable to load automations' });
  }
});

router.post('/rules', async (req, res) => {
  try {
    const { value, error } = parseRule(req.body);
    if (error) return res.status(400).json({ message: error });
    const rule = await WorkflowRule.create({ ...value, enabled: req.body.enabled !== false, createdBy: { id: req.user.id, role: req.user.role } });
    res.status(201).json({ rule });
  } catch (error) {
    console.error('Create workflow error:', error);
    res.status(500).json({ message: 'Unable to create the automation' });
  }
});

router.put('/rules/:id', async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid automation' });
    const { value, error } = parseRule(req.body);
    if (error) return res.status(400).json({ message: error });
    const rule = await WorkflowRule.findByIdAndUpdate(req.params.id, { $set: value }, { new: true, runValidators: true }).lean();
    if (!rule) return res.status(404).json({ message: 'Automation not found' });
    res.json({ rule });
  } catch (error) {
    console.error('Update workflow error:', error);
    res.status(500).json({ message: 'Unable to update the automation' });
  }
});

router.patch('/rules/:id/toggle', async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid automation' });
    const rule = await WorkflowRule.findById(req.params.id);
    if (!rule) return res.status(404).json({ message: 'Automation not found' });
    rule.enabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !rule.enabled;
    await rule.save();
    res.json({ rule });
  } catch (error) {
    console.error('Toggle workflow error:', error);
    res.status(500).json({ message: 'Unable to update the automation' });
  }
});

router.delete('/rules/:id', async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid automation' });
    const rule = await WorkflowRule.findByIdAndDelete(req.params.id);
    if (!rule) return res.status(404).json({ message: 'Automation not found' });
    await WorkflowRun.deleteMany({ rule: rule._id });
    res.json({ message: 'Automation deleted' });
  } catch (error) {
    console.error('Delete workflow error:', error);
    res.status(500).json({ message: 'Unable to delete the automation' });
  }
});

// "Run now": check every enabled automation straight away instead of waiting for the next scheduled check.
router.post('/run', async (req, res) => {
  const result = await runWorkflows();
  if (result.skipped) return res.status(409).json({ message: 'A check is already running. Try again in a moment.' });
  res.json(result);
});

router.get('/activity', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
    const runs = await WorkflowRun.find().sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ runs });
  } catch (error) {
    console.error('Workflow activity error:', error);
    res.status(500).json({ message: 'Unable to load activity' });
  }
});

export default router;
