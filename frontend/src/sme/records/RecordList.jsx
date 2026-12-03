import { Users, Video } from 'lucide-react';
import { fmtDay, fmtClock } from '../../sopUtils';
import { hasRecording } from './recordsUtils';

// Compact, grouped list of records (the left column). Clicking one opens it in the detail pane.
export default function RecordList({ groups, selectedId, onSelect }) {
  return (
    <nav className="glass-panel rc-list" aria-label="Approved records">
      {groups.map((g) => (
        <section key={g.key} className="rc-group">
          <h3 className="rc-group-title">
            {g.label} <span>{g.items.length}</span>
          </h3>
          {g.items.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`rc-item${r.id === selectedId ? ' active' : ''}`}
              aria-current={r.id === selectedId ? 'true' : undefined}
              onClick={() => onSelect(r.id)}
            >
              <span className="rc-item-company">{r.company.name}</span>
              <span className="rc-item-title">{r.subject}</span>
              <span className="rc-item-meta">
                {fmtDay(r.date)}{r.time ? `, ${fmtClock(r.time)}` : ''}
                <span className="rc-item-badges">
                  <span title="Attendees"><Users size={12} /> {r.attendees.length}</span>
                  {hasRecording(r) && <span className="rc-rec-badge" title="Has recording & summary"><Video size={12} /></span>}
                </span>
              </span>
            </button>
          ))}
        </section>
      ))}
    </nav>
  );
}
