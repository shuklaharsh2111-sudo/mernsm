import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, Building2, Palette, CalendarCheck, ArrowRight, ClipboardCheck } from 'lucide-react';
import api from '../api';
import { errMsg, fmtDay } from '../sopUtils';
import AdminDashboardCharts from './AdminDashboardCharts';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/admindash.css';

// `base` is the route prefix of the panel (/admin or /om); API calls are shared.
const AdminDashboard = ({ base = '/admin' }) => {
  const [data, setData] = useState({ users: null, companies: null, creatives: null, moms: null });
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      api.get('/admin/users'),
      api.get('/admin/companies'),
      api.get('/admin/creatives'),
      api.get('/admin/moms')
    ]).then(([u, c, cr, m]) => {
      if (cancelled) return;
      setData({
        users: u.status === 'fulfilled' ? u.value.data.users : [],
        companies: c.status === 'fulfilled' ? c.value.data.companies : [],
        creatives: cr.status === 'fulfilled' ? cr.value.data.creatives : [],
        moms: m.status === 'fulfilled' ? m.value.data.moms : []
      });
      const failed = [u, c, cr, m].find((r) => r.status === 'rejected');
      if (failed) setError(errMsg(failed.reason));
    });
    return () => { cancelled = true; };
  }, []);

  const loading = data.users === null;
  const val = (list) => (loading ? '–' : list.length);

  const pendingCreatives = (data.creatives || []).filter((c) => c.status === 'pending');
  const pendingMoms = (data.moms || []).filter((m) => m.mom?.status === 'pending');
  const approved = (data.creatives || []).filter((c) => c.status === 'approved').length;
  const total = (data.creatives || []).length;
  const approvalPct = total ? Math.round((approved / total) * 100) : 0;

  return (
    <div className="dashboard-content dash-glass admin-dash">
      {error && <p className="error-message" role="alert">{error}</p>}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">SMEs</span><span className="kpi-icon"><Users size={17} /></span></div>
          <strong className="kpi-value">{val(data.users || [])}</strong>
          <span className="kpi-sub">Team members with access</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Companies</span><span className="kpi-icon"><Building2 size={17} /></span></div>
          <strong className="kpi-value">{val(data.companies || [])}</strong>
          <span className="kpi-sub">Client accounts</span>
        </div>
        <div className="kpi-card red">
          <div className="kpi-top"><span className="kpi-label">Creatives to review</span><span className="kpi-icon"><Palette size={17} /></span></div>
          <strong className="kpi-value">{val(pendingCreatives)}</strong>
          <span className="kpi-sub">Waiting for approval</span>
        </div>
        <div className="kpi-card amber">
          <div className="kpi-top"><span className="kpi-label">MOMs to review</span><span className="kpi-icon"><CalendarCheck size={17} /></span></div>
          <strong className="kpi-value">{val(pendingMoms)}</strong>
          <span className="kpi-sub">Submitted by SMEs</span>
        </div>
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Approval rate</span><span className="kpi-icon"><ClipboardCheck size={17} /></span></div>
          <strong className="kpi-value">{loading ? '–' : `${approvalPct}%`}</strong>
          <span className="kpi-sub">{loading ? '' : `${approved} of ${total} creatives approved`}</span>
          <div className="kpi-bar"><i style={{ width: `${approvalPct}%` }} /></div>
        </div>
      </div>

      <AdminDashboardCharts />

      <div className="ad-bottom">
        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>Creatives to approve</h2>
            <span className={`ad-count ${pendingCreatives.length ? '' : 'zero'}`}>{loading ? '–' : pendingCreatives.length}</span>
            <Link to={`${base}/creatives`} className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {loading ? <p className="ad-empty">Loading…</p> : pendingCreatives.length === 0 ? (
            <p className="ad-empty">Nothing pending. You are all caught up.</p>
          ) : (
            <div className="ad-rows">
              {pendingCreatives.slice(0, 4).map((c) => (
                <Link to={`${base}/creatives`} className="ad-row" key={c.id}>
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
            <span className={`ad-count ${pendingMoms.length ? '' : 'zero'}`}>{loading ? '–' : pendingMoms.length}</span>
            <Link to={`${base}/meetings`} className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {loading ? <p className="ad-empty">Loading…</p> : pendingMoms.length === 0 ? (
            <p className="ad-empty">No minutes of meeting are waiting.</p>
          ) : (
            <div className="ad-rows">
              {pendingMoms.slice(0, 4).map((m) => (
                <Link to={`${base}/meetings`} className="ad-row" key={m.id}>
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

export default AdminDashboard;
