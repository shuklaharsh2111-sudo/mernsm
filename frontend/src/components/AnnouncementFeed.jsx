import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  Megaphone, Search, CalendarDays, Clock3, FileText, X, AlertTriangle,
  RefreshCw, CheckCircle2, Paperclip, Download, ChevronLeft, ChevronRight,
  BellRing, Info, Image as ImageIcon, ArrowRight, Inbox
} from 'lucide-react';
import api from '../api';
import '../styles/announcements.css';
import {
  BUCKET_ORDER, bucketOf, expiryInfo, formatBytes, formatDateTime,
  initials, isImage, isUrl, roleLabel, splitLinks, timeAgo
} from './announcementUtils';

const PRIORITY_ICON = { urgent: AlertTriangle, important: BellRing, normal: Info };
const PRIORITY_CHIPS = [
  ['all', 'All priorities'],
  ['urgent', 'Urgent'],
  ['important', 'Important'],
  ['normal', 'Normal']
];

function RichText({ text }) {
  return (
    <>
      {splitLinks(text).map((part, i) => (isUrl(part)
        ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a>
        : <span key={i}>{part}</span>))}
    </>
  );
}

function PriorityBadge({ priority }) {
  const Icon = PRIORITY_ICON[priority] || Info;
  return (
    <span className={`announcement-priority ${priority}`}>
      <Icon size={12} /> {priority}
    </span>
  );
}

function AnnCard({ item, onOpen }) {
  const expiry = expiryInfo(item);
  const files = item.attachments || [];
  return (
    <article
      className={`ann-card ${item.priority} ${!item.isRead ? 'unread' : ''}`}
      onClick={() => onOpen(item)}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(item); }}
    >
      <div className="ann-card-top">
        <PriorityBadge priority={item.priority} />
        <span className="ann-time">{timeAgo(item.publishAt || item.createdAt)}</span>
      </div>

      <h3>{item.title}</h3>
      <p className="ann-excerpt">{item.description}</p>

      {(files.length > 0 || (expiry && expiry.soon)) && (
        <div className="ann-chips">
          {files.length > 0 && (
            <span className="ann-chip"><Paperclip size={12} /> {files.length} file{files.length > 1 ? 's' : ''}</span>
          )}
          {expiry?.soon && <span className="ann-chip warn"><Clock3 size={12} /> {expiry.label}</span>}
        </div>
      )}

      <div className="ann-card-foot">
        <span className="ann-author">
          <i>{initials(item.creatorName)}</i>
          <span>{item.creatorName || 'Admin'}</span>
        </span>
        {!item.isRead
          ? <span className="announcement-unread-tag"><span /> New</span>
          : <span className="announcement-read-tag"><CheckCircle2 size={13} /> Read</span>}
      </div>
    </article>
  );
}

function AttentionCard({ item, onOpen }) {
  return (
    <article className="ann-attention" onClick={() => onOpen(item)}>
      <span className="ann-attention-icon"><AlertTriangle size={22} /></span>
      <div className="ann-attention-body">
        <small>Needs your attention · {timeAgo(item.publishAt || item.createdAt)}</small>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
      <button type="button" className="announcement-primary-btn" onClick={(e) => { e.stopPropagation(); onOpen(item); }}>
        Read now <ArrowRight size={15} />
      </button>
    </article>
  );
}

