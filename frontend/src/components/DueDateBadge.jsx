import { fmtDay, todayStr } from '../sopUtils';

// A creative's planned date is its due date.
//  - With a designer on it, the due date is for the design output: uploaded after the date => "Delivered <day> · N days late";
//    not uploaded yet and the date has passed => "Overdue".
//  - Without a designer, a creative that is still not approved after its date is "Overdue".
// Pass `creative` (needs date, status, delivery, assignedDesigner) or just `date` + `status`.
// chipOnly: show only the chip (for places that already print the date).
// detail:   also show on-time deliveries and why a late one may not be the designer's fault (assigned after the due date).
const daysBetween = (from, to) => Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000);
const word = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

export const dueState = (creative) => {
  const { date, status, delivery, assignedDesigner } = creative || {};
  if (!date) return null;
  const today = todayStr();
  const hasDesigner = !!assignedDesigner || !!delivery?.delivered;
  if (hasDesigner) {
    if (delivery?.delivered) {
      const when = delivery.day ? fmtDay(delivery.day) : '';
      if (delivery.late) return { kind: 'late', text: `Delivered${when ? ` ${when}` : ''} · ${word(delivery.daysLate)} late`, note: delivery.assignedAfterDue && delivery.assignedDay ? `Assigned to the designer on ${fmtDay(delivery.assignedDay)}, after the due date` : '' };
      return { kind: 'ontime', text: `Delivered${when ? ` ${when}` : ''} · on time`, note: '' };
    }
    if (date < today) return { kind: 'overdue', text: `Overdue · ${word(daysBetween(date, today))} · design not delivered`, note: delivery?.assignedAfterDue && delivery.assignedDay ? `Assigned to the designer on ${fmtDay(delivery.assignedDay)}, after the due date` : '' };
    return null;
  }
  if (status !== 'approved' && date < today) return { kind: 'overdue', text: `Overdue · ${word(daysBetween(date, today))}`, note: '' };
  return null;
};

export const isCreativeOverdue = (c) => {
  const s = dueState(c);
  return !!s && s.kind !== 'ontime';
};

const COLORS = {
  late: { bg: 'rgba(239,68,68,.16)', fg: '#ff8a8a' },
  overdue: { bg: 'rgba(239,68,68,.16)', fg: '#ff8a8a' },
  ontime: { bg: 'rgba(52,211,153,.16)', fg: '#6ee7b7' },
};

export default function DueDateBadge({ creative, date, status, showLabel = true, chipOnly = false, detail = false }) {
  const c = creative || { date, status };
  if (!c.date) return null;
  const state = dueState(c);
  const shown = state && (state.kind !== 'ontime' || detail) ? state : null;
  const chip = shown && (
    <span
      title={shown.kind === 'late' ? 'The designer uploaded the output after the due date' : shown.kind === 'ontime' ? 'Delivered by the due date' : 'Not completed by its due date'}
      style={{ display: 'inline-block', padding: '1px 8px', borderRadius: 999, background: COLORS[shown.kind].bg, color: COLORS[shown.kind].fg, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}
    >
      {shown.text}
    </span>
  );
  const note = detail && shown?.note ? <small style={{ display: 'block', opacity: 0.7, marginTop: 2 }}>{shown.note}</small> : null;
  if (chipOnly) return shown ? <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start' }}>{chip}{note}</span> : null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <span title="Due date">{showLabel ? 'Due ' : ''}{fmtDay(c.date)}</span>
      {chip}
      {note}
    </span>
  );
}
