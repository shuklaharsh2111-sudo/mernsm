import mongoose from 'mongoose';

// One row each time a rule fired for a task. The unique index is what stops the same overdue task
// from notifying the manager again on every scheduler tick.
const workflowRunSchema = new mongoose.Schema({
  rule: { type: mongoose.Schema.Types.ObjectId, ref: 'WorkflowRule', required: true, index: true },
  ruleName: { type: String, default: '' },
  task: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true },
  // the due day this firing was for: if the due date is moved later and missed again, it can fire again
  dueKey: { type: String, required: true },
  taskTitle: { type: String, default: '' },
  company: { type: String, default: '' },
  notified: { type: Number, default: 0 },
  recipients: { type: [String], default: [] },
  usedFallback: { type: Boolean, default: false }
}, { timestamps: true, collection: 'workflow_runs' });

workflowRunSchema.index({ rule: 1, task: 1, dueKey: 1 }, { unique: true });
workflowRunSchema.index({ createdAt: -1 });
// history clears itself after 90 days (a task still overdue after that would notify once more)
workflowRunSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

const WorkflowRun = mongoose.models.WorkflowRun || mongoose.model('WorkflowRun', workflowRunSchema);
export default WorkflowRun;
