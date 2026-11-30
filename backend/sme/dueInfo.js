// A creative's planned date is its due date. When a designer is on it, the due date is for the DESIGN OUTPUT:
// the first upload counts (later versions after a redo don't reset it). All days are compared in IST.
const IST_DAY = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const DAY_MS = 86400000;

export const deliveryInfo = (c) => {
  const out = c?.designOutput;
  // the day the designer was given the creative: if that is already past the due date, the lateness is explained by it
  const assignedDay = c?.assignedAt ? IST_DAY(c.assignedAt) : null;
  const assignedAfterDue = !!(assignedDay && c.date && assignedDay > c.date);
  const base = { delivered: false, at: null, day: null, late: false, daysLate: 0, assignedDay, assignedAfterDue };
  if (!out || !out.url) return base;
  const first = out.history?.[0]?.uploadedAt || out.uploadedAt; // history is oldest first
  if (!first || !c.date) return { ...base, delivered: true, at: first || null, day: first ? IST_DAY(first) : null };
  const day = IST_DAY(first);
  const daysLate = Math.max(0, Math.round((Date.parse(day) - Date.parse(c.date)) / DAY_MS));
  return { ...base, delivered: true, at: first, day, late: daysLate > 0, daysLate };
};

// ---- Per-version due dates ----
// Every design version has its own due date: v1 uses the creative's date, each redo gets the date set with the redo request.
// A version's lateness is judged against ITS OWN due date, so older versions keep showing theirs when a later redo is delayed.
export const DUE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const tomorrowIST = () => IST_DAY(Date.now() + DAY_MS);
// Date given with a redo request, or a default of the next day (IST) when none is given.
export const redoDueFrom = (value) => (DUE_RE.test(String(value || '')) ? String(value) : tomorrowIST());

export const versionDue = (entry, creative) => {
  const dueDate = entry?.dueDate || (!entry?.version || entry.version === 1 ? creative?.date : '') || '';
  const day = entry?.uploadedAt ? IST_DAY(entry.uploadedAt) : null;
  if (!dueDate || !day) return { dueDate, deliveredDay: day, late: false, daysLate: 0 };
  const daysLate = Math.max(0, Math.round((Date.parse(day) - Date.parse(dueDate)) / DAY_MS));
  return { dueDate, deliveredDay: day, late: daysLate > 0, daysLate };
};
