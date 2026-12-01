import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Building2, Palette, CalendarCheck, ArrowRight, ClipboardCheck, ListChecks
} from 'lucide-react';
import api from '../api';
import { errMsg, fmtDay } from '../sopUtils';
import { roleName } from '../roleNames';
import { C, Empty, Legend, Donut, Bars, Rows } from '../components/DashCharts';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/admindash.css';
import '../styles/rmteam.css';

/* Reporting manager dashboard. One screen, same layout as the admin dashboard (styles/admindash.css):
   KPI strip -> one row of three charts -> one row of work lists. Data: /rm/overview. */

const initialsOf = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'U';

const creativeParts = [
  { key: 'approved', label: 'Approved', color: C.approved },
  { key: 'pending', label: 'Pending', color: C.pending },
  { key: 'rejected', label: 'Rejected', color: C.rejected }
];

const ChartCard = ({ title, sub, children }) => (
  <div className="glass-panel sc-card">
    <h3>{title}</h3>
    {sub && <p className="sc-sub">{sub}</p>}
    {children}
  </div>
);

const PanelHead = ({ title, count, to, loading }) => (
  <div className="ad-attn-head">
    <h2>{title}</h2>
    <span className={`ad-count ${count ? '' : 'zero'}`}>{loading ? '–' : count}</span>
    <Link to={to} className="ad-link">View all <ArrowRight size={13} /></Link>
  </div>
);

