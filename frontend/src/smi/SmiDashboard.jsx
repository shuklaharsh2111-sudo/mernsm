import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, ListTodo, Play, RefreshCw, ArrowRight } from 'lucide-react';
import api from '../api';
import { SOP_TYPES, errMsg, todayStr, typeLabel } from '../sopUtils';
import TaskManager from '../components/TaskManager';
import SmiSopPanel from '../components/SmiSopPanel';
import { CompanyBadge } from '../components/CompanyBadge';
import { C, Empty, Legend, Donut, Rows } from '../components/DashCharts';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/admindash.css';

/* SMI dashboard. The "Overview" tab is one screen: KPI strip -> three charts -> SOPs to tick, tasks, companies.
   The full SOP list and the full task manager are the other two tabs, so nothing was removed.
   Layout classes (admin-dash, ad-*) are shared with the admin dashboard (styles/admindash.css). */

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'sops', label: 'My SOPs' },
  { id: 'tasks', label: 'Tasks' }
];

const sopParts = [
  { key: 'done', label: 'Done', color: C.done },
  { key: 'todo', label: 'To do', color: C.pending }
];
const taskParts = [
  { key: 'new', label: 'New', color: C.neu },
  { key: 'progress', label: 'In progress', color: C.prog },
  { key: 'completed', label: 'Completed', color: C.done }
];
const PRIORITY_RANK = { Critical: 0, High: 1, Low: 2 };
const isDone = (a) => a.done || a.completedBySme;