export default function AnnouncementFeed() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [priority, setPriority] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState('');

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/announcements/feed');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadFeed(); }, [loadFeed]);

  const markRead = async (item) => {
    if (item.isRead) return;
    setItems((prev) => prev.map((a) => (a._id === item._id ? { ...a, isRead: true } : a)));
    try {
      await api.post(`/announcements/${item._id}/read`);
    } catch (err) {
      console.error('Announcement read status update failed:', err);
      setItems((prev) => prev.map((a) => (a._id === item._id ? { ...a, isRead: false } : a)));
    }
  };

  const openAnnouncement = (item) => {
    setSelectedId(item._id);
    markRead(item);
  };

  // A notification links here with ?open=<id> -> open that announcement.
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = searchParams.get('open');
  const retriedFor = useRef(null);

  useEffect(() => {
    if (!openId || loading) return;
    const target = items.find((i) => i._id === openId);
    if (target) {
      openAnnouncement(target);
      setSearchParams({}, { replace: true });
    } else if (retriedFor.current !== openId) {
      retriedFor.current = openId; // brand new announcement: refresh the list once
      loadFeed();
    } else {
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, items, loading]);

  const unreadCount = items.filter((i) => !i.isRead).length;
  const readCount = items.length - unreadCount;
  const term = search.trim().toLowerCase();

  const filtered = useMemo(() => items
    .filter((i) => {
      const matchesSearch = !term
        || i.title?.toLowerCase().includes(term)
        || i.description?.toLowerCase().includes(term)
        || i.creatorName?.toLowerCase().includes(term);
      const matchesFilter = filter === 'all'
        || (filter === 'unread' && !i.isRead)
        || (filter === 'read' && i.isRead);
      const matchesPriority = priority === 'all' || i.priority === priority;
      return matchesSearch && matchesFilter && matchesPriority;
    })
    .sort((a, b) => new Date(b.publishAt || b.createdAt) - new Date(a.publishAt || a.createdAt)),
  [items, term, filter, priority]);

  // Unread urgent notices are pulled out to the top in the default view.
  const attention = useMemo(() => (
    filter === 'all' && priority === 'all' && !term
      ? filtered.filter((i) => !i.isRead && i.priority === 'urgent').slice(0, 2)
      : []
  ), [filtered, filter, priority, term]);

  const groups = useMemo(() => {
    const skip = new Set(attention.map((i) => i._id));
    const map = {};
    filtered.filter((i) => !skip.has(i._id)).forEach((i) => {
      const key = bucketOf(i.publishAt || i.createdAt);
      (map[key] = map[key] || []).push(i);
    });
    return BUCKET_ORDER.filter((k) => map[k]).map((k) => ({ label: k, list: map[k] }));
  }, [filtered, attention]);

  const ordered = useMemo(
    () => [...attention, ...groups.flatMap((g) => g.list)],
    [attention, groups]
  );

  const selected = items.find((i) => i._id === selectedId) || null;
  const selectedIndex = selected ? ordered.findIndex((i) => i._id === selected._id) : -1;

  const go = useCallback((delta) => {
    const next = ordered[selectedIndex + delta];
    if (next) { setSelectedId(next._id); markRead(next); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered, selectedIndex]);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
      if (e.key === 'Escape') setSelectedId(null);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, go]);

  const tabs = [
    ['all', 'All', items.length],
    ['unread', 'Unread', unreadCount],
    ['read', 'Read', readCount]
  ];

  return (
    <div className="announcement-page announcement-employee-page">
      <header className="announcement-header">
        <div>
          <div className="announcement-eyebrow"><Megaphone size={15} /> COMPANY UPDATES</div>
          <h1>Announcements</h1>
          <p>Stay on top of the latest news and important updates from your company.</p>
        </div>
        <div className="ann-summary">
          <div className="ann-ring" style={{ '--p': items.length ? Math.round((readCount / items.length) * 100) : 0 }}>
            <strong>{unreadCount}</strong>
          </div>
          <div>
            <b>{unreadCount === 0 ? 'All caught up' : `${unreadCount} unread`}</b>
            <small>{items.length} announcement{items.length === 1 ? '' : 's'} in total</small>
          </div>
        </div>
      </header>

      <div className="ann-controls">
        <div className="announcement-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, content or sender..."
          />
          {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}
        </div>

        <div className="announcement-filter-tabs">
          {tabs.map(([value, label, count]) => (
            <button key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
              {label} <em>{count}</em>
            </button>
          ))}
        </div>

        <button className="announcement-icon-btn" onClick={loadFeed} title="Refresh" aria-label="Refresh">
          <RefreshCw size={17} className={loading ? 'spin' : ''} />
        </button>
      </div>

      <div className="ann-priority-chips">
        {PRIORITY_CHIPS.map(([value, label]) => (
          <button key={value} className={`${value} ${priority === value ? 'active' : ''}`} onClick={() => setPriority(value)}>
            {value !== 'all' && <i />} {label}
          </button>
        ))}
      </div>

      {error && <div className="announcement-error">{error}</div>}

      {loading && !items.length ? (
        <div className="ann-grid">
          {[0, 1, 2, 3, 4, 5].map((n) => <div className="ann-skeleton" key={n} />)}
        </div>
      ) : ordered.length === 0 ? (
        <div className="announcement-empty">
          {filter === 'unread' && !term && priority === 'all' ? <CheckCircle2 size={38} /> : <Inbox size={38} />}
          <strong>
            {filter === 'unread' && !term && priority === 'all' ? 'You are all caught up!' : 'No announcements found'}
          </strong>
          <span>
            {term || priority !== 'all' || filter !== 'all'
              ? 'Try changing the search or filters.'
              : 'New company updates will appear here.'}
          </span>
        </div>
      ) : (
        <>
          {attention.length > 0 && (
            <section className="ann-section">
              <div className="ann-section-label">Needs your attention</div>
              <div className="ann-attention-list">
                {attention.map((item) => <AttentionCard key={item._id} item={item} onOpen={openAnnouncement} />)}
              </div>
            </section>
          )}

          {groups.map((group) => (
            <section className="ann-section" key={group.label}>
              <div className="ann-section-label">{group.label} <em>{group.list.length}</em></div>
              <div className="ann-grid">
                {group.list.map((item) => <AnnCard key={item._id} item={item} onOpen={openAnnouncement} />)}
              </div>
            </section>
          ))}
        </>
      )}

      {selected && createPortal(
        <div className="ann-layer ann-drawer-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedId(null); }}>
          <aside className={`ann-drawer ${selected.priority}`} role="dialog" aria-modal="true" aria-label={selected.title}>
            <div className="ann-drawer-head">
              <div className="ann-drawer-nav">
                <button type="button" onClick={() => go(-1)} disabled={selectedIndex <= 0} aria-label="Previous announcement">
                  <ChevronLeft size={18} />
                </button>
                <span>{selectedIndex >= 0 ? `${selectedIndex + 1} of ${ordered.length}` : ''}</span>
                <button type="button" onClick={() => go(1)} disabled={selectedIndex < 0 || selectedIndex >= ordered.length - 1} aria-label="Next announcement">
                  <ChevronRight size={18} />
                </button>
              </div>
              <button type="button" className="ann-close" onClick={() => setSelectedId(null)} aria-label="Close"><X size={18} /></button>
            </div>

            <div className="ann-drawer-body">
              <PriorityBadge priority={selected.priority} />
              <h2>{selected.title}</h2>

              <div className="ann-byline">
                <i>{initials(selected.creatorName)}</i>
                <div>
                  <strong>{selected.creatorName || 'Admin'}</strong>
                  <small>{roleLabel(selected.creatorRole)}</small>
                </div>
              </div>

              <div className="ann-meta-row">
                <span><CalendarDays size={14} /> {formatDateTime(selected.publishAt || selected.createdAt)}</span>
                <span><Clock3 size={14} /> {selected.expiresAt ? `Expires ${formatDateTime(selected.expiresAt)}` : 'No expiry'}</span>
              </div>

              <div className="ann-content"><RichText text={selected.description} /></div>

              {!!selected.attachments?.length && (
                <div className="ann-attachments">
                  <h3><Paperclip size={16} /> Attachments <em>{selected.attachments.length}</em></h3>
                  <div className="ann-attachment-grid">
                    {selected.attachments.map((file, index) => (
                      <a
                        className={`ann-attachment ${isImage(file) ? 'is-image' : ''}`}
                        key={file._id || index}
                        href={file.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {isImage(file)
                          ? <img src={file.url} alt={file.name || 'Attachment'} loading="lazy" />
                          : <span className="ann-file-icon"><FileText size={22} /></span>}
                        <span className="ann-attachment-info">
                          <strong title={file.name}>{file.name}</strong>
                          <small>
                            {isImage(file) ? <ImageIcon size={12} /> : <Download size={12} />}
                            {isImage(file) ? 'View image' : 'Open / download'}
                            {file.size ? ` · ${formatBytes(file.size)}` : ''}
                          </small>
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="ann-drawer-foot">
              <span className="announcement-read-confirmation"><CheckCircle2 size={16} /> Marked as read</span>
              <button type="button" className="announcement-primary-btn" onClick={() => setSelectedId(null)}>Close</button>
            </div>
          </aside>
        </div>,
        document.body
      )}
    </div>
  );
}
