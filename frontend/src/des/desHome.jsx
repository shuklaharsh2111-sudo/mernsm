import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Palette, Clock3, CheckCircle2, AlertCircle, Hourglass, ArrowRight, RefreshCw } from 'lucide-react';
import api from '../api';
import { CompanyBadge } from '../components/CompanyBadge';
import { C, Empty, Legend, Donut, Bars, Rows } from '../components/DashCharts';
import { errMsg } from '../sopUtils';
import { workflowOf, byPriority, countByWorkflow, formatDate } from './desWorkflow';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/admindash.css';

/* Designer dashboard: one screen. KPI strip -> three charts (graphs + bar data) -> work list + companies.
   Everything is computed from /des/creatives and /des/companies, so no backend change is needed.
   Layout classes (admin-dash, ad-*) are shared with the admin dashboard (styles/admindash.css). */

const STAT_CARDS = [
  { key: 'todo', label: 'To do', sub: 'Not delivered yet', icon: Clock3, tone: 'amber' },
  { key: 'redo', label: 'Redo requested', sub: 'Sent back by the SME', icon: AlertCircle, tone: 'red' },
  { key: 'review', label: 'Awaiting review', sub: 'Waiting for the SME', icon: Hourglass, tone: '' },
  { key: 'approved', label: 'Approved', sub: 'Final designs', icon: CheckCircle2, tone: 'green' }
];

// stage colours: redo is red (needs action), to do amber, in review blue, approved green
const STAGES = [
  { key: 'todo', label: 'To do', color: C.pending },
  { key: 'redo', label: 'Redo', color: C.rejected },
  { key: 'review', label: 'In review', color: C.blue },
  { key: 'approved', label: 'Approved', color: C.approved }
];

const linkStyle = { textDecoration: 'none', color: 'inherit' };

const emptyStages = () => ({ todo: 0, redo: 0, review: 0, approved: 0 });

// last 6 months (by planned date), each with a count per stage
const byMonth = (list) => {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { id: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString('en-IN', { month: 'short' }), ...emptyStages() };
  });
  list.forEach((c) => {
    const d = new Date(c.date);
    if (Number.isNaN(d.getTime())) return;
    const m = months.find((x) => x.id === `${d.getFullYear()}-${d.getMonth()}`);
    if (m) m[workflowOf(c).key] += 1;
  });
  return months;
};

// top 5 companies by volume, each split by stage
const byCompany = (list) => {
  const map = new Map();
  list.forEach((c) => {
    const name = c.company?.name || 'Company';
    if (!map.has(name)) map.set(name, { label: name, ...emptyStages() });
    map.get(name)[workflowOf(c).key] += 1;
  });
  const total = (r) => r.todo + r.redo + r.review + r.approved;
  return [...map.values()].sort((a, b) => total(b) - total(a)).slice(0, 5);
};