const SmiDashboard = () => {
  const [tab, setTab] = useState('overview');
  const [companies, setCompanies] = useState(null);
  const [assigned, setAssigned] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const [savingIds, setSavingIds] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // the overview loads its numbers; reload when coming back from the SOP / Tasks tabs so they are fresh
  useEffect(() => {
    if (tab !== 'overview') return undefined;
    let cancelled = false;
    setRefreshing(true);
    Promise.allSettled([
      api.get('/smi/companies', { params: { today: todayStr() } }),
      api.get('/smi/sop-assignments', { params: { today: todayStr() } }),
      api.get('/smi/tasks')
    ]).then(([c, s, t]) => {
      if (cancelled) return;
      setCompanies(c.status === 'fulfilled' ? c.value.data.companies || [] : []);
      setAssigned(s.status === 'fulfilled' ? s.value.data.assignments || [] : []);
      setTasks(t.status === 'fulfilled' ? t.value.data.tasks || [] : []);
      const failed = [c, s, t].find((r) => r.status === 'rejected');
      setError(failed ? errMsg(failed.reason) : '');
      setRefreshing(false);
    });
    return () => { cancelled = true; };
  }, [tab, reloadKey]);

  const loading = assigned === null || tasks === null;
  const sops = useMemo(() => assigned || [], [assigned]);
  const taskList = useMemo(() => tasks || [], [tasks]);

  const activeSops = useMemo(() => sops.filter((a) => a.active), [sops]);
  const sopDone = activeSops.filter(isDone).length;
  const sopTodo = activeSops.length - sopDone;
  const sopPct = activeSops.length ? Math.round((sopDone / activeSops.length) * 100) : 0;

  const tNew = taskList.filter((t) => t.status === 'new').length;
  const tProg = taskList.filter((t) => t.status === 'in-progress').length;
  const tDone = taskList.filter((t) => t.status === 'completed').length;
  const taskPct = taskList.length ? Math.round((tDone / taskList.length) * 100) : 0;

  const sopRows = SOP_TYPES.map((t) => {
    const of = activeSops.filter((a) => a.type === t.value);
    const done = of.filter(isDone).length;
    return { label: t.label, done, todo: of.length - done };
  });
  const companyRows = useMemo(() => {
    const map = new Map();
    taskList.forEach((t) => {
      const name = t.company?.name || 'Company';
      if (!map.has(name)) map.set(name, { label: name, new: 0, progress: 0, completed: 0 });
      map.get(name)[t.status === 'in-progress' ? 'progress' : t.status === 'completed' ? 'completed' : 'new'] += 1;
    });
    return [...map.values()].sort((a, b) => (b.new + b.progress + b.completed) - (a.new + a.progress + a.completed)).slice(0, 5);
  }, [taskList]);

  // SOPs I can tick right now, and the tasks still open (in progress first, then by priority)
  const toTick = activeSops.filter((a) => !isDone(a));
  const openTasks = useMemo(
    () => taskList
      .filter((t) => t.status !== 'completed')
      .sort((a, b) => (a.status === b.status ? (PRIORITY_RANK[a.priority] ?? 3) - (PRIORITY_RANK[b.priority] ?? 3) : a.status === 'in-progress' ? -1 : 1)),
    [taskList]
  );

  const toggleTick = async (a) => {
    if (savingIds.includes(a.id) || a.completedBySme) return;
    const want = !a.done;
    setError('');
    setSavingIds((ids) => [...ids, a.id]);
    setAssigned((list) => list.map((x) => (x.id === a.id ? { ...x, done: want } : x)));
    try {
      const res = await api.put('/smi/sop-assignments/completions', { today: todayStr(), changes: [{ id: a.id, done: want }] });
      setAssigned(res.data.assignments);
    } catch (err) {
      setAssigned((list) => list.map((x) => (x.id === a.id ? { ...x, done: !want } : x)));
      setError(errMsg(err));
    } finally {
      setSavingIds((ids) => ids.filter((id) => id !== a.id));
    }
  };

  const val = (n) => (loading ? '–' : n);
  const kpiBtn = { textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer' };

  return (
    <div className="dashboard-content dash-glass admin-dash">
      <div className="ad-topbar">
        <div className="ad-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'overview' && (
          <button type="button" className="ad-link" onClick={reload} disabled={refreshing} title="Refresh">
            <RefreshCw size={13} /> {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </div>

      {tab === 'sops' && <div className="ad-scroll"><SmiSopPanel onChange={reload} /></div>}
      {tab === 'tasks' && <div className="ad-scroll"><TaskManager role="smi" onChange={reload} /></div>}

      {tab === 'overview' && (
        <>
          {error && <p className="error-message" role="alert">{error}</p>}

          {/* KPI strip */}
          <div className="kpi-grid">
            <button type="button" className="kpi-card amber" style={kpiBtn} onClick={() => setTab('sops')}>
              <div className="kpi-top"><span className="kpi-label">SOPs to do</span><span className="kpi-icon"><ClipboardList size={17} /></span></div>
              <strong className="kpi-value">{val(sopTodo)}</strong>
              <span className="kpi-sub">Waiting to be ticked</span>
            </button>
            <button type="button" className="kpi-card green" style={kpiBtn} onClick={() => setTab('sops')}>
              <div className="kpi-top"><span className="kpi-label">SOPs done</span><span className="kpi-icon"><CheckCircle2 size={17} /></span></div>
              <strong className="kpi-value">{loading ? '–' : `${sopPct}%`}</strong>
              <div className="kpi-bar"><i style={{ width: `${sopPct}%` }} /></div>
            </button>
            <button type="button" className="kpi-card" style={kpiBtn} onClick={() => setTab('tasks')}>
              <div className="kpi-top"><span className="kpi-label">New tasks</span><span className="kpi-icon"><ListTodo size={17} /></span></div>
              <strong className="kpi-value">{val(tNew)}</strong>
              <span className="kpi-sub">Not started yet</span>
            </button>
            <button type="button" className="kpi-card red" style={kpiBtn} onClick={() => setTab('tasks')}>
              <div className="kpi-top"><span className="kpi-label">In progress</span><span className="kpi-icon"><Play size={17} /></span></div>
              <strong className="kpi-value">{val(tProg)}</strong>
              <span className="kpi-sub">Being worked on</span>
            </button>
            <button type="button" className="kpi-card green" style={kpiBtn} onClick={() => setTab('tasks')}>
              <div className="kpi-top"><span className="kpi-label">Completed</span><span className="kpi-icon"><CheckCircle2 size={17} /></span></div>
              <strong className="kpi-value">{val(tDone)}</strong>
              <span className="kpi-sub">Tasks finished</span>
            </button>
          </div>

          {/* graphs + bar data */}
          <div className="ad-analytics">
            <div className="ad-grid">
              <div className="glass-panel sc-card">
                <h3>SOPs by type</h3>
                <p className="sc-sub">Done vs to do in the current period</p>
                {loading || activeSops.length === 0 ? <Empty text={loading ? 'Loading…' : 'No SOPs yet'} /> : (
                  <>
                    <Rows rows={sopRows} parts={sopParts} />
                    <Legend items={sopParts.map((p) => ({ label: p.label, color: p.color }))} />
                  </>
                )}
              </div>

              <div className="glass-panel sc-card">
                <h3>Task status</h3>
                <p className="sc-sub">All tasks assigned to me</p>
                {loading || taskList.length === 0 ? <Empty text={loading ? 'Loading…' : 'No tasks yet'} /> : (
                  <div className="sc-donut-row">
                    <Donut
                      slices={taskParts.map((p) => ({ label: p.label, color: p.color, value: { new: tNew, progress: tProg, completed: tDone }[p.key] }))}
                      center={`${taskPct}%`}
                      sub="completed"
                    />
                    <Legend items={taskParts.map((p) => ({ label: p.label, color: p.color, value: { new: tNew, progress: tProg, completed: tDone }[p.key] }))} />
                  </div>
                )}
              </div>

              <div className="glass-panel sc-card">
                <h3>Tasks per company</h3>
                <p className="sc-sub">Top 5 by volume</p>
                {loading || companyRows.length === 0 ? <Empty text={loading ? 'Loading…' : 'No tasks yet'} /> : <Rows rows={companyRows} parts={taskParts} />}
              </div>
            </div>
          </div>

          {/* things to act on + companies */}
          <div className="ad-bottom three">
            <div className="glass-panel ad-panel">
              <div className="ad-attn-head">
                <h2>SOPs to tick</h2>
                <span className={`ad-count ${toTick.length ? '' : 'zero'}`}>{loading ? '–' : toTick.length}</span>
                <button type="button" className="ad-link" onClick={() => setTab('sops')}>All SOPs <ArrowRight size={13} /></button>
              </div>
              {loading ? <p className="ad-empty">Loading…</p> : toTick.length === 0 ? (
                <p className="ad-empty">{sops.length === 0 ? 'SOPs will appear here once an SME assigns them to you.' : 'All SOPs are ticked. Nice work.'}</p>
              ) : (
                <div className="ad-rows">
                  {toTick.slice(0, 4).map((a) => (
                    <label className="ad-row ad-tick" key={a.id}>
                      <input type="checkbox" checked={isDone(a)} disabled={savingIds.includes(a.id)} onChange={() => toggleTick(a)} />
                      <div className="ad-row-main">
                        <span className="ad-row-co">{a.company.name}</span>
                        <span className="ad-row-title">{a.text}</span>
                      </div>
                      <div className="ad-row-meta"><span>{typeLabel(a.type)}</span></div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-panel ad-panel">
              <div className="ad-attn-head">
                <h2>Tasks to work on</h2>
                <span className={`ad-count ${openTasks.length ? '' : 'zero'}`}>{loading ? '–' : openTasks.length}</span>
                <button type="button" className="ad-link" onClick={() => setTab('tasks')}>Manage <ArrowRight size={13} /></button>
              </div>
              {loading ? <p className="ad-empty">Loading…</p> : openTasks.length === 0 ? (
                <p className="ad-empty">{taskList.length === 0 ? 'Tasks will appear here once an SME assigns them to you.' : 'No open tasks. You are all caught up.'}</p>
              ) : (
                <div className="ad-rows">
                  {openTasks.slice(0, 4).map((t) => (
                    <button type="button" className="ad-row" key={t._id || t.id} onClick={() => setTab('tasks')} style={{ font: 'inherit', color: 'inherit', textAlign: 'left', background: 'none', cursor: 'pointer' }}>
                      <div className="ad-row-main">
                        <span className="ad-row-co">{t.company?.name || 'Company'}</span>
                        <span className="ad-row-title">{t.title}</span>
                      </div>
                      <div className="ad-row-meta">
                        <span>{t.status === 'in-progress' ? 'In progress' : 'New'}</span>
                        <span>{t.priority}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-panel ad-panel">
              <div className="ad-attn-head">
                <h2>My companies</h2>
                <span className="ad-count">{companies === null ? '–' : companies.length}</span>
              </div>
              {companies === null ? <p className="ad-empty">Loading…</p> : companies.length === 0 ? (
                <p className="ad-empty">Companies will appear here once they are assigned to you.</p>
              ) : (
                <div className="ad-cos" aria-label="Your companies">
                  {companies.map((c) => <CompanyBadge key={c.id} company={c} size={44} showName />)}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default SmiDashboard;
