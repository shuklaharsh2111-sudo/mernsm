import { useEffect, useMemo, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import api from '../api';
import { errMsg, todayStr } from '../sopUtils';
import RecordFilters from './records/RecordFilters';
import RecordList from './records/RecordList';
import RecordDetail from './records/RecordDetail';
import {
  EMPTY_FILTERS,
  filterRecords,
  groupRecords,
  monthKey,
  sortRecords,
  summarize,
  uniqueCompanies,
  uniqueMonths,
} from './records/recordsUtils';
import '../style.css';
import '../styles/mom.css';
import '../styles/smerecords.css';

// Approved MOMs, saved with all their details.
// Layout: filters on top, grouped list on the left, the selected record on the right
// (on small screens it is list first, then the record full-width with a back button).
const SmeRecords = () => {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // small screens only

  useEffect(() => {
    let cancelled = false;
    api
      .get('/sme/records')
      .then((res) => !cancelled && setRecords(res.data.records))
      .catch((err) => !cancelled && setError(errMsg(err)));
    return () => {
      cancelled = true;
    };
  }, []);

  const companies = useMemo(() => uniqueCompanies(records || []), [records]);
  const months = useMemo(() => uniqueMonths(records || []), [records]);
  const stats = useMemo(() => summarize(records || [], monthKey(todayStr())), [records]);

  const shown = useMemo(() => sortRecords(filterRecords(records || [], filters), filters.sort), [records, filters]);
  const groups = useMemo(() => groupRecords(shown, filters.sort), [shown, filters.sort]);

  // Open record: the one clicked, otherwise the first one in the list.
  const selected = shown.find((r) => r.id === selectedId) || shown[0] || null;
  const showDetail = detailOpen && shown.some((r) => r.id === selectedId);

  const updateFilters = (patch) => {
    setFilters((f) => ({ ...f, ...patch }));
    setDetailOpen(false);
  };
  const clearFilters = () => updateFilters({ query: '', company: 'all', month: 'all' });
  const openRecord = (id) => {
    setSelectedId(id);
    setDetailOpen(true);
  };

  return (
    <div className="dashboard-content scrollable">
      <div className="page-header">
        <div>
          <span className="page-label">SME WORKSPACE</span>
          <h1>Records</h1>
          <p>Minutes of meeting approved by the admin are saved here with all their details.</p>
        </div>
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}

      {!records ? (
        !error && <p className="muted">Loading…</p>
      ) : records.length === 0 ? (
        <div className="glass-panel rc-empty">
          <FolderOpen size={28} />
          <p className="muted">No approved MOMs yet. They appear here once the admin approves them.</p>
        </div>
      ) : (
        <>
          <div className="rc-stats">
            <div className="rc-stat"><b>{stats.total}</b><span>Approved records</span></div>
            <div className="rc-stat"><b>{stats.companies}</b><span>Companies</span></div>
            <div className="rc-stat"><b>{stats.thisMonth}</b><span>Held this month</span></div>
            <div className="rc-stat"><b>{stats.recorded}</b><span>With recording</span></div>
          </div>

          <RecordFilters
            filters={filters}
            companies={companies}
            months={months}
            onChange={updateFilters}
            onClear={clearFilters}
            shown={shown.length}
            total={records.length}
          />

          {shown.length === 0 ? (
            <div className="glass-panel rc-empty">
              <p className="muted">No records match your filters.</p>
              <button type="button" className="btn-ghost" onClick={clearFilters}>Clear filters</button>
            </div>
          ) : (
            <div className={`rc-layout${showDetail ? ' detail-open' : ''}`}>
              <div className="rc-list-col">
                <RecordList groups={groups} selectedId={selected?.id} onSelect={openRecord} />
              </div>
              <div className="rc-detail-col">
                {selected && <RecordDetail key={selected.id} record={selected} onBack={() => setDetailOpen(false)} />}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SmeRecords;
