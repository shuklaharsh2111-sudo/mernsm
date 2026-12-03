import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  Megaphone, Plus, Search, Edit3, Trash2, X, Upload, CalendarDays, Users,
  Image as ImageIcon, FileText, Eye, AlertTriangle, CheckCircle2, Clock3, Send,
  RefreshCw, Copy, Paperclip, Download, BellRing, Info, Inbox, FilePen,
  Globe, UserCheck, Archive, Sparkles
} from 'lucide-react';
import api from '../api';
import { useConfirm } from '../ConfirmContext';
import '../styles/announcements.css';
import {
  ALLOWED_TYPES, PRIORITIES, ROLES, STATE_LABELS, audienceLabel, formatBytes,
  formatDateTime, initials, isImage, isUrl, roleLabel, scheduleState, splitLinks, timeAgo
} from '../components/announcementUtils';

const PRIORITY_ICON = { urgent: AlertTriangle, important: BellRing, normal: Info };
const PRIORITY_HINT = {
  normal: 'General update',
  important: 'Needs attention',
  urgent: 'Act right away'
};
const STATUS_OPTIONS = [
  ['published', 'Publish', Send],
  ['draft', 'Draft', FilePen],
  ['archived', 'Archive', Archive]
];
const AUDIENCE_OPTIONS = [
  ['everyone', 'Everyone', 'All employees', Globe],
  ['roles', 'By role', 'Pick job roles', UserCheck],
  ['users', 'Specific users', 'By user ID', Users]
];
const MAX_FILES = 10;
const MAX_SIZE = 10 * 1024 * 1024;

const emptyForm = () => ({
  title: '',
  description: '',
  priority: 'normal',
  audienceType: 'everyone',
  audienceRoles: [],
  audienceUsers: '',
  publishAt: '',
  expiresAt: '',
  status: 'published',
  notify: true
});

const toLocalInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const STATUS_TABS = [
  ['all', 'All'],
  ['live', 'Live'],
  ['scheduled', 'Scheduled'],
  ['draft', 'Drafts'],
  ['expired', 'Expired'],
  ['archived', 'Archived']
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
  return <span className={`announcement-priority ${priority}`}><Icon size={12} /> {priority}</span>;
}

