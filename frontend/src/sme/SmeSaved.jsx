import { useEffect, useMemo, useState } from 'react';
import { Bookmark } from 'lucide-react';
import api from '../api';
import { errMsg, fmtDateTime, fmtDay, periodLabel, todayStr, typeLabel } from '../sopUtils';
import SavedFilters from './saved/SavedFilters';
import SavedGroup from './saved/SavedGroup';
import {
  EMPTY_FILTERS,
  buildHistory,
  filterHistory,
  groupHistory,
  sortHistory,
  summarize,
  toCsv,
  uniqueCompanies,
} from './saved/savedUtils';
import '../style.css';
import '../styles/smesaved.css';

// Every SOP the user has ticked (saved automatically from the dashboard).
// Also used by the SMI workspace (SmiSaved passes base="/smi").
const SmeSaved = ({ base = '/sme', workspace = 'SME WORKSPACE' }) => {
  const [assigned, setAssigned] = useState(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`${base}/sop-assignments`, { params: { today: todayStr() } })
      .then((res) => !cancelled && setAssigned(res.data.assignments))
      .catch((err) => !cancelled && setError(errMsg(err)));
    return () => {
      cancelled = true;
    };
  }, [base]);

  const today = todayStr();
  const history = useMemo(() => buildHistory(assigned || []), [assigned]);
  const companies = useMemo(() => uniqueCompanies(history), [history]);
  const stats = useMemo(() => summarize(history, today), [history, today]);

  // Everything except the type tab, so each tab's count shows what you would get by clicking it.
  const scoped = useMemo(() => filterHistory(history, { ...filters, type: 'all' }, today), [history, filters, today]);
  const typeCounts = useMemo(() => {
    const c = { all: scoped.length, daily: 0, weekly: 0, monthly: 0 };
    for (const h of scoped) c[h.sop.type] = (c[h.sop.type] || 0) + 1;
    return c;
  }, [scoped]);
  const shown = useMemo(() => (filters.type === 'all' ? scoped : scoped.filter((h) => h.sop.type === filters.type)), [scoped, filters.type]);
  const groups = useMemo(() => groupHistory(sortHistory(shown, filters.sort), filters.groupBy, today), [shown, filters.sort, filters.groupBy, today]);

  const updateFilters = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const clearFilters = () => updateFilters({ type: 'all', query: '', company: 'all', range: 'all' });

  const exportCsv = () => {
    const csv = toCsv(sortHistory(shown, filters.sort), { periodLabel, fmtDay, fmtDateTime, typeLabel });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `saved-sops-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="dashboard-content scrollable">
      <div className="page-header">
        <div>
          <span className="page-label">{workspace}</span>
          <h1>Saved</h1>
          <p>Every SOP you have ticked is saved here automatically.</p>
        </div>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      {!assigned ? (
        !error && <p className="muted">Loading…</p>
      ) : history.length === 0 ? (
        <div className="glass-panel sv-empty">
          <Bookmark size={28} />
          <p className="muted">Nothing saved yet. Tick an SOP on your dashboard and it appears here.</p>
        </div>
      ) : (
        <>
          <div className="sv-stats">
            <div className="sv-stat"><b>{stats.total}</b><span>Total saved</span></div>
            <div className="sv-stat"><b>{stats.week}</b><span>Last 7 days</span></div>
            <div className="sv-stat"><b>{stats.month}</b><span>This month</span></div>
            <div className="sv-stat"><b>{stats.companies}</b><span>Companies</span></div>
          </div>

          <SavedFilters
            filters={filters}
            companies={companies}
            typeCounts={typeCounts}
            shown={shown.length}
            total={history.length}
            onChange={updateFilters}
            onClear={clearFilters}
            onExport={exportCsv}
          />

          {shown.length === 0 ? (
            <div className="glass-panel sv-empty">
              <p className="muted">Nothing matches your filters.</p>
              <button type="button" className="btn-ghost" onClick={clearFilters}>Clear filters</button>
            </div>
          ) : (
            <div className="sv-groups">
              {groups.map((g) => (
                <SavedGroup key={g.key} group={g} byCompany={filters.groupBy === 'company'} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SmeSaved;
