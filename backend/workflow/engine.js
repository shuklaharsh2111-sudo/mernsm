import Task from '../sme/Tasks.js';
import { notifyUsers, roleRecipients } from '../notifications/notify.js';
import WorkflowRule from './WorkflowRule.js';
import WorkflowRun from './WorkflowRun.js';

const DAY = 24 * 60 * 60 * 1000;
const MAX_TASKS_PER_RUN = 500;

export const DEFAULT_RULE = {
  name: 'Notify the manager when a task is overdue',
  enabled: true,
  trigger: { type: 'task_overdue', graceHours: 0 },
  notify: { manager: true, assignee: false, admins: false, fallbackToAdmins: true }
};

// A task due on the 5th is overdue once the 5th is over (due dates are whole days).
const fmtDay = (d) => new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const fillText = (text, vars) => String(text || '').replace(/\{(task|company|assignee|dueDate|daysOverdue)\}/g, (_, k) => vars[k] ?? '');

const uniq = (list) => {
  const seen = new Set();
  return list.filter((r) => {
    const key = `${r.role}:${r.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// Everyone a rule should tell about one overdue task.
const resolveRecipients = async (rule, task) => {
  const out = [];
  const managers = [];
  if (task.user?.reportingManagerId) managers.push(task.user.reportingManagerId);
  if (task.assignedSmi?.reportingManagerId) managers.push(task.assignedSmi.reportingManagerId);

  if (rule.notify.manager) managers.forEach((id) => out.push({ id, role: 'reporting_manager' }));
  if (rule.notify.assignee) {
    if (task.user?._id) out.push({ id: task.user._id, role: 'sme' });
    if (task.assignedSmi?._id) out.push({ id: task.assignedSmi._id, role: 'smi' });
  }
  if (rule.notify.admins) out.push(...(await roleRecipients(['admin', 'operation_manager'])));

  let usedFallback = false;
  if (rule.notify.manager && !managers.length && rule.notify.fallbackToAdmins) {
    out.push(...(await roleRecipients(['admin', 'operation_manager'])));
    usedFallback = true;
  }
  return { recipients: uniq(out), usedFallback };
};

const runTaskOverdueRule = async (rule, now) => {
  const cutoff = new Date(now.getTime() - DAY - (rule.trigger.graceHours || 0) * 3600000);
  const tasks = await Task.find({ status: { $ne: 'completed' }, dueDate: { $ne: null, $lt: cutoff } })
    .sort({ dueDate: 1 })
    .limit(MAX_TASKS_PER_RUN)
    .populate('company', 'name')
    .populate('user', 'name reportingManagerId')
    .populate('assignedSmi', 'name reportingManagerId')
    .lean();

  let fired = 0;
  for (const task of tasks) {
    const dueKey = new Date(task.dueDate).toISOString().slice(0, 10);
    // claim this (rule, task, due day) first: if another tick/server already did, skip it
    let run;
    try {
      run = await WorkflowRun.create({
        rule: rule._id, ruleName: rule.name, task: task._id, dueKey,
        taskTitle: task.title, company: task.company?.name || ''
      });
    } catch (error) {
      if (error?.code === 11000) continue;
      throw error;
    }

    const { recipients, usedFallback } = await resolveRecipients(rule, task);
    const daysLate = Math.max(1, Math.floor((now.getTime() - new Date(task.dueDate).getTime()) / DAY));
    const vars = {
      task: task.title,
      company: task.company?.name || 'No company',
      assignee: task.assignedSmi?.name || task.user?.name || '',
      dueDate: fmtDay(task.dueDate),
      daysOverdue: plural(daysLate, 'day')
    };
    await notifyUsers(recipients, {
      topic: 'tasks',
      tone: 'warning',
      title: fillText(rule.title, vars),
      message: fillText(rule.message, vars)
    }, null);

    run.notified = recipients.length;
    run.recipients = [...new Set(recipients.map((r) => r.role))];
    run.usedFallback = usedFallback;
    await run.save();
    fired += 1;
  }
  return { checked: tasks.length, fired };
};

const HANDLERS = { task_overdue: runTaskOverdueRule };

let running = false;

/** Run every enabled rule (or just one). Never throws. */
export const runWorkflows = async ({ ruleId } = {}) => {
  if (running) return { skipped: true, checked: 0, fired: 0 };
  running = true;
  const total = { skipped: false, checked: 0, fired: 0 };
  try {
    const now = new Date();
    const rules = await WorkflowRule.find({ enabled: true, ...(ruleId ? { _id: ruleId } : {}) }).lean();
    for (const rule of rules) {
      const handler = HANDLERS[rule.trigger?.type];
      if (!handler) continue;
      try {
        const res = await handler(rule, now);
        total.checked += res.checked;
        total.fired += res.fired;
        await WorkflowRule.updateOne({ _id: rule._id }, { $set: { lastRunAt: now }, $inc: { firedCount: res.fired } });
      } catch (error) {
        console.error(`Workflow "${rule.name}" failed:`, error.message);
      }
    }
  } catch (error) {
    console.error('Workflow run error:', error.message);
  } finally {
    running = false;
  }
  return total;
};

// First start: give the admin the rule they asked for, already switched on.
export const ensureDefaultRule = async () => {
  try {
    if (!(await WorkflowRule.estimatedDocumentCount())) await WorkflowRule.create(DEFAULT_RULE);
  } catch (error) {
    console.error('Default workflow rule error:', error.message);
  }
};

export const startWorkflowScheduler = (everyMinutes = 15) => {
  setTimeout(() => runWorkflows(), 30 * 1000);
  setInterval(() => runWorkflows(), everyMinutes * 60 * 1000);
};
