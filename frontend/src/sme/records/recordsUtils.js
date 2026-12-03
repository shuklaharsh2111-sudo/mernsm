// Pure helpers for the SME Records page (no React, easy to test).

export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'company', label: 'Company A–Z' },
];

export const EMPTY_FILTERS = { query: '', company: 'all', month: 'all', sort: 'newest' };

// 'YYYY-MM-DD' -> 'YYYY-MM'
export const monthKey = (d) => (d || '').slice(0, 7);

// 'YYYY-MM' -> 'December 2026'
export const monthLabel = (k) => {
  if (!k) return 'No date';
  const [y, m] = k.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

const stamp = (r) => `${r.date || ''} ${r.time || ''}`;
const companyName = (r) => r.company?.name || 'Removed company';

// Words a search should look inside: subject, company, attendee names and the points discussed.
const haystack = (r) =>
  [
    r.subject,
    companyName(r),
    ...(r.attendees || []).map((a) => a.name),
    ...(r.mom?.points || []),
  ]
    .join(' ')
    .toLowerCase();

export const filtersActive = (f) => f.query.trim() !== '' || f.company !== 'all' || f.month !== 'all';

export const filterRecords = (records, { query, company, month }) => {
  const q = query.trim().toLowerCase();
  return records.filter(
    (r) =>
      (company === 'all' || companyName(r) === company) &&
      (month === 'all' || monthKey(r.date) === month) &&
      (!q || haystack(r).includes(q))
  );
};

export const sortRecords = (records, sort) => {
  const list = [...records];
  if (sort === 'oldest') return list.sort((a, b) => stamp(a).localeCompare(stamp(b)));
  if (sort === 'company') {
    return list.sort((a, b) => companyName(a).localeCompare(companyName(b)) || stamp(b).localeCompare(stamp(a)));
  }
  return list.sort((a, b) => stamp(b).localeCompare(stamp(a)));
};

// Sorted records -> [{ key, label, items }]. By month normally, by company when sorting by company.
export const groupRecords = (sorted, sort) => {
  const groups = [];
  const index = new Map();
  for (const r of sorted) {
    const key = sort === 'company' ? companyName(r) : monthKey(r.date);
    const label = sort === 'company' ? key : monthLabel(key);
    if (!index.has(key)) {
      const g = { key, label, items: [] };
      index.set(key, g);
      groups.push(g);
    }
    index.get(key).items.push(r);
  }
  return groups;
};

export const uniqueCompanies = (records) => [...new Set(records.map(companyName))].sort((a, b) => a.localeCompare(b));

export const uniqueMonths = (records) =>
  [...new Set(records.map((r) => monthKey(r.date)).filter(Boolean))].sort().reverse();

export const hasRecording = (r) => r.recording?.status === 'ready';

export const summarize = (records, thisMonth) => ({
  total: records.length,
  companies: new Set(records.map(companyName)).size,
  thisMonth: records.filter((r) => monthKey(r.date) === thisMonth).length,
  recorded: records.filter(hasRecording).length,
});
