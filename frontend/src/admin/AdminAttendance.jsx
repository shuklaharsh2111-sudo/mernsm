import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw, Search, X, Clock, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Building2, CalendarClock, History, Users, UserCheck, UserX, LayoutGrid,
} from 'lucide-react';
import api from '../api';
import { errMsg } from '../sopUtils';
import { roleName } from '../roleNames';
import '../styles/adminattendance.css';

/* ---------------- helpers ---------------- */
const fmtTime = (v) =>
  v ? new Date(v).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '—';
const fmtDayLong = (key) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
const fmtDayShort = (key) =>
  new Date(`${key}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });

// local calendar day, e.g. "2026-11-03"
const dayKey = (v) => {
  const d = new Date(v);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const today = () => dayKey(new Date());
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return dayKey(d); };
const shiftKey = (key, n) => { const d = new Date(`${key}T12:00:00`); d.setDate(d.getDate() + n); return dayKey(d); };
const monthKey = (offset = 0) => {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const shiftMonth = (m, n) => {
  const [yy, mm] = m.split('-').map(Number);
  const d = new Date(yy, mm - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const monthLabel = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const isSunday = (key) => new Date(`${key}T12:00:00`).getDay() === 0;

// every day of a month from `from` to `to` (both "YYYY-MM-DD"), Sundays left out (weekly off, same rule as HR)
const workingDays = (from, to) => {
  const out = [];
  for (let k = from; k <= to; k = shiftKey(k, 1)) if (!isSunday(k)) out.push(k);
  return out;
};

const mins = (a, b) => (b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null);
const hm = (m) => (m == null ? null : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`);
const dur = (m) => (m < 60 ? `${m}m` : hm(m));

const toMinutes = (hhmm = '10:30') => {
  const [h, m] = String(hhmm).split(':').map((n) => parseInt(n, 10));
  return (Number.isNaN(h) ? 10 : h) * 60 + (Number.isNaN(m) ? 30 : m);
};
const minuteOfDay = (v) => { const d = new Date(v); return d.getHours() * 60 + d.getMinutes(); };

// Departments, in the order they are listed. Each role is one department.
const DEPTS = ['admin', 'operation_manager', 'reporting_manager', 'sme', 'smi', 'des', 'hr', 'clients'];
// Only these roles can be marked Late / Absent (same people the HR panel tracks).
// Anyone else (admin, clients...) is listed only on the days they actually log in.
const TRACKED = ['reporting_manager', 'sme', 'smi', 'des', 'hr'];

/* One person on one day -> { status: present | late | absent, lateBy, first, last, minutes, sessions } */
const dayStatus = ({ sessions, date, tracked, lateMin }) => {
  if (!sessions.length) return { status: 'absent', lateBy: 0, first: null, last: null, minutes: null, count: 0 };
  const first = sessions[0];
  const last = sessions[sessions.length - 1];
  const lateBy = tracked && !isSunday(date) ? minuteOfDay(first.loginAt) - lateMin : 0;
  return {
    status: lateBy > 0 ? 'late' : 'present',
    lateBy: Math.max(0, lateBy),
    first: first.loginAt,
    last: last.logoutAt || null,
    minutes: mins(first.loginAt, last.logoutAt),
    count: sessions.length,
  };
};

