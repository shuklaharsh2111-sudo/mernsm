import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Users, Building2, Wifi, Palette, CalendarCheck, ArrowRight } from 'lucide-react';
import api from '../api';
import { errMsg, fmtDay } from '../sopUtils';
import { roleName } from '../roleNames';
import AdminDashboardCharts from '../admin/AdminDashboardCharts';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/admindash.css';
import './superadmin.css';

// The one super admin dashboard: whole-system numbers (/superadmin/overall) together with the
// admin dashboard's charts and "to review" lists. Same one-screen layout as the admin dashboard.
const SuperOverview = () => {
  const [data, setData] = useState(null);
  const [work, setWork] = useState({ creatives: null, moms: null });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([api.get('/superadmin/overall'), api.get('/admin/creatives'), api.get('/admin/moms')])
      .then(([o, c, m]) => {
        if (cancelled) return;
        if (o.status === 'fulfilled') setData(o.value.data); else setError(errMsg(o.reason));
        setWork({
          creatives: c.status === 'fulfilled' ? c.value.data.creatives : [],
          moms: m.status === 'fulfilled' ? m.value.data.moms : [],
        });
      });
    return () => { cancelled = true; };
  }, []);

  const v = (n) => (data ? n : '–');
  const loadingWork = work.creatives === null;
  const pendingCreatives = (work.creatives || []).filter((c) => c.status === 'pending');
  const pendingMoms = (work.moms || []).filter((m) => m.mom?.status === 'pending');
  const maxDept = data ? Math.max(1, ...data.departments.map((d) => d.total)) : 1;

  const departments = (
    <div className="glass-panel sc-card">
      <h3>People by department</h3>
      <p className="sc-sub">Employees per team</p>
      {!data ? <p className="muted">Loading…</p> : (
        <div className="so-bars so-bars-compact">
          {data.departments.map((d) => (
            <Link to="/admin/users" className="so-bar-row" key={d.role}>
              <span className="so-bar-label">{roleName(d.role)}</span>
              <span className="so-bar-track"><i style={{ width: `${(d.total / maxDept) * 100}%` }} /></span>
              <span className="so-bar-count">{d.total}{d.banned ? <small> · {d.banned} banned</small> : null}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="dashboard-content dash-glass admin-dash super-dash">
      {error && <p className="error-message" role="alert">{error}</p>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Admins</span><span className="kpi-icon"><ShieldCheck size={17} /></span></div>
          <strong className="kpi-value">{v(data?.admins.total)}</strong>
          <span className="kpi-sub">{data ? `${data.admins.superAdmins} super · ${data.admins.normal} normal` : 'Loading…'}</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Employees</span><span className="kpi-icon"><Users size={17} /></span></div>
          <strong className="kpi-value">{v(data?.employees)}</strong>
          <span className="kpi-sub">Across all departments</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Companies</span><span className="kpi-icon"><Building2 size={17} /></span></div>
          <strong className="kpi-value">{v(data?.companies)}</strong>
          <span className="kpi-sub">Client accounts</span>
        </div>
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Online now</span><span className="kpi-icon"><Wifi size={17} /></span></div>
          <strong className="kpi-value">{v(data?.activity.onlineNow)}</strong>
          <span className="kpi-sub">{data ? `${data.activity.loginsToday} logins today` : ''}</span>
        </div>
        <div className="kpi-card red">
          <div className="kpi-top"><span className="kpi-label">Creatives to review</span><span className="kpi-icon"><Palette size={17} /></span></div>
          <strong className="kpi-value">{v(data?.creatives.pending)}</strong>
          <span className="kpi-sub">Waiting for approval</span>
        </div>
        <div className="kpi-card amber">
          <div className="kpi-top"><span className="kpi-label">MOMs to review</span><span className="kpi-icon"><CalendarCheck size={17} /></span></div>
          <strong className="kpi-value">{v(data?.moms.pending)}</strong>
          <span className="kpi-sub">Submitted by SMEs</span>
        </div>
      </div>

      <AdminDashboardCharts extra={departments} />

      <div className="ad-bottom">
        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>Creatives to approve</h2>
            <span className={`ad-count ${pendingCreatives.length ? '' : 'zero'}`}>{loadingWork ? '–' : pendingCreatives.length}</span>
            <Link to="/superadmin/pending-creatives" className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {loadingWork ? <p className="ad-empty">Loading…</p> : pendingCreatives.length === 0 ? (
            <p className="ad-empty">Nothing pending. You are all caught up.</p>
          ) : (
            <div className="ad-rows">
              {pendingCreatives.slice(0, 4).map((c) => (
                <Link to="/superadmin/pending-creatives" className="ad-row" key={c.id}>
                  <div className="ad-row-main">
                    <span className="ad-row-co">{c.company.name}</span>
                    <span className="ad-row-title">{c.contentPillar?.title || 'Untitled creative'}</span>
                  </div>
                  <div className="ad-row-meta">
                    <span>{c.sme.name}</span>
                    <span>{c.date ? fmtDay(String(c.date).slice(0, 10)) : ''}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>MOMs to review</h2>
            <span className={`ad-count ${pendingMoms.length ? '' : 'zero'}`}>{loadingWork ? '–' : pendingMoms.length}</span>
            <Link to="/admin/meetings" className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {loadingWork ? <p className="ad-empty">Loading…</p> : pendingMoms.length === 0 ? (
            <p className="ad-empty">No minutes of meeting are waiting.</p>
          ) : (
            <div className="ad-rows">
              {pendingMoms.slice(0, 4).map((m) => (
                <Link to="/admin/meetings" className="ad-row" key={m.id}>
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
      </div>
    </div>
  );
};

export default SuperOverview;
