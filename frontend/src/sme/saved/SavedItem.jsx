import { useState } from 'react';
import { fmtDateTime, fmtDay, periodLabel, typeLabel } from '../../sopUtils';
import { fmtTime } from './savedUtils';

const isLong = (t) => t.length > 200 || t.split('\n').length > 3;

// One saved tick. `byCompany` = the group heading already names the company, so the row shows the full
// saved date instead of repeating the company.
export default function SavedItem({ entry: h, byCompany }) {
  const [open, setOpen] = useState(false);
  const long = isLong(h.sop.text);

  return (
    <li className="sv-item">
      <div className="sv-item-top">
        <span className={`sop-pill ${h.sop.type}`}>{typeLabel(h.sop.type)}</span>
        {!byCompany && <b>{h.sop.company.name}</b>}
        <span className="sv-time">{byCompany ? fmtDateTime(h.at) : fmtTime(h.at)}</span>
      </div>

      <p className={`sv-text${long && !open ? ' clamp' : ''}`}>{h.sop.text}</p>
      {long && (
        <button type="button" className="sv-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}

      <p className="sv-meta">
        <span>Done for <b>{periodLabel(h.sop.type, h.period)}</b></span>
        <span>SOP date <b>{fmtDay(h.sop.date)}</b></span>
        {h.sop.assignedBy && <span>Assigned by <b>{h.sop.assignedBy.name}</b></span>}
      </p>
    </li>
  );
}
