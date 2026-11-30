import { CheckCircle2, MessageSquareQuote } from 'lucide-react';
import { fmtDateTime } from '../sopUtils';
import '../styles/redonote.css';

// ONE note box used in every panel (SME modal, admin panel, designer page, version history).
// Structure: [icon  LABEL ............ v2 · 12 Mar, 4:30 PM]
//            note text
// tone: 'redo' (change request) | 'approved'
export const noteLabel = (redoBy, viewer = 'sme') => {
  if (redoBy === 'client') return 'Client feedback';
  return viewer === 'des' ? 'SME’s redo note' : viewer === 'admin' ? 'SME’s redo note' : 'Your redo note';
};

export default function RedoNote({ tone = 'redo', label, version, at, children, className = '' }) {
  const Icon = tone === 'approved' ? CheckCircle2 : MessageSquareQuote;
  return (
    <figure className={`rnote ${tone} ${className}`}>
      <figcaption className="rnote-head">
        <span className="rnote-label"><Icon size={13} aria-hidden="true" /> {label}</span>
        {(version || at) && (
          <span className="rnote-meta">
            {version ? `v${version}` : ''}{version && at ? ' · ' : ''}{at ? fmtDateTime(at) : ''}
          </span>
        )}
      </figcaption>
      {children ? <blockquote className="rnote-body">{children}</blockquote> : null}
    </figure>
  );
}