const RmDashboard = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.get('/rm/overview')
      .then((r) => !cancelled && setData(r.data))
      .catch((err) => !cancelled && setError(errMsg(err)));
    return () => { cancelled = true; };
  }, []);

  const loading = data === null && !error;
  const c = data?.counts || {};
  const charts = data?.charts;
  const val = (n) => (loading ? '–' : (n ?? 0));
  const approvalPct = c.creativesTotal ? Math.round((c.creativesApproved / c.creativesTotal) * 100) : 0;
  const tasksTotal = (c.tasksNew || 0) + (c.tasksInProgress || 0) + (c.tasksCompleted || 0);

  const ct = charts?.creativeTotals || { approved: 0, pending: 0, rejected: 0, redo: 0 };
  const creativeTotal = ct.approved + ct.pending + ct.rejected;
  const smeRows = charts?.creativesBySme || [];
  const team = data?.team || [];
  const pendingCreatives = data?.pendingCreatives || [];
  const pendingMoms = data?.pendingMoms || [];

  return (
    <div className="dashboard-content dash-glass admin-dash rm-dash">
      {error && <p className="error-message" role="alert">{error}</p>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">My team</span><span className="kpi-icon"><Users size={17} /></span></div>
          <strong className="kpi-value">{val(c.team)}</strong>
          <span className="kpi-sub">{loading ? 'People reporting to you' : `${c.smes} SME${c.smes === 1 ? '' : 's'} among them`}</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Companies</span><span className="kpi-icon"><Building2 size={17} /></span></div>
          <strong className="kpi-value">{val(c.companies)}</strong>
          <span className="kpi-sub">Handled by your team</span>
        </div>
        <div className="kpi-card red">
          <div className="kpi-top"><span className="kpi-label">Creatives to review</span><span className="kpi-icon"><Palette size={17} /></span></div>
          <strong className="kpi-value">{val(c.creativesPending)}</strong>
          <span className="kpi-sub">Waiting for approval</span>
        </div>
        <div className="kpi-card amber">
          <div className="kpi-top"><span className="kpi-label">MOMs to review</span><span className="kpi-icon"><CalendarCheck size={17} /></span></div>
          <strong className="kpi-value">{val(c.momsPending)}</strong>
          <span className="kpi-sub">Submitted by your SMEs</span>
        </div>
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Approval rate</span><span className="kpi-icon"><ClipboardCheck size={17} /></span></div>
          <strong className="kpi-value">{loading ? '–' : `${approvalPct}%`}</strong>
          <span className="kpi-sub">{loading ? '' : `${c.creativesApproved || 0} of ${c.creativesTotal || 0} approved`}</span>
          <div className="kpi-bar"><i style={{ width: `${approvalPct}%` }} /></div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Tasks</span><span className="kpi-icon"><ListChecks size={17} /></span></div>
          <strong className="kpi-value">{loading ? '–' : `${c.tasksCompleted || 0}/${tasksTotal}`}</strong>
          <span className="kpi-sub">{loading ? 'Completed' : `${c.tasksInProgress || 0} in progress · ${c.tasksNew || 0} new`}</span>
        </div>
      </div>

      <div className="ad-analytics">
        {!charts ? (
          <div className="ad-grid">
            <div className="glass-panel sc-card"><p className="muted">{loading ? 'Loading charts…' : 'Charts unavailable.'}</p></div>
          </div>
        ) : (
          <div className="ad-grid">
            <ChartCard title="Creatives by month" sub="Last 6 months, by planned date">
              {creativeTotal === 0 ? <Empty /> : (
                <>
                  <Bars groups={charts.creativesByMonth} parts={creativeParts} />
                  <Legend items={creativeParts.map((p) => ({ label: p.label, color: p.color }))} />
                </>
              )}
            </ChartCard>

            <ChartCard title="Creative status" sub="Your team's creatives">
              {creativeTotal === 0 ? <Empty /> : (
                <div className="sc-donut-row">
                  <Donut slices={creativeParts.map((p) => ({ label: p.label, color: p.color, value: ct[p.key] }))} center={creativeTotal} sub="creatives" />
                  <Legend items={[...creativeParts.map((p) => ({ label: p.label, color: p.color, value: ct[p.key] })), { label: 'Waiting for redo', color: C.redo, value: ct.redo }]} />
                </div>
              )}
            </ChartCard>

            <ChartCard title="Creatives per SME" sub="Top 5 by volume">
              {smeRows.length === 0 ? <Empty /> : <Rows rows={smeRows} parts={creativeParts} />}
            </ChartCard>
          </div>
        )}
      </div>

      <div className="ad-bottom three">
        <div className="glass-panel ad-panel">
          <PanelHead title="Creatives to approve" count={pendingCreatives.length} to="/rm/creatives" loading={loading} />
          {loading ? <p className="ad-empty">Loading…</p> : pendingCreatives.length === 0 ? (
            <p className="ad-empty">Nothing pending. You are all caught up.</p>
          ) : (
            <div className="ad-rows">
              {pendingCreatives.map((cr) => (
                <Link to="/rm/creatives" className="ad-row" key={cr.id}>
                  <div className="ad-row-main">
                    <span className="ad-row-co">{cr.company.name}</span>
                    <span className="ad-row-title">{cr.contentPillar?.title || 'Untitled creative'}</span>
                  </div>
                  <div className="ad-row-meta">
                    <span>{cr.sme.name}</span>
                    <span>{cr.date ? fmtDay(String(cr.date).slice(0, 10)) : ''}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel ad-panel">
          <PanelHead title="MOMs to review" count={pendingMoms.length} to="/rm/meetings" loading={loading} />
          {loading ? <p className="ad-empty">Loading…</p> : pendingMoms.length === 0 ? (
            <p className="ad-empty">No minutes of meeting are waiting.</p>
          ) : (
            <div className="ad-rows">
              {pendingMoms.map((m) => (
                <Link to="/rm/meetings" className="ad-row" key={m.id}>
                  <div className="ad-row-main">
                    <span className="ad-row-co">{m.company.name}</span>
                    <span className="ad-row-title">{m.subject}</span>
                  </div>
                  <div className="ad-row-meta">
                    <span>{m.sme.name}</span>
                    <span>{m.date ? fmtDay(m.date) : ''}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel ad-panel">
          <PanelHead title="My team" count={team.length} to="/rm/team" loading={loading} />
          {loading ? <p className="ad-empty">Loading…</p> : team.length === 0 ? (
            <p className="ad-empty">Nobody reports to you yet. The admin can set you as the Reporting Manager when adding a user.</p>
          ) : (
            <div className="ad-rows">
              {team.map((m) => (
                <Link to="/rm/team" className="ad-row" key={`${m.role}-${m.id}`} title={m.email}>
                  <span className="ad-avatar">{m.profileImage ? <img src={m.profileImage} alt="" /> : initialsOf(m.name)}</span>
                  <div className="ad-row-main"><span className="ad-row-title">{m.name}</span></div>
                  <div className="ad-row-meta"><span>{roleName(m.role)}</span></div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RmDashboard;
