import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserCheck, UserX, Wifi, Clock, ArrowRight, RefreshCw } from 'lucide-react';
import api from '../api';
import { useAuth } from '../AuthContext';
import { errMsg } from '../sopUtils';
import { roleName } from '../roleNames';
import { C, Empty, Legend, Donut, Bars, Rows } from '../components/DashCharts';
import { initialsOf, fmtTime, fmtDate } from './hrUtils';
import '../style.css';
import '../styles/dashboard-glass.css';
import '../styles/hr.css';
import '../styles/admindash.css';

/* HR dashboard. Same one-screen layout as the admin dashboard (styles/admindash.css):
   KPI strip -> one row of three charts -> one row of compact lists. */

const trendParts = [{ key: 'present', label: 'Present', color: C.orange }];
const roleParts = [{ key: 'count', label: 'Employees', color: C.orange }];
const todayParts = [
  { key: 'onTime', label: 'On time', color: C.approved },
  { key: 'late', label: 'Late', color: C.pending },
  { key: 'absent', label: 'Absent', color: C.rejected }
];

const Avatar = ({ name, src }) => (
  <div className="ad-avatar">{src ? <img src={src} alt={name} /> : initialsOf(name)}</div>
);

const HrDashboard = () => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.get('/hr/dashboard')
      .then((res) => { if (!cancelled) { setData(res.data); setError(''); } })
      .catch((err) => { if (!cancelled) setError(errMsg(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const s = data?.summary;
  const val = (n) => (s ? n : '–');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const trend = (data?.trend || []).map((t) => ({
    label: new Date(`${t.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }),
    present: t.present
  }));
  const trendTotal = trend.reduce((a, t) => a + t.present, 0);

  const roleRows = Object.entries(data?.roleCounts || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([role, count]) => ({ label: roleName(role), count }));

  const total = s?.totalEmployees || 0;
  const late = s?.lateToday || 0;
  const onTime = Math.max(0, (s?.presentToday || 0) - late);
  const absent = s?.absentToday || 0;
  const donutValues = { onTime, late, absent };

  const present = data?.presentToday || [];
  const notIn = data?.absentToday || [];
  const joiners = data?.newJoiners || [];

  return (
    <div className="dashboard-content dash-glass admin-dash">
      <div className="ad-topbar">
        <div className="ad-greet">
          <strong>{greeting}, {user?.name?.split(' ')[0] || 'HR'}</strong>
          <span>Headcount and today's attendance across the team</span>
        </div>
        <button type="button" className="ad-link" onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }} disabled={loading} title="Refresh">
          <RefreshCw size={13} /> {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      {/* KPI strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-label">Total employees</span><span className="kpi-icon"><Users size={17} /></span></div>
          <strong className="kpi-value">{val(s?.totalEmployees)}</strong>
          <span className="kpi-sub">{val(s?.newThisMonth)} joined in the last 30 days</span>
        </div>
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Present today</span><span className="kpi-icon"><UserCheck size={17} /></span></div>
          <strong className="kpi-value">{val(s?.presentToday)}</strong>
          <span className="kpi-sub">{val(s?.attendanceRate)}% attendance</span>
          <div className="kpi-bar"><i style={{ width: `${s?.attendanceRate || 0}%` }} /></div>
        </div>
        <div className="kpi-card red">
          <div className="kpi-top"><span className="kpi-label">Absent today</span><span className="kpi-icon"><UserX size={17} /></span></div>
          <strong className="kpi-value">{val(s?.absentToday)}</strong>
          <span className="kpi-sub">No login recorded yet</span>
        </div>
        <div className="kpi-card green">
          <div className="kpi-top"><span className="kpi-label">Online now</span><span className="kpi-icon"><Wifi size={17} /></span></div>
          <strong className="kpi-value">{val(s?.onlineNow)}</strong>
          <span className="kpi-sub">Logged in, not signed out</span>
        </div>
        <div className="kpi-card amber">
          <div className="kpi-top"><span className="kpi-label">Late today</span><span className="kpi-icon"><Clock size={17} /></span></div>
          <strong className="kpi-value">{val(s?.lateToday)}</strong>
          <span className="kpi-sub">First login after {data?.lateAfter || '10:30'}</span>
        </div>
      </div>

      {/* graphs + bar data */}
      <div className="ad-analytics">
        <div className="ad-grid">
          <div className="glass-panel sc-card">
            <h3>Attendance — last 7 days</h3>
            <p className="sc-sub">Employees who logged in each day</p>
            {!data || trendTotal === 0 ? <Empty text={loading ? 'Loading…' : 'No data yet'} /> : <Bars groups={trend} parts={trendParts} />}
          </div>

          <div className="glass-panel sc-card">
            <h3>Today's attendance</h3>
            <p className="sc-sub">On time, late and absent</p>
            {!data || total === 0 ? <Empty text={loading ? 'Loading…' : 'No employees yet'} /> : (
              <div className="sc-donut-row">
                <Donut
                  slices={todayParts.map((p) => ({ label: p.label, color: p.color, value: donutValues[p.key] }))}
                  center={`${s?.attendanceRate ?? 0}%`}
                  sub="attendance"
                />
                <Legend items={todayParts.map((p) => ({ label: p.label, color: p.color, value: donutValues[p.key] }))} />
              </div>
            )}
          </div>

          <div className="glass-panel sc-card">
            <h3>Headcount by role</h3>
            <p className="sc-sub">{total} total · top {roleRows.length || 0} roles</p>
            {roleRows.length === 0 ? <Empty text={loading ? 'Loading…' : 'No employees yet'} /> : <Rows rows={roleRows} parts={roleParts} />}
          </div>
        </div>
      </div>

      {/* work lists */}
      <div className="ad-bottom three">
        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>In today</h2>
            <span className={`ad-count ${present.length ? '' : 'zero'}`}>{data ? present.length : '–'}</span>
            <Link to="/hr/attendance" className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {!data ? <p className="ad-empty">Loading…</p> : present.length === 0 ? (
            <p className="ad-empty">Nobody has logged in yet today.</p>
          ) : (
            <div className="ad-rows">
              {present.slice(0, 4).map((p) => (
                <div className="ad-row" key={p.id}>
                  <Avatar name={p.name} src={p.profileImage} />
                  <div className="ad-row-main">
                    <span className="ad-row-title">{p.name}</span>
                    <span className="ad-row-co">{roleName(p.role)}</span>
                  </div>
                  <div className="ad-row-meta">
                    <span className={`hr-pill ${p.late ? 'late' : p.online ? 'online' : 'left'}`}>{p.late ? 'Late' : p.online ? 'Online' : 'Left'}</span>
                    <span>{fmtTime(p.firstLogin)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>Not in yet</h2>
            <span className={`ad-count ${notIn.length ? '' : 'zero'}`}>{data ? notIn.length : '–'}</span>
            <Link to="/hr/attendance" className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {!data ? <p className="ad-empty">Loading…</p> : notIn.length === 0 ? (
            <p className="ad-empty">Everyone has logged in today.</p>
          ) : (
            <div className="ad-rows">
              {notIn.slice(0, 4).map((p) => (
                <div className="ad-row" key={p.id}>
                  <Avatar name={p.name} src={p.profileImage} />
                  <div className="ad-row-main">
                    <span className="ad-row-title">{p.name}</span>
                    <span className="ad-row-co">{roleName(p.role)}</span>
                  </div>
                  <div className="ad-row-meta"><span className="hr-pill absent">Absent</span></div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel ad-panel">
          <div className="ad-attn-head">
            <h2>New joiners</h2>
            <span className={`ad-count ${joiners.length ? '' : 'zero'}`}>{data ? joiners.length : '–'}</span>
            <Link to="/hr/employees" className="ad-link">View all <ArrowRight size={13} /></Link>
          </div>
          {!data ? <p className="ad-empty">Loading…</p> : joiners.length === 0 ? (
            <p className="ad-empty">No one has joined in the last 30 days.</p>
          ) : (
            <div className="ad-rows">
              {joiners.slice(0, 4).map((p) => (
                <div className="ad-row" key={p.id}>
                  <Avatar name={p.name} src={p.profileImage} />
                  <div className="ad-row-main">
                    <span className="ad-row-title">{p.name}</span>
                    <span className="ad-row-co">{roleName(p.role)}</span>
                  </div>
                  <div className="ad-row-meta"><span>{fmtDate(p.joinedAt)}</span></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HrDashboard;
