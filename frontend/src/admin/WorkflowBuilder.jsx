import { useCallback, useEffect, useState } from 'react';
import { Workflow, Plus, Play, Trash2, Pencil, Clock, UserCheck, Bell, ShieldCheck, ArrowDown, History, X } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import { roleName } from '../roleNames';
import { errMsg } from '../sopUtils';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/workflow.css';

const BLANK = {
  name: '',
  graceHours: 0,
  manager: true,
  assignee: false,
  admins: false,
  fallbackToAdmins: true,
  title: 'Task overdue: {task}',
  message: '"{task}" ({company}) was due on {dueDate} and is {daysOverdue} overdue.'
};
const PLACEHOLDERS = ['{task}', '{company}', '{assignee}', '{dueDate}', '{daysOverdue}'];

const fmtDate = (v) => new Date(v).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

const toForm = (rule) => ({
  name: rule.name,
  graceHours: rule.trigger?.graceHours || 0,
  manager: !!rule.notify?.manager,
  assignee: !!rule.notify?.assignee,
  admins: !!rule.notify?.admins,
  fallbackToAdmins: rule.notify?.fallbackToAdmins !== false,
  title: rule.title || BLANK.title,
  message: rule.message || BLANK.message
});

const toBody = (f) => ({
  name: f.name,
  trigger: { type: 'task_overdue', graceHours: Number(f.graceHours) || 0 },
  notify: { manager: f.manager, assignee: f.assignee, admins: f.admins, fallbackToAdmins: f.fallbackToAdmins },
  title: f.title,
  message: f.message
});

const who = (n) => [
  n.manager && 'the reporting manager',
  n.assignee && 'the task owner',
  n.admins && 'admins & operation managers'
].filter(Boolean).join(', ');

