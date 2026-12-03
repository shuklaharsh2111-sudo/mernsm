import { Download, Search, X } from 'lucide-react';
import { SOP_TYPES } from '../../sopUtils';
import { GROUPS, RANGES, SORTS, filtersActive } from './savedUtils';

// Type tabs (with counts) + search, company, range, sort, grouping, clear and export.
// `typeCounts` is { all, daily, weekly, monthly } for the other filters currently applied.
export default function SavedFilters({ filters, companies, typeCounts, shown, total, onChange, onClear, onExport }) {
  const active = filtersActive(filters);

  return (
    <>
      <div className="sop-tabs" role="tablist" aria-label="SOP type">
        {[{ value: 'all', label: 'All' }, ...SOP_TYPES].map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={filters.type === t.value}
            className={filters.type === t.value ? 'active' : ''}
            onClick={() => onChange({ type: t.value })}
          >
            {t.label} ({typeCounts[t.value] || 0})
          </button>
        ))}
      </div>

      <div className="sv-toolbar">
        <label className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search company or SOP text…"
            aria-label="Search saved SOPs"
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
          />
        </label>

        <select className="sv-select" aria-label="Company" value={filters.company} onChange={(e) => onChange({ company: e.target.value })}>
          <option value="all">All companies</option>
          {companies.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select className="sv-select" aria-label="Saved when" value={filters.range} onChange={(e) => onChange({ range: e.target.value })}>
          {RANGES.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>

        <select className="sv-select" aria-label="Sort" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value })}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>

        <select className="sv-select" aria-label="Grouping" value={filters.groupBy} onChange={(e) => onChange({ groupBy: e.target.value })}>
          {GROUPS.map((g) => (
            <option key={g.value} value={g.value}>{g.label}</option>
          ))}
        </select>

        {active && (
          <button type="button" className="btn-ghost sv-btn" onClick={onClear}>
            <X size={13} /> Clear
          </button>
        )}
        <button type="button" className="btn-ghost sv-btn" onClick={onExport} disabled={shown === 0} title="Download the list below as a CSV file">
          <Download size={13} /> Export CSV
        </button>

        <span className="sv-count muted" aria-live="polite">{shown} of {total} saved</span>
      </div>
    </>
  );
}
