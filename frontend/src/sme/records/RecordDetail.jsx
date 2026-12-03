import { useState } from 'react';
import { CalendarDays, ChevronLeft, FileText, Users, Video } from 'lucide-react';
import MomDetails from '../../components/MomDetails';
import RecordingPanel from '../../components/RecordingPanel';
import { fmtDay, fmtDateTime, fmtClock } from '../../sopUtils';
import { hasRecording } from './recordsUtils';

// One approved MOM (the right column): header + tabs for the minutes and the Grain recording.
// Render with key={record.id} so the tab resets when another record is opened.
export default function RecordDetail({ record: r, onBack }) {
  const showRecordingTab = Boolean(r.recording || r.joined);
  const [tab, setTab] = useState('minutes');
  const active = showRecordingTab ? tab : 'minutes';

  return (
    <article className="glass-panel rc-detail">
      <button type="button" className="btn-ghost rc-back" onClick={onBack}>
        <ChevronLeft size={15} /> All records
      </button>

      <header className="rc-detail-head">
        <div>
          <span className="mom-card-company">{r.company.name}</span>
          <h2 className="rc-detail-title">{r.subject}</h2>
          <p className="rc-detail-sub">
            <span><CalendarDays size={13} /> {fmtDay(r.date)}{r.time ? `, ${fmtClock(r.time)}` : ''}</span>
            <span><Users size={13} /> {r.attendees.length} attendees</span>
          </p>
        </div>
        <div className="mom-card-side">
          <span className="status-pill approved">approved</span>
          <span>Approved {fmtDateTime(r.mom.reviewedAt)}</span>
        </div>
      </header>

      {showRecordingTab && (
        <div className="rc-tabs" role="tablist" aria-label="Record sections">
          <button type="button" role="tab" id="rc-tab-minutes" aria-selected={active === 'minutes'} aria-controls="rc-panel" className={active === 'minutes' ? 'on' : ''} onClick={() => setTab('minutes')}>
            <FileText size={14} /> Minutes
          </button>
          <button type="button" role="tab" id="rc-tab-recording" aria-selected={active === 'recording'} aria-controls="rc-panel" className={active === 'recording' ? 'on' : ''} onClick={() => setTab('recording')}>
            <Video size={14} /> Recording &amp; summary
            {hasRecording(r) && <i className="rc-dot" aria-label="available" />}
          </button>
        </div>
      )}

      <div id="rc-panel" role={showRecordingTab ? 'tabpanel' : undefined} aria-labelledby={showRecordingTab ? `rc-tab-${active}` : undefined}>
        {active === 'minutes' ? <MomDetails mom={r.mom} /> : <RecordingPanel meeting={r} />}
      </div>
    </article>
  );
}