const DesHome = () => {
  const [creatives, setCreatives] = useState(null);
  const [companies, setCompanies] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    setError('');
    const [cRes, coRes] = await Promise.allSettled([api.get('/des/creatives'), api.get('/des/companies')]);
    setCreatives(cRes.status === 'fulfilled' ? cRes.value.data?.creatives || [] : []);
    setCompanies(coRes.status === 'fulfilled' ? (Array.isArray(coRes.value.data) ? coRes.value.data : coRes.value.data?.companies || []) : []);
    const failed = [cRes, coRes].find((r) => r.status === 'rejected');
    if (failed) setError(errMsg(failed.reason));
    setRefreshing(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loading = creatives === null;
  const list = useMemo(() => creatives || [], [creatives]);
  const counts = useMemo(() => countByWorkflow(list), [list]);
  const monthGroups = useMemo(() => byMonth(list), [list]);
  const companyRows = useMemo(() => byCompany(list), [list]);

  // what the designer has to act on: redo requests first, then work not delivered yet
  const attention = useMemo(
    () => list.filter((c) => ['redo', 'todo'].includes(workflowOf(c).key)).sort(byPriority),
    [list]
  );
  const val = (n) => (loading ? '–' : n);
  const deliveredPct = list.length ? Math.round(((counts.review + counts.approved) / list.length) * 100) : 0;
  const stageLegend = STAGES.map((s) => ({ label: s.label, color: s.color }));
  const noData = !loading && list.length === 0;

  return (
    <div className="dashboard-content dash-glass admin-dash">
      {error && <p className="error-message" role="alert">{error}</p>}

      {/* KPI strip */}
      <div className="kpi-grid">
        {STAT_CARDS.map(({ key, label, sub, icon: Icon, tone }) => (
          <Link to={`/des/creatives?filter=${key}`} className={`kpi-card ${tone}`} key={key} style={linkStyle}>
            <div className="kpi-top"><span className="kpi-label">{label}</span><span className="kpi-icon"><Icon size={17} /></span></div>
            <strong className="kpi-value">{val(counts[key])}</strong>
            <span className="kpi-sub">{sub}</span>
          </Link>
        ))}
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Delivered</span><span className="kpi-icon"><Palette size={17} /></span></div>
          <strong className="kpi-value">{loading ? '–' : `${deliveredPct}%`}</strong>
          <div className="kpi-bar"><i style={{ width: `${deliveredPct}%` }} /></div>
        </div>
      </div>

      {/* graphs + bar data */}
      <div className="ad-analytics">
        <div className="ad-grid">
          <div className="glass-panel sc-card">
            <h3>Creatives by month</h3>
            <p className="sc-sub">Last 6 months, by post date</p>
            {noData || loading ? <Empty text={loading ? 'Loading…' : 'No creatives yet'} /> : (
              <>
                <Bars groups={monthGroups} parts={STAGES} />
                <Legend items={stageLegend} />
              </>
            )}
          </div>

          <div className="glass-panel sc-card">
            <h3>Work status</h3>
            <p className="sc-sub">All assigned creatives</p>
            {noData || loading ? <Empty text={loading ? 'Loading…' : 'No creatives yet'} /> : (
              <div className="sc-donut-row">
                <Donut slices={STAGES.map((s) => ({ label: s.label, color: s.color, value: counts[s.key] }))} center={counts.all} sub="creatives" />
                <Legend items={STAGES.map((s) => ({ label: s.label, color: s.color, value: counts[s.key] }))} />
              </div>
            )}
          </div>

          <div className="glass-panel sc-card">
            <h3>Creatives per company</h3>
            <p className="sc-sub">Top 5 by volume</p>
            {noData || loading ? <Empty text={loading ? 'Loading…' : 'No creatives yet'} /> : <Rows rows={companyRows} parts={STAGES} />}
          </div>
        </div>
      </div>

      {/* work list + companies */}
      <div className="ad-bottom">
        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>Needs your attention</h2>
            <span className={`ad-count ${attention.length ? '' : 'zero'}`}>{loading ? '–' : attention.length}</span>
            <button type="button" className="ad-link" onClick={() => load(true)} disabled={refreshing} title="Refresh">
              <RefreshCw size={13} /> {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
            <Link to="/des/creatives" className="ad-link">Open <ArrowRight size={13} /></Link>
          </div>
          {loading ? <p className="ad-empty">Loading…</p> : attention.length === 0 ? (
            <p className="ad-empty">{list.length === 0
              ? 'Creatives will appear here once an SME assigns them to you.'
              : 'Nothing pending. You are all caught up.'}</p>
          ) : (
            <div className="ad-rows">
              {attention.slice(0, 4).map((c) => {
                const flow = workflowOf(c);
                return (
                  <Link to={`/des/creatives?filter=${flow.key}`} className="ad-row" key={c._id}>
                    <div className="ad-row-main">
                      <span className="ad-row-co">{c.company?.name || 'Company'}</span>
                      <span className="ad-row-title">{c.contentPillar?.title || 'Untitled creative'}</span>
                    </div>
                    <div className="ad-row-meta">
                      <span>{flow.label}</span>
                      <span>{formatDate(c.date)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>My companies</h2>
            <span className="ad-count">{companies === null ? '–' : companies.length}</span>
            <Link to="/des/calendar" className="ad-link">Calendar <ArrowRight size={13} /></Link>
          </div>
          {companies === null ? <p className="ad-empty">Loading…</p> : companies.length === 0 ? (
            <p className="ad-empty">Companies will appear here when creatives are assigned to you.</p>
          ) : (
            <div className="ad-cos" aria-label="Assigned companies">
              {companies.map((co) => (
                <Link to="/des/calendar" key={co._id || co.id} style={linkStyle} title={`${co.name} · ${co.creativeCount || 0} creatives${co.todoCount > 0 ? ` · ${co.todoCount} to do` : ''}`}>
                  <CompanyBadge company={co} size={44} showName />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DesHome;
