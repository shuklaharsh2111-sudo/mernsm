// Pure helpers for the Saved page (no React, easy to test).
// A "saved" entry is one tick of one SOP: { key, at, day, period, sop }.

export const RANGES = [
  { value: 'all', label: 'All time' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
];
export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];
export const GROUPS = [
  { value: 'date', label: 'Group by date' },
  { value: 'company', label: 'Group by company' },
];
export const EMPTY_FILTERS = { type: 'all', query: '', company: 'all', range: 'all', sort: 'newest', groupBy: 'date' };

const pad = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// ISO timestamp -> the viewer's local day 'YYYY-MM-DD' ('' if invalid)
export const localDay = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : dayOf(d);
};

export const addDays = (key, n) => {
  const [y, m, d] = key.split('-').map(Number);
  return dayOf(new Date(y, m - 1, d + n));
};

// 'YYYY-MM-DD' -> 'Today' / 'Yesterday' / 'Mon, 30 Nov 2026'
export const dayLabel = (key, today) => {
  if (!key) return 'Unknown date';
  if (key === today) return 'Today';
  if (key === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  // built in two parts so it matches the rest of the app ('27 Nov 2026'), not 'Fri, 27 Nov, 2026'
  const weekday = date.toLocaleDateString('en-IN', { weekday: 'short' });
  return `${weekday}, ${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
};

export const fmtTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
};

const companyName = (h) => h.sop.company?.name || 'Removed company';

// assignments (from the API) -> flat list of ticks, newest first
export const buildHistory = (assignments) =>
  assignments
    .flatMap((a) => (a.completions || []).map((c) => ({ key: `${a.id}-${c.period}`, at: c.at, day: localDay(c.at), period: c.period, sop: a })))
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at));

export const inRange = (day, range, today) => {
  if (range === 'week') return day >= addDays(today, -6) && day <= today;
  if (range === 'month') return day.slice(0, 7) === today.slice(0, 7);
  return true;
};

export const filtersActive = (f) => f.type !== 'all' || f.query.trim() !== '' || f.company !== 'all' || f.range !== 'all';

export const filterHistory = (history, { type, query, company, range }, today) => {
  const q = query.trim().toLowerCase();
  return history.filter(
    (h) =>
      (type === 'all' || h.sop.type === type) &&
      (company === 'all' || companyName(h) === company) &&
      inRange(h.day, range, today) &&
      (!q || `${companyName(h)} ${h.sop.text}`.toLowerCase().includes(q))
  );
};

export const sortHistory = (list, sort) => {
  const out = [...list];
  const dir = sort === 'oldest' ? 1 : -1;
  return out.sort((a, b) => dir * (Date.parse(a.at) - Date.parse(b.at)));
};

// -> [{ key, label, items }]. By saved day (in the order given) or by company A-Z.
export const groupHistory = (sorted, groupBy, today) => {
  const groups = [];
  const index = new Map();
  for (const h of sorted) {
    const key = groupBy === 'company' ? companyName(h) : h.day;
    if (!index.has(key)) {
      const g = { key, label: groupBy === 'company' ? key : dayLabel(key, today), items: [] };
      index.set(key, g);
      groups.push(g);
    }
    index.get(key).items.push(h);
  }
  if (groupBy === 'company') groups.sort((a, b) => a.label.localeCompare(b.label));
  return groups;
};

export const uniqueCompanies = (history) => [...new Set(history.map(companyName))].sort((a, b) => a.localeCompare(b));

export const summarize = (history, today) => ({
  total: history.length,
  week: history.filter((h) => inRange(h.day, 'week', today)).length,
  month: history.filter((h) => inRange(h.day, 'month', today)).length,
  companies: new Set(history.map(companyName)).size,
});

// ---- CSV export (opens cleanly in Excel) ----
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formulas from running
  return `"${s.replace(/"/g, '""')}"`;
};

export const toCsv = (list, { periodLabel, fmtDay, fmtDateTime, typeLabel }) => {
  const head = ['Saved on', 'Company', 'Type', 'SOP', 'Done for', 'SOP date', 'Assigned by'];
  const rows = list.map((h) => [
    fmtDateTime(h.at),
    companyName(h),
    typeLabel(h.sop.type),
    h.sop.text,
    periodLabel(h.sop.type, h.period),
    fmtDay(h.sop.date),
    h.sop.assignedBy?.name || '',
  ]);
  return '\uFEFF' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
};