// sessions grouped by "userId|day", oldest first
const groupSessions = (records) => {
  const map = new Map();
  records.forEach((r) => {
    const key = `${r.userId}|${dayKey(r.loginAt)}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  });
  map.forEach((list) => list.sort((a, b) => new Date(a.loginAt) - new Date(b.loginAt)));
  return map;
};

// Everyone we should show: all tracked users, plus anybody who has a record in the period.
const buildPeople = (users, records) => {
  const map = new Map();
  users.forEach((u) => { if (TRACKED.includes(u.role)) map.set(String(u.id), { id: String(u.id), name: u.name, email: u.email, role: u.role, joined: u.createdAt ? dayKey(u.createdAt) : null }); });
  records.forEach((r) => {
    const id = String(r.userId);
    if (!map.has(id)) {
      const u = users.find((x) => String(x.id) === id);
      map.set(id, { id, name: r.name || u?.name || 'Unknown', email: r.email || u?.email || '', role: String(r.role || u?.role || '').toLowerCase(), joined: u?.createdAt ? dayKey(u.createdAt) : null });
    }
  });
  return [...map.values()];
};

// group rows into departments (in DEPTS order), people sorted by name
const byDepartment = (rows) => {
  const map = new Map();
  rows.forEach((r) => {
    if (!map.has(r.role)) map.set(r.role, { key: r.role, label: roleName(r.role), rows: [] });
    map.get(r.role).rows.push(r);
  });
  const order = (k) => (DEPTS.includes(k) ? DEPTS.indexOf(k) : 99);
  return [...map.values()]
    .map((d) => ({ ...d, rows: d.rows.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => order(a.key) - order(b.key));
};

/* ---------------- small shared pieces ---------------- */
const StatusPill = ({ s, isToday }) => {
  const label = s.status === 'absent' ? (isToday ? 'Not in yet' : 'Absent') : s.status === 'late' ? 'Late' : 'Present';
  return (
    <span className={`aa-pill ${s.status}`}>
      {label}{s.status === 'late' && <small> +{dur(s.lateBy)}</small>}
    </span>
  );
};

const Head = ({ cols, className = '' }) => (
  <div className={`aa-tr aa-th ${className}`} role="row">
    {cols.map((c) => <span key={c} role="columnheader">{c}</span>)}
  </div>
);

const Kpi = ({ tone, icon: Icon, value, label }) => (
  <div className={`aa-stat ${tone}`}>
    <span className="aa-stat-icon"><Icon size={18} /></span>
    <div><strong>{value}</strong><span>{label}</span></div>
  </div>
);

const DeptHead = ({ dep, hidden, onToggle, extra }) => (
  <button type="button" className="aa-dept-head" aria-expanded={!hidden} onClick={onToggle}>
    <span className="aa-dept-icon"><Building2 size={17} /></span>
    <span className="aa-dept-title">
      <strong>{dep.label}</strong>
      <small>{dep.rows.length} {dep.rows.length === 1 ? 'person' : 'people'}{extra ? ` · ${extra}` : ''}</small>
    </span>
    {hidden ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
  </button>
);

// "Who" filters shared by both views
const WhoFilters = ({ users, userId, setUserId, search, setSearch, children }) => {
  const pickable = useMemo(() => {
    const list = [...users].sort((a, b) => a.name.localeCompare(b.name));
    return DEPTS.map((d) => ({ dept: d, list: list.filter((u) => u.role === d) })).filter((g) => g.list.length);
  }, [users]);
  return (
    <div className="aa-row">
      <span className="aa-label">Who</span>
      <select className="aa-user-select" value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Particular user">
        <option value="">Everyone</option>
        {pickable.map((g) => (
          <optgroup key={g.dept} label={roleName(g.dept)}>
            {g.list.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </optgroup>
        ))}
      </select>
      <div className="aa-search">
        <Search size={15} />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email…" aria-label="Search name or email" />
        {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}
      </div>
      {children}
    </div>
  );
};

const matchesSearch = (p, search) => {
  const q = search.trim().toLowerCase();
  return !q || `${p.name} ${p.email}`.toLowerCase().includes(q);
};

// one fetch hook for both views
const useAttendance = (base, from, to, userId, reloadKey) => {
  const [state, setState] = useState({ records: [], lateAfter: '10:30', office: null, loading: true, error: '' });
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    api
      .get(`${base}/attendance`, { params: { from, to, userId: userId || undefined, limit: 2000 } })
      .then((res) => !cancelled && setState({ records: res.data.records || [], lateAfter: res.data.lateAfter || '10:30', office: res.data.office, loading: false, error: '' }))
      .catch((err) => !cancelled && setState((s) => ({ ...s, loading: false, error: errMsg(err) })));
    return () => { cancelled = true; };
  }, [base, from, to, userId, reloadKey]);
  return state;
};

/* ======================================================================
   DAY VIEW — one date, everybody: present / late / absent
====================================================================== */
const DayView = ({ base, users, reloadKey, onRefresh }) => {
  const [date, setDate] = useState(today());
  const [userId, setUserId] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [collapsed, setCollapsed] = useState({});
  const { records, lateAfter, loading, error } = useAttendance(base, date, date, userId, reloadKey);
  const isToday = date === today();
  const sunday = isSunday(date);

  const rows = useMemo(() => {
    const lateMin = toMinutes(lateAfter);
    const grouped = groupSessions(records);
    return buildPeople(users, records)
      .filter((p) => !userId || p.id === userId)
      .map((p) => {
        const tracked = TRACKED.includes(p.role);
        const s = dayStatus({ sessions: grouped.get(`${p.id}|${date}`) || [], date, tracked, lateMin });
        return { ...p, tracked, ...s };
      })
      // Sunday is a weekly off: only show people who came in anyway
      .filter((r) => r.status !== 'absent' || (!sunday && r.tracked && !(r.joined && r.joined > date)));
  }, [records, users, date, lateAfter, userId, sunday]);

  const searched = useMemo(() => rows.filter((r) => matchesSearch(r, search)), [rows, search]);
  const counts = useMemo(() => {
    const c = { all: searched.length, present: 0, late: 0, absent: 0 };
    searched.forEach((r) => { c[r.status] += 1; });
    return c;
  }, [searched]);
  const visible = useMemo(() => searched.filter((r) => status === 'all' || r.status === status), [searched, status]);
  const depts = useMemo(() => byDepartment(visible), [visible]);
  const filtered = search.trim() || userId || status !== 'all';
  const clear = () => { setSearch(''); setStatus('all'); setUserId(''); };

  const chips = [
    ['all', 'All', counts.all],
    ['present', 'Present', counts.present],
    ['late', 'Late', counts.late],
    ['absent', isToday ? 'Not in yet' : 'Absent', counts.absent],
  ];

  return (
    <>
      <div className="aa-filters">
        <div className="aa-row">
          <span className="aa-label">When</span>
          <div className="aa-daypick">
            <button type="button" onClick={() => setDate(shiftKey(date, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button>
            <input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
            <button type="button" onClick={() => setDate(shiftKey(date, 1))} disabled={date >= today()} aria-label="Next day"><ChevronRight size={16} /></button>
          </div>
          <div className="aa-chips" role="group" aria-label="Quick day">
            <button type="button" className={date === today() ? 'active' : ''} onClick={() => setDate(today())}>Today</button>
            <button type="button" className={date === daysAgo(1) ? 'active' : ''} onClick={() => setDate(daysAgo(1))}>Last day</button>
          </div>
          <button type="button" className="btn-ghost aa-refresh" onClick={onRefresh}><RefreshCw size={15} /> Refresh</button>
        </div>
        <WhoFilters users={users} userId={userId} setUserId={setUserId} search={search} setSearch={setSearch}>
          <div className="aa-chips" role="group" aria-label="Status">
            {chips.map(([k, label, n]) => (
              <button key={k} type="button" className={`${status === k ? 'active' : ''} ${k}`} onClick={() => setStatus(k)}>{label} <i>{n}</i></button>
            ))}
          </div>
          {filtered && <button type="button" className="aa-clear" onClick={clear}>Clear filters</button>}
        </WhoFilters>
      </div>

      <p className="aa-scope">
        <CalendarClock size={15} /> <b>{fmtDayLong(date)}</b>
        {sunday ? <span> · Sunday is a weekly off, only people who logged in are listed</span> : <span> · Late means first login after {lateAfter}</span>}
      </p>

      <div className="aa-stats">
        <Kpi tone="all" icon={Users} value={loading ? '–' : counts.all} label="People" />
        <Kpi tone="present" icon={UserCheck} value={loading ? '–' : counts.present} label="Present on time" />
        <Kpi tone="late" icon={Clock} value={loading ? '–' : counts.late} label={`Late (after ${lateAfter})`} />
        <Kpi tone="absent" icon={UserX} value={loading ? '–' : counts.absent} label={isToday ? 'Not in yet' : 'Absent'} />
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : visible.length === 0 ? (
        <div className="glass-panel aa-empty">
          <Clock size={26} />
          <h3>Nothing to show</h3>
          <p className="muted">{filtered ? 'Nothing matches these filters for this day.' : sunday ? 'Nobody logged in on this Sunday.' : 'No people found.'}</p>
          {filtered && <button type="button" className="btn-ghost" onClick={clear}>Clear filters</button>}
        </div>
      ) : (
        <div className="aa-depts">
          {records.length >= 2000 && <p className="muted aa-limit">Showing the latest 2000 records for this day.</p>}
          {depts.map((dep) => {
            const hidden = Boolean(collapsed[dep.key]);
            const a = dep.rows.filter((r) => r.status === 'absent').length;
            const l = dep.rows.filter((r) => r.status === 'late').length;
            const extra = [l ? `${l} late` : '', a ? `${a} ${isToday ? 'not in yet' : 'absent'}` : ''].filter(Boolean).join(' · ');
            return (
              <section key={dep.key} className="aa-dept">
                <DeptHead dep={dep} hidden={hidden} extra={extra} onToggle={() => setCollapsed((c) => ({ ...c, [dep.key]: !c[dep.key] }))} />
                {!hidden && (
                  <div className="aa-table" role="table">
                    <Head cols={['Person', 'Status', 'First login', 'Last logout', 'Time in']} className="aa-cols-day" />
                    {dep.rows.map((r) => (
                      <div key={r.id} className={`aa-group row-${r.status}`} role="rowgroup">
                        <div className="aa-tr aa-cols-day" role="row">
                          <span className="aa-user" role="cell"><b>{r.name}</b><small>{r.email}</small></span>
                          <span role="cell"><StatusPill s={r} isToday={isToday} />{r.count > 1 && <small className="aa-note">{r.count} sessions</small>}</span>
                          <span className="aa-time" role="cell" data-label="First login">{r.first ? fmtTime(r.first) : <em>—</em>}</span>
                          <span className="aa-time" role="cell" data-label="Last logout">{r.last ? fmtTime(r.last) : <em>{r.first ? 'Still in' : '—'}</em>}</span>
                          <span className="aa-time" role="cell" data-label="Time in">{hm(r.minutes) || <em>—</em>}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
};

/* ======================================================================
   HISTORY VIEW — a whole month, per person: present / late / absent days
====================================================================== */
const HistoryView = ({ base, users, reloadKey, onRefresh }) => {
  const [month, setMonth] = useState(monthKey(0));
  const [userId, setUserId] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | late | absent
  const [collapsed, setCollapsed] = useState({});
  const [open, setOpen] = useState({});

  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const last = dayKey(new Date(y, m, 0));
  const to = last > today() ? today() : last;
  const { records, lateAfter, loading, error } = useAttendance(base, first, to, userId, reloadKey);

  const rows = useMemo(() => {
    const lateMin = toMinutes(lateAfter);
    const grouped = groupSessions(records);
    return buildPeople(users, records)
      .filter((p) => !userId || p.id === userId)
      .map((p) => {
        const tracked = TRACKED.includes(p.role);
        const start = p.joined && p.joined > first ? p.joined : first;
        const dates = tracked
          ? workingDays(start, to)
          : [...new Set(records.filter((r) => String(r.userId) === p.id).map((r) => dayKey(r.loginAt)))].sort();
        const days = dates.map((date) => ({ date, ...dayStatus({ sessions: grouped.get(`${p.id}|${date}`) || [], date, tracked, lateMin }) }));
        const c = { present: 0, late: 0, absent: 0 };
        days.forEach((d) => { c[d.status] += 1; });
        const done = days.filter((d) => d.minutes != null);
        return { ...p, tracked, days, ...c, total: days.length, avg: done.length ? Math.round(done.reduce((t, d) => t + d.minutes, 0) / done.length) : null };
      });
  }, [records, users, userId, first, to, lateAfter]);

  const searched = useMemo(() => rows.filter((r) => matchesSearch(r, search)), [rows, search]);
  const counts = useMemo(() => ({
    all: searched.length,
    late: searched.filter((r) => r.late > 0).length,
    absent: searched.filter((r) => r.absent > 0).length,
  }), [searched]);
  const visible = useMemo(
    () => searched.filter((r) => filter === 'all' || (filter === 'late' ? r.late > 0 : r.absent > 0)),
    [searched, filter]
  );
  const depts = useMemo(() => byDepartment(visible), [visible]);
  const totals = useMemo(() => visible.reduce((t, r) => ({ present: t.present + r.present, late: t.late + r.late, absent: t.absent + r.absent }), { present: 0, late: 0, absent: 0 }), [visible]);
  const filtered = search.trim() || userId || filter !== 'all';
  const clear = () => { setSearch(''); setFilter('all'); setUserId(''); };
  const chips = [['all', 'Everyone', counts.all], ['late', 'Was late', counts.late], ['absent', 'Was absent', counts.absent]];

  const renderPerson = (r) => {
    const expanded = Boolean(userId) || Boolean(open[r.id]);
    const attended = r.present + r.late;
    const pct = r.tracked && r.total ? Math.round((attended / r.total) * 100) : null;
    return (
      <div key={r.id} className="aa-group" role="rowgroup">
        <div className="aa-tr aa-cols-hist" role="row">
          <span className="aa-user" role="cell"><b>{r.name}</b><small>{r.email}</small></span>
          <span className="aa-strip" role="cell" aria-label="Month at a glance">
            {r.days.map((d) => <i key={d.date} className={d.status} title={`${fmtDayShort(d.date)} — ${d.status === 'absent' ? 'Absent' : d.status === 'late' ? `Late +${dur(d.lateBy)}` : 'Present'}`} />)}
          </span>
          <span role="cell" data-label="Present"><span className="aa-pill present">{r.present}</span></span>
          <span role="cell" data-label="Late"><span className={`aa-pill ${r.late ? 'late' : 'zero'}`}>{r.late}</span></span>
          <span role="cell" data-label="Absent"><span className={`aa-pill ${r.absent ? 'absent' : 'zero'}`}>{r.absent}</span></span>
          <span className="aa-time" role="cell" data-label="Attendance">{pct == null ? <em>—</em> : `${pct}%`}</span>
          <span role="cell">
            {!userId && (
              <button type="button" className="aa-toggle" aria-expanded={expanded} onClick={() => setOpen((o) => ({ ...o, [r.id]: !o[r.id] }))}>
                {expanded ? <>Hide days <ChevronUp size={14} /></> : <>View days <ChevronDown size={14} /></>}
              </button>
            )}
          </span>
        </div>
        {expanded && (
          <div className="aa-sub">
            <Head cols={['Date', 'Status', 'First login', 'Last logout', 'Time in']} className="aa-cols-day aa-sub-head" />
            {r.days.length === 0 && <p className="muted aa-sub-empty">No working days in this period.</p>}
            {[...r.days].reverse().map((d) => (
              <div key={d.date} className={`aa-tr aa-cols-day aa-sub-row row-${d.status}`} role="row">
                <span className="aa-user" role="cell"><b>{fmtDayShort(d.date)}</b></span>
                <span role="cell"><StatusPill s={d} isToday={d.date === today()} /></span>
                <span className="aa-time" role="cell" data-label="First login">{d.first ? fmtTime(d.first) : <em>—</em>}</span>
                <span className="aa-time" role="cell" data-label="Last logout">{d.last ? fmtTime(d.last) : <em>{d.first ? 'Still in' : '—'}</em>}</span>
                <span className="aa-time" role="cell" data-label="Time in">{hm(d.minutes) || <em>—</em>}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="aa-filters">
        <div className="aa-row">
          <span className="aa-label">Month</span>
          <div className="aa-daypick">
            <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <input type="month" value={month} max={monthKey(0)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
            <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= monthKey(0)} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
          <div className="aa-chips" role="group" aria-label="Quick month">
            <button type="button" className={month === monthKey(0) ? 'active' : ''} onClick={() => setMonth(monthKey(0))}>This month</button>
            <button type="button" className={month === monthKey(-1) ? 'active' : ''} onClick={() => setMonth(monthKey(-1))}>Last month</button>
          </div>
          <button type="button" className="btn-ghost aa-refresh" onClick={onRefresh}><RefreshCw size={15} /> Refresh</button>
        </div>
        <WhoFilters users={users} userId={userId} setUserId={setUserId} search={search} setSearch={setSearch}>
          <div className="aa-chips" role="group" aria-label="Show">
            {chips.map(([k, label, n]) => (
              <button key={k} type="button" className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>{label} <i>{n}</i></button>
            ))}
          </div>
          {filtered && <button type="button" className="aa-clear" onClick={clear}>Clear filters</button>}
        </WhoFilters>
      </div>

      <p className="aa-scope">
        <History size={15} /> <b>{monthLabel(month)}</b>
        <span> · Sundays excluded · Late means first login after {lateAfter}</span>
      </p>

      <div className="aa-stats">
        <Kpi tone="all" icon={Users} value={loading ? '–' : visible.length} label="People" />
        <Kpi tone="present" icon={UserCheck} value={loading ? '–' : totals.present} label="Present days (on time)" />
        <Kpi tone="late" icon={Clock} value={loading ? '–' : totals.late} label="Late days" />
        <Kpi tone="absent" icon={UserX} value={loading ? '–' : totals.absent} label="Absent days" />
      </div>

      <div className="aa-legend" aria-hidden="true">
        <span><i className="present" /> Present</span>
        <span><i className="late" /> Late</span>
        <span><i className="absent" /> Absent</span>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : visible.length === 0 ? (
        <div className="glass-panel aa-empty">
          <Clock size={26} />
          <h3>Nothing to show</h3>
          <p className="muted">{filtered ? 'Nothing matches these filters for this month.' : 'No attendance for this month.'}</p>
          {filtered && <button type="button" className="btn-ghost" onClick={clear}>Clear filters</button>}
        </div>
      ) : (
        <div className="aa-depts">
          {records.length >= 2000 && <p className="muted aa-limit">Showing the latest 2000 records for this month. Pick a person to see every day.</p>}
          {depts.map((dep) => {
            const hidden = Boolean(collapsed[dep.key]);
            return (
              <section key={dep.key} className="aa-dept">
                <DeptHead dep={dep} hidden={hidden} onToggle={() => setCollapsed((c) => ({ ...c, [dep.key]: !c[dep.key] }))} />
                {!hidden && (
                  <div className="aa-table" role="table">
                    <Head cols={['Person', 'Month at a glance', 'Present', 'Late', 'Absent', 'Attendance', '']} className="aa-cols-hist" />
                    {dep.rows.map(renderPerson)}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
};

/* ======================================================================
   OVERVIEW — everybody together: one grid, people x days of the month
====================================================================== */
const OverviewView = ({ base, users, reloadKey, onRefresh }) => {
  const [month, setMonth] = useState(monthKey(0));
  const [dept, setDept] = useState('');
  const [search, setSearch] = useState('');

  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const last = dayKey(new Date(y, m, 0));
  const to = last > today() ? today() : last;
  const allDates = useMemo(() => {
    const out = [];
    for (let k = first; k <= last; k = shiftKey(k, 1)) out.push(k);
    return out;
  }, [first, last]);
  const { records, lateAfter, loading, error } = useAttendance(base, first, to, '', reloadKey);

  const rows = useMemo(() => {
    const lateMin = toMinutes(lateAfter);
    const grouped = groupSessions(records);
    return buildPeople(users, records).map((p) => {
      const tracked = TRACKED.includes(p.role);
      const cells = {};
      const c = { present: 0, late: 0, absent: 0 };
      allDates.forEach((date) => {
        if (date > to || isSunday(date) || (p.joined && p.joined > date)) return;
        const sessions = grouped.get(`${p.id}|${date}`) || [];
        if (!tracked && !sessions.length) return;
        const s = dayStatus({ sessions, date, tracked, lateMin });
        cells[date] = s;
        c[s.status] += 1;
      });
      const total = c.present + c.late + c.absent;
      return { ...p, tracked, cells, ...c, pct: tracked && total ? Math.round(((c.present + c.late) / total) * 100) : null };
    });
  }, [records, users, allDates, to, lateAfter]);

  const visible = useMemo(
    () => rows.filter((r) => (!dept || r.role === dept) && matchesSearch(r, search)),
    [rows, dept, search]
  );
  const depts = useMemo(() => byDepartment(visible), [visible]);
  const totals = useMemo(() => visible.reduce((t, r) => ({ present: t.present + r.present, late: t.late + r.late, absent: t.absent + r.absent }), { present: 0, late: 0, absent: 0 }), [visible]);
  // per-day head count across everyone shown
  const perDay = useMemo(() => {
    const out = {};
    allDates.forEach((d) => { out[d] = { present: 0, late: 0, absent: 0 }; });
    visible.forEach((r) => Object.entries(r.cells).forEach(([d, s]) => { out[d][s.status] += 1; }));
    return out;
  }, [visible, allDates]);
  const deptOptions = useMemo(() => DEPTS.filter((d) => rows.some((r) => r.role === d)), [rows]);
  const attended = totals.present + totals.late;
  const overall = attended + totals.absent ? Math.round((attended / (attended + totals.absent)) * 100) : null;
  const filtered = dept || search.trim();

  const tip = (r, d, s) => `${r.name} · ${fmtDayShort(d)} — ${s.status === 'absent' ? 'Absent' : s.status === 'late' ? `Late +${dur(s.lateBy)} (in ${fmtTime(s.first)})` : `Present (in ${fmtTime(s.first)})`}`;

  return (
    <>
      <div className="aa-filters">
        <div className="aa-row">
          <span className="aa-label">Month</span>
          <div className="aa-daypick">
            <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <input type="month" value={month} max={monthKey(0)} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
            <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= monthKey(0)} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
          <div className="aa-chips" role="group" aria-label="Quick month">
            <button type="button" className={month === monthKey(0) ? 'active' : ''} onClick={() => setMonth(monthKey(0))}>This month</button>
            <button type="button" className={month === monthKey(-1) ? 'active' : ''} onClick={() => setMonth(monthKey(-1))}>Last month</button>
          </div>
          <button type="button" className="btn-ghost aa-refresh" onClick={onRefresh}><RefreshCw size={15} /> Refresh</button>
        </div>
        <div className="aa-row">
          <span className="aa-label">Show</span>
          <select className="aa-user-select" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
            <option value="">All departments</option>
            {deptOptions.map((d) => <option key={d} value={d}>{roleName(d)}</option>)}
          </select>
          <div className="aa-search">
            <Search size={15} />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email…" aria-label="Search name or email" />
            {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}
          </div>
          {filtered && <button type="button" className="aa-clear" onClick={() => { setDept(''); setSearch(''); }}>Clear filters</button>}
        </div>
      </div>

      <p className="aa-scope">
        <LayoutGrid size={15} /> <b>{monthLabel(month)}</b>
        <span> · Everyone in one view · Sundays excluded · Late means first login after {lateAfter}</span>
      </p>

      <div className="aa-stats">
        <Kpi tone="all" icon={Users} value={loading ? '–' : visible.length} label={overall == null ? 'People' : `People · ${overall}% attendance`} />
        <Kpi tone="present" icon={UserCheck} value={loading ? '–' : totals.present} label="Present days (on time)" />
        <Kpi tone="late" icon={Clock} value={loading ? '–' : totals.late} label="Late days" />
        <Kpi tone="absent" icon={UserX} value={loading ? '–' : totals.absent} label="Absent days" />
      </div>

      <div className="aa-legend" aria-hidden="true">
        <span><i className="present" /> P · Present</span>
        <span><i className="late" /> L · Late</span>
        <span><i className="absent" /> A · Absent</span>
        <span><i className="off" /> Sunday / not applicable</span>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : visible.length === 0 ? (
        <div className="glass-panel aa-empty">
          <Clock size={26} />
          <h3>Nothing to show</h3>
          <p className="muted">{filtered ? 'Nothing matches these filters.' : 'No attendance for this month.'}</p>
        </div>
      ) : (
        <>
          {records.length >= 2000 && <p className="muted aa-limit">Showing the latest 2000 records for this month, so some days may look absent. Pick one department to see more.</p>}
          <div className="aa-matrix-wrap">
            <table className="aa-matrix">
              <thead>
                <tr>
                  <th className="aa-m-name">Person</th>
                  {allDates.map((d) => (
                    <th key={d} className={`aa-m-day ${isSunday(d) ? 'off' : ''} ${d === today() ? 'now' : ''}`} title={fmtDayShort(d)}>
                      <b>{Number(d.slice(8))}</b><small>{new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'narrow' })}</small>
                    </th>
                  ))}
                  <th className="aa-m-sum p">P</th><th className="aa-m-sum l">L</th><th className="aa-m-sum a">A</th><th className="aa-m-sum">%</th>
                </tr>
              </thead>
              <tbody>
                {depts.map((dep) => (
                  <Fragment key={dep.key}>
                    <tr className="aa-m-dept"><td colSpan={allDates.length + 5}><Building2 size={14} /> {dep.label} <small>· {dep.rows.length}</small></td></tr>
                    {dep.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="aa-m-name"><b>{r.name}</b></td>
                        {allDates.map((d) => {
                          const s = r.cells[d];
                          return (
                            <td key={d} className={`aa-m-cell ${s ? s.status : isSunday(d) ? 'off' : 'none'}`} title={s ? tip(r, d, s) : undefined}>
                              {s ? (s.status === 'absent' ? 'A' : s.status === 'late' ? 'L' : 'P') : ''}
                            </td>
                          );
                        })}
                        <td className="aa-m-sum p">{r.present}</td>
                        <td className="aa-m-sum l">{r.late}</td>
                        <td className="aa-m-sum a">{r.absent}</td>
                        <td className="aa-m-sum">{r.pct == null ? '—' : `${r.pct}%`}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                {[['present', 'Present', 'p'], ['late', 'Late', 'l'], ['absent', 'Absent', 'a']].map(([k, label, cls]) => (
                  <tr key={k} className={`aa-m-foot ${cls}`}>
                    <td className="aa-m-name">{label} each day</td>
                    {allDates.map((d) => <td key={d} className="aa-m-cell foot">{isSunday(d) || d > to ? '' : perDay[d][k] || '·'}</td>)}
                    <td className="aa-m-sum" colSpan={4}>{k === 'present' ? totals.present : k === 'late' ? totals.late : totals.absent}</td>
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        </>
      )}
    </>
  );
};

/* ======================================================================
   PAGE — used by the admin (everyone), the operation manager and the
   reporting manager (only their team). `base` is the API prefix.
====================================================================== */
const AdminAttendance = ({ base = '/admin', label = 'ADMINISTRATION' }) => {
  const [tab, setTab] = useState('day');
  const [users, setUsers] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [office, setOffice] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`${base}/users`)
      .then((res) => !cancelled && setUsers(res.data.users.map((u) => ({ ...u, role: String(u.role || '').toLowerCase() }))))
      .catch(() => {});
    api
      .get(`${base}/attendance`, { params: { from: today(), to: today(), limit: 1 } })
      .then((res) => !cancelled && setOffice(res.data.office))
      .catch(() => {});
    return () => { cancelled = true; };
  }, [base]);

  const refresh = () => setReloadKey((k) => k + 1);

  return (
    <div className="dashboard-content scrollable">
      <div className="page-header">
        <div>
          <span className="page-label">{label}</span>
          <h1>Attendance</h1>
          <p>
            See who is present, late or absent: one day, one person's history, or everyone together.
            {office?.configured
              ? ` Staff can log in only within ${office.radius} m of the office.`
              : ' Office location is not configured yet (set OFFICE_LAT / OFFICE_LNG in backend/.env).'}
          </p>
        </div>
      </div>

      <div className="aa-tabs" role="tablist" aria-label="Attendance view">
        <button type="button" role="tab" aria-selected={tab === 'day'} className={tab === 'day' ? 'active' : ''} onClick={() => setTab('day')}>
          <CalendarClock size={15} /> Day
        </button>
        <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
          <History size={15} /> History
        </button>
        <button type="button" role="tab" aria-selected={tab === 'overview'} className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>
          <LayoutGrid size={15} /> Overview
        </button>
      </div>

      {tab === 'day' && <DayView base={base} users={users} reloadKey={reloadKey} onRefresh={refresh} />}
      {tab === 'history' && <HistoryView base={base} users={users} reloadKey={reloadKey} onRefresh={refresh} />}
      {tab === 'overview' && <OverviewView base={base} users={users} reloadKey={reloadKey} onRefresh={refresh} />}
    </div>
  );
};

export default AdminAttendance;
