import mongoose from 'mongoose';

// One automation: WHEN <trigger> THEN <notify these people>.
const workflowRuleSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  enabled: { type: Boolean, default: true, index: true },
  trigger: {
    type: { type: String, enum: ['task_overdue'], default: 'task_overdue' },
    // wait this many hours after the due day has ended before it counts as overdue (0 = right away)
    graceHours: { type: Number, default: 0, min: 0, max: 720 }
  },
  // who gets told: the task owner's reporting manager (and the assigned SMI's), the people doing the task, or admins
  notify: {
    manager: { type: Boolean, default: true },
    assignee: { type: Boolean, default: false },
    admins: { type: Boolean, default: false },
    // if the task has no reporting manager anywhere, tell admins + operation managers instead of nobody
    fallbackToAdmins: { type: Boolean, default: true }
  },
  // placeholders: {task} {company} {assignee} {dueDate} {daysOverdue}
  title: { type: String, trim: true, maxlength: 120, default: 'Task overdue: {task}' },
  message: { type: String, trim: true, maxlength: 300, default: '"{task}" ({company}) was due on {dueDate} and is {daysOverdue} overdue.' },
  createdBy: {
    id: { type: mongoose.Schema.Types.ObjectId, default: null },
    role: { type: String, default: '' }
  },
  lastRunAt: { type: Date, default: null },
  firedCount: { type: Number, default: 0 }
}, { timestamps: true, collection: 'workflow_rules' });

const WorkflowRule = mongoose.models.WorkflowRule || mongoose.model('WorkflowRule', workflowRuleSchema);
export default WorkflowRule;
