import { fmtDay } from '../sopUtils';

// Due date of ONE design version, with how that version was delivered against its own due date.
// v1 is due on the creative's date; every redo has its own due date, so older versions keep theirs.
// `v` needs { dueDate, deliveredDay, late, daysLate } (the backend adds these to every version).
const word = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export default function VersionDue({ v, pending = false, style }) {
  if (!v?.dueDate) return null;
  const delivered = !!v.deliveredDay;
  const tone = delivered ? (v.late ? 'late' : 'ontime') : 'pending';
  const colors = {
    late: { bg: 'rgba(239,68,68,.16)', fg: '#ff8a8a' },
    ontime: { bg: 'rgba(52,211,153,.16)', fg: '#6ee7b7' },
    pending: { bg: 'rgba(250,204,21,.16)', fg: '#fde047' },
  }[tone];
  const text = !delivered || pending
    ? `Due ${fmtDay(v.dueDate)}`
    : v.late
      ? `Due ${fmtDay(v.dueDate)} · delivered ${word(v.daysLate)} late`
      : `Due ${fmtDay(v.dueDate)} · delivered on time`;
  return (
    <span
      title={v.late ? 'This version was uploaded after its due date' : 'Due date of this version'}
      style={{ display: 'inline-block', padding: '1px 8px', borderRadius: 999, background: colors.bg, color: colors.fg, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', ...style }}
    >
      {text}
    </span>
  );
}