/* ---------- the visual rule builder ---------- */
const RuleEditor = ({ editing, onClose, onSaved }) => {
  const [form, setForm] = useState(editing ? toForm(editing) : BLANK);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const anyone = form.manager || form.assignee || form.admins;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (editing) await api.put(`/workflows/rules/${editing._id}`, toBody(form));
      else await api.post('/workflows/rules', toBody(form));
      onSaved();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const Chip = ({ field, icon: Icon, label }) => (
    <button type="button" className={`wf-chip ${form[field] ? 'on' : ''}`} onClick={() => set({ [field]: !form[field] })} aria-pressed={form[field]}>
      <Icon size={15} /> {label}
    </button>
  );

  return (
    <form className="wf-editor" onSubmit={submit}>
      <header className="wf-editor-head">
        <h3>{editing ? 'Edit automation' : 'New automation'}</h3>
        <button type="button" className="wf-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </header>

      <label className="wf-field">
        <span>Name</span>
        <input value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Notify the manager when a task is overdue" required />
      </label>

      <div className="wf-block when">
        <span className="wf-tag">WHEN</span>
        <div className="wf-block-body">
          <div className="wf-fixed"><Clock size={16} /> A task is overdue</div>
          <label className="wf-inline">
            <span>Wait</span>
            <input type="number" min={0} max={720} value={form.graceHours} onChange={(e) => set({ graceHours: e.target.value })} />
            <span>hours after the due day ends</span>
          </label>
        </div>
      </div>

      <div className="wf-arrow"><ArrowDown size={16} /></div>

      <div className="wf-block then">
        <span className="wf-tag">THEN</span>
        <div className="wf-block-body">
          <div className="wf-fixed"><Bell size={16} /> Send a notification to</div>
          <div className="wf-chips">
            <Chip field="manager" icon={UserCheck} label="Reporting manager" />
            <Chip field="assignee" icon={Clock} label="Task owner" />
            <Chip field="admins" icon={ShieldCheck} label="Admins & operation managers" />
          </div>
          {form.manager && (
            <label className="wf-check">
              <input type="checkbox" checked={form.fallbackToAdmins} onChange={(e) => set({ fallbackToAdmins: e.target.checked })} />
              If the task has no reporting manager, notify admins & operation managers instead
            </label>
          )}
        </div>
      </div>

      <label className="wf-field">
        <span>Notification title</span>
        <input value={form.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label className="wf-field">
        <span>Notification message</span>
        <textarea value={form.message} maxLength={300} rows={3} onChange={(e) => set({ message: e.target.value })} />
        <small className="wf-hint">Insert: {PLACEHOLDERS.map((p) => <code key={p}>{p}</code>)}</small>
      </label>

      {error && <p className="error-message" role="alert">{error}</p>}
      <footer className="wf-editor-foot">
        <button type="button" className="dash-btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="dash-btn primary" disabled={busy || !form.name.trim() || !anyone}>
          {busy ? 'Saving…' : editing ? 'Save changes' : 'Create automation'}
        </button>
      </footer>
    </form>
  );
};

/* ---------- page ---------- */
const WorkflowBuilder = () => {
  const { user } = useAuth();
  const [rules, setRules] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState(null); // null = closed, {} = new, rule = edit
  const [busyId, setBusyId] = useState('');
  const [checking, setChecking] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.get('/workflows/rules'), api.get('/workflows/activity')])
      .then(([r, a]) => { setRules(r.data.rules); setRuns(a.data.runs); setError(''); })
      .catch((err) => setError(errMsg(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggle = async (rule) => {
    setBusyId(rule._id);
    try {
      await api.patch(`/workflows/rules/${rule._id}/toggle`, { enabled: !rule.enabled });
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusyId('');
    }
  };

  const remove = async (rule) => {
    if (!window.confirm(`Delete "${rule.name}"? Its activity history is removed too.`)) return;
    setBusyId(rule._id);
    try {
      await api.delete(`/workflows/rules/${rule._id}`);
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusyId('');
    }
  };

  const checkNow = async () => {
    setChecking(true);
    setNotice('');
    setError('');
    try {
      const { data } = await api.post('/workflows/run');
      setNotice(data.fired
        ? `Done: ${data.fired} new overdue ${data.fired === 1 ? 'task' : 'tasks'} triggered a notification.`
        : 'Done: no new overdue tasks to notify about.');
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="dashboard-content scrollable dash-glass wf-page">
      <div className="page-header">
        <div>
          <span className="page-label">{roleName(user?.role).toUpperCase()}</span>
          <h1><Workflow size={22} className="wf-h-icon" /> Workflow Automation Builder</h1>
          <p>Set rules that run on their own. Each rule watches for something and then notifies the right people.</p>
        </div>
        <div className="wf-head-actions">
          <button className="dash-btn" onClick={checkNow} disabled={checking}><Play size={15} /> {checking ? 'Checking…' : 'Check now'}</button>
          <button className="dash-btn primary" onClick={() => setEditor({})}><Plus size={15} /> New automation</button>
        </div>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}
      {notice && <p className="wf-ok" role="status">{notice}</p>}

      {editor && (
        <RuleEditor
          key={editor._id || 'new'}
          editing={editor._id ? editor : null}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); load(); }}
        />
      )}

      <section className="wf-rules">
        {loading && !rules.length && <p className="wf-empty">Loading…</p>}
        {!loading && !rules.length && <p className="wf-empty">No automations yet. Create one to get started.</p>}
        {rules.map((rule) => (
          <article key={rule._id} className={`wf-rule ${rule.enabled ? '' : 'off'}`}>
            <div className="wf-rule-main">
              <h3>{rule.name}</h3>
              <p className="wf-sentence">
                <span className="wf-tag small">WHEN</span> a task is overdue{rule.trigger?.graceHours ? ` for ${rule.trigger.graceHours}h` : ''}
                <span className="wf-tag small">THEN</span> notify {who(rule.notify) || 'nobody'}
              </p>
              <small className="wf-meta">
                Triggered {rule.firedCount || 0} {rule.firedCount === 1 ? 'time' : 'times'}
                {rule.lastRunAt ? ` · last checked ${fmtDate(rule.lastRunAt)}` : ' · not checked yet'}
              </small>
            </div>
            <div className="wf-rule-actions">
              <button
                type="button"
                className={`wf-switch ${rule.enabled ? 'on' : ''}`}
                onClick={() => toggle(rule)}
                disabled={busyId === rule._id}
                role="switch"
                aria-checked={rule.enabled}
                aria-label={rule.enabled ? 'Turn off' : 'Turn on'}
              ><i /></button>
              <button className="wf-icon-btn" onClick={() => setEditor(rule)} aria-label="Edit"><Pencil size={15} /></button>
              <button className="wf-icon-btn danger" onClick={() => remove(rule)} disabled={busyId === rule._id} aria-label="Delete"><Trash2 size={15} /></button>
            </div>
          </article>
        ))}
      </section>

      <section className="wf-activity">
        <h3><History size={16} /> Recent activity</h3>
        {!runs.length ? <p className="wf-empty">Nothing has triggered yet.</p> : (
          <ul>
            {runs.map((r) => (
              <li key={r._id}>
                <div>
                  <b>{r.taskTitle || 'Task'}</b>{r.company ? <span> · {r.company}</span> : null}
                  <small>{r.ruleName}{r.usedFallback ? ' · no reporting manager, sent to admins' : ''}</small>
                </div>
                <div className="wf-run-side">
                  <span>{r.notified} notified</span>
                  <small>{fmtDate(r.createdAt)}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default WorkflowBuilder;
