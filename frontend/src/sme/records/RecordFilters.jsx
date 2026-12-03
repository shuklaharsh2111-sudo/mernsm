import { Search, X } from 'lucide-react';
import { SORTS, filtersActive, monthLabel } from './recordsUtils';

// Search + company / month / sort controls. `filters` is the whole filter object, `onChange` gets a partial update.
export default function RecordFilters({ filters, companies, months, onChange, onClear, shown, total }) {
  const active = filtersActive(filters);

  return (
    <div className="rc-toolbar">
      <label className="search-box">
        <Search size={16} />
        <input
          value={filters.query}
          placeholder="Search subject, company, attendee or point"
          aria-label="Search records"
          onChange={(e) => onChange({ query: e.target.value })}
        />
      </label>

      <select className="rc-select" aria-label="Company" value={filters.company} onChange={(e) => onChange({ company: e.target.value })}>
        <option value="all">All companies</option>
        {companies.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>

      <select className="rc-select" aria-label="Month" value={filters.month} onChange={(e) => onChange({ month: e.target.value })}>
        <option value="all">All months</option>
        {months.map((m) => (
          <option key={m} value={m}>{monthLabel(m)}</option>
        ))}
      </select>

      <select className="rc-select" aria-label="Sort" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value })}>
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>

      {active && (
        <button type="button" className="btn-ghost rc-clear" onClick={onClear}>
          <X size={13} /> Clear
        </button>
      )}

      <span className="rc-count muted" aria-live="polite">{shown} of {total}</span>
    </div>
  );
}