export default function AnnouncementManager() {
  const confirm = useConfirm();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sort, setSort] = useState('newest');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [files, setFiles] = useState([]);
  const [removedIds, setRemovedIds] = useState([]);
  const [formError, setFormError] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);

  const [detailId, setDetailId] = useState(null);
  const [tab, setTab] = useState('details');
  const [readers, setReaders] = useState({ loading: false, data: null });

  const toastTimer = useRef(null);
  const flash = useCallback((message, type = 'ok') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/announcements');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      flash(err.response?.data?.message || 'Could not load announcements.', 'err');
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => { loadAnnouncements(); }, [loadAnnouncements]);

  // ---------- derived data ----------
  const withState = useMemo(
    () => items.map((item) => ({ ...item, _state: scheduleState(item) })),
    [items]
  );

  const counts = useMemo(() => {
    const c = { all: withState.length, live: 0, scheduled: 0, draft: 0, expired: 0, archived: 0 };
    withState.forEach((i) => { c[i._state] += 1; });
    return c;
  }, [withState]);

  const totalReads = useMemo(
    () => items.reduce((sum, i) => sum + (i.readBy?.length || 0), 0),
    [items]
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = withState.filter((i) => {
      const matchesSearch = !term
        || i.title?.toLowerCase().includes(term)
        || i.description?.toLowerCase().includes(term);
      const matchesState = stateFilter === 'all' || i._state === stateFilter;
      const matchesPriority = priorityFilter === 'all' || i.priority === priorityFilter;
      return matchesSearch && matchesState && matchesPriority;
    });
    const byDate = (i) => new Date(i.createdAt || i.publishAt).getTime();
    list.sort((a, b) => {
      if (sort === 'oldest') return byDate(a) - byDate(b);
      if (sort === 'reads') return (b.readBy?.length || 0) - (a.readBy?.length || 0);
      return byDate(b) - byDate(a);
    });
    return list;
  }, [withState, search, stateFilter, priorityFilter, sort]);

  const detail = withState.find((i) => i._id === detailId) || null;

  // ---------- form helpers ----------
  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setFiles([]);
    setRemovedIds([]);
    setFormError('');
    setModal(true);
  };

  const openDuplicate = (item) => {
    setEditing(null);
    setForm({
      title: `${item.title} (copy)`,
      description: item.description || '',
      priority: item.priority || 'normal',
      audienceType: item.audienceType || 'everyone',
      audienceRoles: item.audienceRoles || [],
      audienceUsers: (item.audienceUsers || []).map((u) => (typeof u === 'object' ? u._id : u)).join(', '),
      publishAt: '',
      expiresAt: '',
      status: 'draft',
      notify: true
    });
    setFiles([]);
    setRemovedIds([]);
    setFormError('');
    setDetailId(null);
    setModal(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      title: item.title || '',
      description: item.description || '',
      priority: item.priority || 'normal',
      audienceType: item.audienceType || 'everyone',
      audienceRoles: item.audienceRoles || [],
      audienceUsers: (item.audienceUsers || []).map((u) => (typeof u === 'object' ? u._id : u)).join(', '),
      publishAt: toLocalInput(item.publishAt),
      expiresAt: toLocalInput(item.expiresAt),
      status: item.status || 'published',
      // already live / expired: don't notify again unless the admin asks
      notify: ['draft', 'scheduled', 'archived'].includes(scheduleState(item))
    });
    setFiles([]);
    setRemovedIds([]);
    setFormError('');
    setDetailId(null);
    setModal(true);
  };

  const closeModal = () => { if (!saving) setModal(false); };

  const toggleRole = (role) => setForm((prev) => ({
    ...prev,
    audienceRoles: prev.audienceRoles.includes(role)
      ? prev.audienceRoles.filter((r) => r !== role)
      : [...prev.audienceRoles, role]
  }));

  const keptExisting = (editing?.attachments || []).filter((f) => !removedIds.includes(String(f._id)));

  const filePreviews = useMemo(
    () => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null)),
    [files]
  );
  useEffect(() => () => filePreviews.forEach((u) => u && URL.revokeObjectURL(u)), [filePreviews]);

  const addFiles = (list) => {
    const selected = Array.from(list || []);
    if (!selected.length) return;

    const invalid = selected.find((f) => !ALLOWED_TYPES.includes(f.type));
    if (invalid) { setFormError(`${invalid.name}: unsupported file type.`); return; }

    const oversized = selected.find((f) => f.size > MAX_SIZE);
    if (oversized) { setFormError(`${oversized.name}: file must be smaller than 10 MB.`); return; }

    if (files.length + selected.length + keptExisting.length > MAX_FILES) {
      setFormError(`You can attach up to ${MAX_FILES} files.`);
      return;
    }
    setFormError('');
    setFiles((prev) => [...prev, ...selected]);
  };

  const saveAnnouncement = async (event) => {
    event.preventDefault();
    setFormError('');

    if (!form.title.trim() || !form.description.trim()) {
      setFormError('Title and description are both required.');
      return;
    }
    if (form.audienceType === 'roles' && !form.audienceRoles.length) {
      setFormError('Select at least one role.');
      return;
    }
    const userIds = form.audienceUsers.split(',').map((id) => id.trim()).filter(Boolean);
    if (form.audienceType === 'users' && !userIds.length) {
      setFormError('Enter at least one user ID for the selected-users audience.');
      return;
    }
    if (form.expiresAt && form.publishAt && new Date(form.expiresAt) <= new Date(form.publishAt)) {
      setFormError('The expiry date must be after the publish date.');
      return;
    }

    if (form.status === 'published') {
      const ok = await confirm({
        title: editing ? 'Save changes?' : 'Publish announcement?',
        message: editing
          ? 'Are you sure you want to save these changes to the announcement?'
          : 'This will send the announcement to the selected audience. Are you sure?',
        confirmText: editing ? 'Yes, save' : 'Yes, publish',
        icon: Send
      });
      if (!ok) return;
    }

    const payload = new FormData();
    payload.append('title', form.title.trim());
    payload.append('description', form.description.trim());
    payload.append('priority', form.priority);
    payload.append('audienceType', form.audienceType);
    payload.append('audienceRoles', JSON.stringify(form.audienceRoles));
    payload.append('audienceUsers', JSON.stringify(userIds));
    payload.append('publishAt', form.publishAt ? new Date(form.publishAt).toISOString() : new Date().toISOString());
    payload.append('expiresAt', form.expiresAt ? new Date(form.expiresAt).toISOString() : '');
    payload.append('status', form.status);
    payload.append('notify', String(form.status === 'published' && form.notify));
    payload.append('removeAttachmentIds', JSON.stringify(removedIds));
    files.forEach((file) => payload.append('attachments', file));

    setSaving(true);
    try {
      if (editing) await api.patch(`/announcements/${editing._id}`, payload);
      else await api.post('/announcements', payload);

      setModal(false);
      setEditing(null);
      setFiles([]);
      setRemovedIds([]);
      await loadAnnouncements();
      const notified = form.status === 'published' && form.notify;
      const base = editing ? 'Announcement updated' : form.status === 'draft' ? 'Draft saved' : 'Announcement published';
      flash(`${base}${notified ? (form.publishAt && new Date(form.publishAt) > new Date() ? ' · notification scheduled' : ' · team notified') : ''}.`);
    } catch (err) {
      setFormError(err.response?.data?.message || 'The announcement could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const deleteAnnouncement = async (item) => {
    const ok = await confirm({
      title: 'Delete announcement?',
      message: `"${item.title}" will be permanently removed, along with its attachments.`,
      confirmText: 'Yes, delete',
      icon: Trash2
    });
    if (!ok) return;
    try {
      await api.delete(`/announcements/${item._id}`);
      setItems((prev) => prev.filter((a) => a._id !== item._id));
      setDetailId((id) => (id === item._id ? null : id));
      flash('Announcement deleted.');
    } catch (err) {
      flash(err.response?.data?.message || 'Delete failed.', 'err');
    }
  };

  // ---------- detail drawer ----------
  const openDetail = (item, startTab = 'details') => {
    setDetailId(item._id);
    setTab(startTab);
    setReaders({ loading: false, data: null });
  };

  useEffect(() => {
    if (!detailId || tab !== 'reads' || readers.data || readers.loading) return;
    let cancelled = false;
    setReaders({ loading: true, data: null });
    api.get(`/announcements/${detailId}/readers`)
      .then(({ data }) => { if (!cancelled) setReaders({ loading: false, data }); })
      .catch((err) => {
        if (cancelled) return;
        setReaders({ loading: false, data: { totalReads: 0, readers: [] } });
        flash(err.response?.data?.message || 'Could not load read analytics.', 'err');
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailId, tab]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (modal) closeModal();
      else if (detailId) setDetailId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, detailId, saving]);

  // A notification links here with ?open=<id> -> open that announcement's details.
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = searchParams.get('open');
  const retriedFor = useRef(null);

  useEffect(() => {
    if (!openId || loading) return;
    const target = withState.find((i) => i._id === openId);
    if (target) {
      openDetail(target);
      setSearchParams({}, { replace: true });
    } else if (retriedFor.current !== openId) {
      retriedFor.current = openId;
      loadAnnouncements();
    } else {
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, loading, withState]);

  const previewExcerpt = form.description.trim() || 'Your announcement text will appear here…';
  const wordCount = form.description.trim() ? form.description.trim().split(/\s+/).length : 0;
  const draftUserIds = form.audienceUsers.split(',').map((id) => id.trim()).filter(Boolean);
  const audienceSummary = audienceLabel({
    audienceType: form.audienceType,
    audienceRoles: form.audienceRoles,
    audienceUsers: draftUserIds
  });
  const scheduleSummary = form.status === 'draft'
    ? 'Saved as draft'
    : form.status === 'archived'
      ? 'Archived'
      : form.publishAt ? `Goes live ${formatDateTime(form.publishAt)}` : 'Publishes immediately';
  const attachmentTotal = files.length + keptExisting.length;

  // ---------- render ----------
  return (
    <div className="announcement-page">
      <header className="announcement-header">
        <div>
          <div className="announcement-eyebrow"><Megaphone size={15} /> COMMUNICATION CENTER</div>
          <h1>Announcements</h1>
          <p>Create, schedule and track company-wide announcements.</p>
        </div>
        <button className="announcement-primary-btn" onClick={openCreate}>
          <Plus size={18} /> New announcement
        </button>
      </header>

      <div className="announcement-stats">
        <div className="announcement-stat">
          <span className="stat-icon"><Megaphone /></span>
          <div><small>Total</small><strong>{counts.all}</strong></div>
        </div>
        <div className="announcement-stat">
          <span className="stat-icon green"><CheckCircle2 /></span>
          <div><small>Live now</small><strong>{counts.live}</strong></div>
        </div>
        <div className="announcement-stat">
          <span className="stat-icon purple"><FilePen /></span>
          <div><small>Drafts</small><strong>{counts.draft}</strong></div>
        </div>
        <div className="announcement-stat">
          <span className="stat-icon blue"><Eye /></span>
          <div><small>Total reads</small><strong>{totalReads}</strong></div>
        </div>
      </div>

      <div className="ann-toolbar">
        <div className="announcement-search">
          <Search size={17} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search announcements..." />
          {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search"><X size={14} /></button>}
        </div>
        <select className="ann-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} aria-label="Priority">
          <option value="all">All priorities</option>
          {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
        </select>
        <select className="ann-select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="reads">Most read</option>
        </select>
        <button className="announcement-icon-btn" onClick={loadAnnouncements} title="Refresh" aria-label="Refresh">
          <RefreshCw size={17} className={loading ? 'spin' : ''} />
        </button>
      </div>

      <div className="announcement-filter-tabs ann-status-tabs">
        {STATUS_TABS.map(([value, label]) => (
          <button key={value} className={stateFilter === value ? 'active' : ''} onClick={() => setStateFilter(value)}>
            {label} <em>{counts[value]}</em>
          </button>
        ))}
      </div>

      <div className="announcement-admin-list">
        {loading && !items.length ? (
          [0, 1, 2].map((n) => <div className="ann-skeleton row" key={n} />)
        ) : visible.length === 0 ? (
          <div className="announcement-empty">
            <Inbox size={38} />
            <strong>{items.length ? 'No announcements match your filters' : 'No announcements yet'}</strong>
            <span>{items.length ? 'Try a different search or status.' : 'Create your first announcement to get started.'}</span>
            {!items.length && (
              <button className="announcement-primary-btn" onClick={openCreate}><Plus size={16} /> New announcement</button>
            )}
          </div>
        ) : visible.map((item) => (
          <article
            className={`announcement-admin-card ${item.priority}`}
            key={item._id}
            onClick={() => openDetail(item)}
          >
            <div className="announcement-card-main">
              <div className="announcement-card-topline">
                <PriorityBadge priority={item.priority} />
                <span className={`announcement-status ${item._state}`}>{STATE_LABELS[item._state]}</span>
                <span className="ann-time">{timeAgo(item.createdAt)}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <div className="announcement-meta">
                <span><Users size={14} /> {audienceLabel(item)}</span>
                <span><Eye size={14} /> {item.readBy?.length || 0} read{(item.readBy?.length || 0) === 1 ? '' : 's'}</span>
                <span><Paperclip size={14} /> {item.attachments?.length || 0}</span>
                <span><CalendarDays size={14} /> {formatDateTime(item.publishAt)}</span>
                {item.expiresAt && <span><Clock3 size={14} /> Ends {formatDateTime(item.expiresAt)}</span>}
              </div>
            </div>
            <div className="announcement-card-actions" onClick={(e) => e.stopPropagation()}>
              <button title="Read analytics" aria-label="Read analytics" onClick={() => openDetail(item, 'reads')}><Eye size={17} /></button>
              <button title="Duplicate" aria-label="Duplicate" onClick={() => openDuplicate(item)}><Copy size={17} /></button>
              <button title="Edit" aria-label="Edit" onClick={() => openEdit(item)}><Edit3 size={17} /></button>
              <button className="danger" title="Delete" aria-label="Delete" onClick={() => deleteAnnouncement(item)}><Trash2 size={17} /></button>
            </div>
          </article>
        ))}
      </div>

      {/* ---------- create / edit ---------- */}
      {modal && createPortal(
        <div className="ann-layer announcement-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <form className={`ann-composer ${form.priority}`} onSubmit={saveAnnouncement}>
            <header className="cmp-head">
              <span className="cmp-head-icon"><Megaphone size={22} /></span>
              <div className="cmp-head-text">
                <small>COMMUNICATION CENTER</small>
                <h2>{editing ? 'Edit announcement' : 'Create announcement'}</h2>
                <p>{editing ? 'Update the message, audience or schedule.' : 'Write your message, choose who sees it and when it goes live.'}</p>
              </div>
              <button type="button" className="cmp-close" onClick={closeModal} aria-label="Close"><X size={18} /></button>
            </header>

            <div className="cmp-body">
              {formError && <div className="announcement-error">{formError}</div>}

              <div className="cmp-grid">
                <div className="cmp-main">
                  <section className="cmp-card">
                    <div className="cmp-card-head"><b>1</b><span>Message</span></div>

                    <label className="cmp-field">
                      <span className="cmp-label">Title <i>*</i></span>
                      <input
                        className="cmp-title"
                        value={form.title}
                        onChange={(e) => updateField('title', e.target.value)}
                        placeholder="Give your announcement a clear headline"
                        maxLength={180}
                        required
                        autoFocus
                      />
                      <small className="cmp-hint right">{form.title.length}/180</small>
                    </label>

                    <label className="cmp-field">
                      <span className="cmp-label">Details <i>*</i></span>
                      <div className="cmp-editor">
                        <textarea
                          value={form.description}
                          onChange={(e) => updateField('description', e.target.value)}
                          placeholder="Write your announcement. Links are made clickable automatically."
                          rows={8}
                          required
                        />
                        <div className="cmp-editor-foot">
                          <span><Sparkles size={13} /> Links turn clickable automatically</span>
                          <span>{wordCount} word{wordCount === 1 ? '' : 's'} · {form.description.length} chars</span>
                        </div>
                      </div>
                    </label>
                  </section>

                  <section className="cmp-card">
                    <div className="cmp-card-head">
                      <b>2</b><span>Attachments</span>
                      <em>{attachmentTotal}/{MAX_FILES}</em>
                    </div>

                    <div
                      className={`cmp-drop ${dragging ? 'drag' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => fileRef.current?.click()}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); } }}
                      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
                    >
                      <span className="cmp-drop-icon"><Upload size={22} /></span>
                      <div>
                        <strong>Drop files here or <u>browse</u></strong>
                        <small>Images, PDF, DOC, DOCX, XLS, XLSX, TXT · up to 10 MB each</small>
                      </div>
                      <input
                        ref={fileRef}
                        type="file"
                        multiple
                        hidden
                        onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
                      />
                    </div>

                    {attachmentTotal > 0 && (
                      <div className="cmp-files">
                        {keptExisting.map((file) => (
                          <div className="cmp-file" key={file._id}>
                            <span className="cmp-thumb">
                              {isImage(file) ? <img src={file.url} alt="" /> : <FileText size={18} />}
                            </span>
                            <div>
                              <strong title={file.name}>{file.name}</strong>
                              <small>{formatBytes(file.size) || 'Attached'}</small>
                            </div>
                            <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setRemovedIds((prev) => [...prev, String(file._id)])}>
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                        {files.map((file, index) => (
                          <div className="cmp-file new" key={`${file.name}-${index}`}>
                            <span className="cmp-thumb">
                              {filePreviews[index] ? <img src={filePreviews[index]} alt="" /> : <FileText size={18} />}
                            </span>
                            <div>
                              <strong title={file.name}>{file.name}</strong>
                              <small>{formatBytes(file.size)} · new</small>
                            </div>
                            <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((prev) => prev.filter((_, i) => i !== index))}>
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                <aside className="cmp-side">
                  <section className="cmp-card tight">
                    <div className="cmp-card-head"><b>3</b><span>Priority</span></div>
                    <div className="cmp-prio">
                      {PRIORITIES.map((p) => {
                        const Icon = PRIORITY_ICON[p.value] || Info;
                        return (
                          <button
                            type="button"
                            key={p.value}
                            className={`${p.value} ${form.priority === p.value ? 'active' : ''}`}
                            onClick={() => updateField('priority', p.value)}
                            aria-pressed={form.priority === p.value}
                          >
                            <Icon size={17} />
                            <strong>{p.label}</strong>
                            <small>{PRIORITY_HINT[p.value]}</small>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section className="cmp-card tight">
                    <div className="cmp-card-head"><b>4</b><span>Audience</span></div>
                    <div className="cmp-aud">
                      {AUDIENCE_OPTIONS.map(([value, label, hint, Icon]) => (
                        <button
                          type="button"
                          key={value}
                          className={form.audienceType === value ? 'active' : ''}
                          onClick={() => updateField('audienceType', value)}
                          aria-pressed={form.audienceType === value}
                        >
                          <span className="cmp-aud-icon"><Icon size={16} /></span>
                          <div><strong>{label}</strong><small>{hint}</small></div>
                          <i />
                        </button>
                      ))}
                    </div>

                    {form.audienceType === 'roles' && (
                      <div className="announcement-role-grid">
                        {ROLES.map((role) => (
                          <button
                            type="button"
                            key={role.value}
                            className={`ann-role-chip ${form.audienceRoles.includes(role.value) ? 'active' : ''}`}
                            onClick={() => toggleRole(role.value)}
                          >
                            {form.audienceRoles.includes(role.value) && <CheckCircle2 size={13} />} {role.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {form.audienceType === 'users' && (
                      <label className="cmp-field">
                        <textarea
                          className="cmp-mini"
                          rows={3}
                          value={form.audienceUsers}
                          onChange={(e) => updateField('audienceUsers', e.target.value)}
                          placeholder="Paste user IDs separated by commas"
                        />
                        <small className="cmp-hint">Valid MongoDB user IDs, comma separated.</small>
                      </label>
                    )}
                  </section>

                  <section className="cmp-card tight">
                    <div className="cmp-card-head"><b>5</b><span>Delivery</span></div>
                    <div className="cmp-status">
                      {STATUS_OPTIONS.map(([value, label, Icon]) => (
                        <button
                          type="button"
                          key={value}
                          className={form.status === value ? 'active' : ''}
                          onClick={() => updateField('status', value)}
                          aria-pressed={form.status === value}
                        >
                          <Icon size={15} /> {label}
                        </button>
                      ))}
                    </div>
                    <div className="cmp-dates">
                      <label className="cmp-field">
                        <span className="cmp-label"><CalendarDays size={13} /> Publish at</span>
                        <input className="cmp-mini" type="datetime-local" value={form.publishAt} onChange={(e) => updateField('publishAt', e.target.value)} />
                        <small className="cmp-hint">Empty = publish now</small>
                      </label>
                      <label className="cmp-field">
                        <span className="cmp-label"><Clock3 size={13} /> Expires at</span>
                        <input className="cmp-mini" type="datetime-local" value={form.expiresAt} onChange={(e) => updateField('expiresAt', e.target.value)} />
                        <small className="cmp-hint">Empty = no expiry</small>
                      </label>
                    </div>

                    {form.status === 'published' && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={form.notify}
                        className={`cmp-notify ${form.notify ? 'on' : ''}`}
                        onClick={() => updateField('notify', !form.notify)}
                      >
                        <span className="cmp-notify-icon"><BellRing size={16} /></span>
                        <div>
                          <strong>{editing && !['draft', 'scheduled', 'archived'].includes(scheduleState(editing)) ? 'Notify again' : 'Send notification'}</strong>
                          <small>
                            {form.publishAt && new Date(form.publishAt) > new Date()
                              ? 'Sent automatically when it goes live'
                              : 'Bell alert, pop-up and sound for the audience'}
                          </small>
                        </div>
                        <i className="cmp-switch"><b /></i>
                      </button>
                    )}
                  </section>

                  <section className="cmp-card tight cmp-preview">
                    <div className="cmp-card-head"><Eye size={15} /><span>Live preview</span></div>
                    <div className={`cmp-pcard ${form.priority}`}>
                      <div className="cmp-pcard-top">
                        <PriorityBadge priority={form.priority} />
                        <span className="ann-time">Just now</span>
                      </div>
                      <h3>{form.title.trim() || 'Announcement title'}</h3>
                      <p>{previewExcerpt}</p>
                      <div className="cmp-pcard-meta">
                        <span><Users size={12} /> {audienceSummary}</span>
                        {attachmentTotal > 0 && <span><Paperclip size={12} /> {attachmentTotal}</span>}
                      </div>
                    </div>
                  </section>
                </aside>
              </div>
            </div>

            <footer className="cmp-foot">
              <div className="cmp-summary">
                <span><Users size={13} /> {audienceSummary}</span>
                <span><CalendarDays size={13} /> {scheduleSummary}</span>
                {form.status === 'published' && (
                  <span><BellRing size={13} /> {form.notify ? 'Audience gets notified' : 'No notification'}</span>
                )}
              </div>
              <div className="cmp-actions">
                <button type="button" className="announcement-secondary-btn" onClick={closeModal}>Cancel</button>
                <button type="submit" className="announcement-primary-btn" disabled={saving}>
                  {saving ? <RefreshCw className="spin" size={17} /> : <Send size={17} />}
                  {saving ? 'Saving...' : editing ? 'Save changes' : form.status === 'draft' ? 'Save draft' : 'Publish'}
                </button>
              </div>
            </footer>
          </form>
        </div>,
        document.body
      )}

      {/* ---------- detail drawer ---------- */}
      {detail && createPortal(
        <div className="ann-layer ann-drawer-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setDetailId(null); }}>
          <aside className={`ann-drawer ${detail.priority}`} role="dialog" aria-modal="true" aria-label={detail.title}>
            <div className="ann-drawer-head">
              <div className="ann-tabs">
                <button className={tab === 'details' ? 'active' : ''} onClick={() => setTab('details')}>Details</button>
                <button className={tab === 'reads' ? 'active' : ''} onClick={() => setTab('reads')}>
                  Reads <em>{detail.readBy?.length || 0}</em>
                </button>
              </div>
              <button type="button" className="ann-close" onClick={() => setDetailId(null)} aria-label="Close"><X size={18} /></button>
            </div>

            <div className="ann-drawer-body">
              <div className="ann-badge-row">
                <PriorityBadge priority={detail.priority} />
                <span className={`announcement-status ${detail._state}`}>{STATE_LABELS[detail._state]}</span>
              </div>
              <h2>{detail.title}</h2>

              {tab === 'details' ? (
                <>
                  <div className="ann-byline">
                    <i>{initials(detail.creatorName)}</i>
                    <div>
                      <strong>{detail.creatorName || 'Admin'}</strong>
                      <small>{roleLabel(detail.creatorRole)} · created {formatDateTime(detail.createdAt)}</small>
                    </div>
                  </div>

                  <dl className="ann-facts">
                    <div><dt>Audience</dt><dd>{audienceLabel(detail)}</dd></div>
                    <div><dt>Publish</dt><dd>{formatDateTime(detail.publishAt)}</dd></div>
                    <div><dt>Expiry</dt><dd>{detail.expiresAt ? formatDateTime(detail.expiresAt) : 'No expiry'}</dd></div>
                    <div><dt>Reads</dt><dd>{detail.readBy?.length || 0}</dd></div>
                  </dl>

                  <div className="ann-content"><RichText text={detail.description} /></div>

                  {!!detail.attachments?.length && (
                    <div className="ann-attachments">
                      <h3><Paperclip size={16} /> Attachments <em>{detail.attachments.length}</em></h3>
                      <div className="ann-attachment-grid">
                        {detail.attachments.map((file, index) => (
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
                              <small><Download size={12} /> Open{file.size ? ` · ${formatBytes(file.size)}` : ''}</small>
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="ann-reads">
                  <div className="announcement-read-total">
                    <Eye size={22} />
                    <div>
                      <small>Total reads</small>
                      <strong>{readers.data ? readers.data.totalReads : detail.readBy?.length || 0}</strong>
                    </div>
                  </div>

                  {readers.loading ? (
                    <div className="announcement-empty small"><RefreshCw className="spin" /> Loading...</div>
                  ) : readers.data?.readers?.length ? (
                    <div className="announcement-reader-list">
                      {[...readers.data.readers]
                        .sort((a, b) => new Date(b.readAt) - new Date(a.readAt))
                        .map((reader, index) => (
                          <div className="announcement-reader" key={`${reader.userId}-${index}`}>
                            <div className="reader-avatar">{initials(reader.name || roleLabel(reader.role))}</div>
                            <div>
                              <strong>{reader.name || reader.email || roleLabel(reader.role)}</strong>
                              <small>{roleLabel(reader.role)} · {formatDateTime(reader.readAt)}</small>
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <div className="announcement-empty small"><Eye size={26} /> No reads recorded yet.</div>
                  )}
                </div>
              )}
            </div>

            <div className="ann-drawer-foot split">
              <button type="button" className="announcement-secondary-btn danger" onClick={() => deleteAnnouncement(detail)}>
                <Trash2 size={15} /> Delete
              </button>
              <div className="ann-foot-actions">
                <button type="button" className="announcement-secondary-btn" onClick={() => openDuplicate(detail)}>
                  <Copy size={15} /> Duplicate
                </button>
                <button type="button" className="announcement-primary-btn" onClick={() => openEdit(detail)}>
                  <Edit3 size={15} /> Edit
                </button>
              </div>
            </div>
          </aside>
        </div>,
        document.body
      )}

      {toast && createPortal(
        <div className={`ann-toast ${toast.type}`} role="status">
          {toast.type === 'err' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />} {toast.message}
        </div>,
        document.body
      )}
    </div>
  );
}
