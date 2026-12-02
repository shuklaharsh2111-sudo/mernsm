
import { useEffect, useRef, useState } from 'react';
import {
  Megaphone, Plus, Search, Edit3, Trash2, X, Upload,
  CalendarDays, Users, Image, FileText, Eye, BarChart3,
  AlertTriangle, CheckCircle2, Clock3, Send, RefreshCw
} from 'lucide-react';
import api from '../api';
import '../styles/announcements.css';

const ROLES = [
  { value: 'operation_manager', label: 'Operation Manager' },
  { value: 'reporting_manager', label: 'Reporting Manager' },
  { value: 'sme', label: 'SME' },
  { value: 'smi', label: 'SMI' },
  { value: 'des', label: 'Designer' },
  { value: 'hr', label: 'HR' },
  { value: 'clients', label: 'Clients' },
  { value: 'admin', label: 'Admin' }
];

const emptyForm = () => ({
  title: '',
  description: '',
  priority: 'normal',
  audienceType: 'everyone',
  audienceRoles: [],
  audienceUsers: '',
  publishAt: '',
  expiresAt: '',
  status: 'published'
});

const dateValue = value => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);
};

const formatDate = value => value
  ? new Date(value).toLocaleString()
  : 'No expiry';

const attachmentIcon = file => file?.mimeType?.startsWith('image/')
  ? Image
  : FileText;

export default function AnnouncementManager() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [files, setFiles] = useState([]);
  const [removedIds, setRemovedIds] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const loadAnnouncements = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/announcements');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Announcements load nahi ho paaye.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnnouncements();
  }, []);

  const updateField = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setFiles([]);
    setRemovedIds([]);
    setError('');
    setModal(true);
  };

  const openEdit = item => {
    setEditing(item);
    setForm({
      title: item.title || '',
      description: item.description || '',
      priority: item.priority || 'normal',
      audienceType: item.audienceType || 'everyone',
      audienceRoles: item.audienceRoles || [],
      audienceUsers: (item.audienceUsers || []).map(user =>
        typeof user === 'object' ? user._id : user
      ).join(', '),
      publishAt: dateValue(item.publishAt),
      expiresAt: dateValue(item.expiresAt),
      status: item.status || 'published'
    });
    setFiles([]);
    setRemovedIds([]);
    setError('');
    setModal(true);
  };

  const toggleRole = role => {
    setForm(prev => ({
      ...prev,
      audienceRoles: prev.audienceRoles.includes(role)
        ? prev.audienceRoles.filter(item => item !== role)
        : [...prev.audienceRoles, role]
    }));
  };

  const handleFiles = event => {
    const selected = Array.from(event.target.files || []);
    const allowed = [
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain'
    ];

    const invalid = selected.find(file => !allowed.includes(file.type));
    if (invalid) {
      setError(`${invalid.name}: Unsupported file type.`);
      event.target.value = '';
      return;
    }

    if (files.length + selected.length + (editing?.attachments?.length || 0) - removedIds.length > 10) {
      setError('Maximum 10 attachments allowed.');
      event.target.value = '';
      return;
    }

    const oversized = selected.find(file => file.size > 10 * 1024 * 1024);
    if (oversized) {
      setError(`${oversized.name}: File size 10MB se kam honi chahiye.`);
      event.target.value = '';
      return;
    }

    setError('');
    setFiles(prev => [...prev, ...selected]);
    event.target.value = '';
  };

  const removeNewFile = index => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const removeExistingFile = id => {
    setRemovedIds(prev => [...prev, String(id)]);
  };

  const saveAnnouncement = async event => {
    event.preventDefault();
    setError('');

    if (!form.title.trim() || !form.description.trim()) {
      setError('Title aur description dono required hain.');
      return;
    }

    if (form.audienceType === 'roles' && !form.audienceRoles.length) {
      setError('Kam se kam ek role select kar.');
      return;
    }

    const userIds = form.audienceUsers
      .split(',')
      .map(id => id.trim())
      .filter(Boolean);

    if (form.audienceType === 'users' && !userIds.length) {
      setError('Selected Users ke liye employee IDs enter kar.');
      return;
    }

    if (form.expiresAt && form.publishAt &&
      new Date(form.expiresAt) <= new Date(form.publishAt)) {
      setError('Expiry date publish date ke baad honi chahiye.');
      return;
    }

    const payload = new FormData();
    payload.append('title', form.title.trim());
    payload.append('description', form.description.trim());
    payload.append('priority', form.priority);
    payload.append('audienceType', form.audienceType);
    payload.append('audienceRoles', JSON.stringify(form.audienceRoles));
    payload.append('audienceUsers', JSON.stringify(userIds));
    payload.append('publishAt', form.publishAt || new Date().toISOString());
    payload.append('expiresAt', form.expiresAt || '');
    payload.append('status', form.status);
    payload.append('removeAttachmentIds', JSON.stringify(removedIds));

    files.forEach(file => payload.append('attachments', file));

    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/announcements/${editing._id}`, payload);
      } else {
        await api.post('/announcements', payload);
      }

      setModal(false);
      setEditing(null);
      setFiles([]);
      setRemovedIds([]);
      await loadAnnouncements();
    } catch (err) {
      setError(err.response?.data?.message || 'Announcement save nahi hua.');
    } finally {
      setSaving(false);
    }
  };

  const deleteAnnouncement = async item => {
    if (!window.confirm(`"${item.title}" delete karna hai?`)) return;

    try {
      await api.delete(`/announcements/${item._id}`);
      setItems(prev => prev.filter(a => a._id !== item._id));
    } catch (err) {
      window.alert(err.response?.data?.message || 'Delete failed.');
    }
  };

  const loadAnalytics = async item => {
    setAnalyticsLoading(true);
    setAnalytics({ title: item.title, readers: [], totalReads: 0 });
    try {
      const { data } = await api.get(`/announcements/${item._id}/readers`);
      setAnalytics({ ...data, title: item.title });
    } catch (err) {
      setAnalytics(null);
      window.alert(err.response?.data?.message || 'Analytics load nahi hui.');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const filteredItems = items.filter(item => {
    const term = search.toLowerCase();
    return (
      item.title?.toLowerCase().includes(term) ||
      item.description?.toLowerCase().includes(term) ||
      item.status?.toLowerCase().includes(term)
    );
  });

  const stats = {
    total: items.length,
    published: items.filter(a => a.status === 'published').length,
    drafts: items.filter(a => a.status === 'draft').length,
    urgent: items.filter(a => a.priority === 'urgent').length
  };

  return (
    <div className="announcement-page">
      <div className="announcement-header">
        <div>
          <div className="announcement-eyebrow">
            <Megaphone size={15} /> COMMUNICATION CENTER
          </div>
          <h1>Announcements</h1>
          <p>Create, publish and manage company-wide announcements.</p>
        </div>
        <button className="announcement-primary-btn" onClick={openCreate}>
          <Plus size={18} /> Create Announcement
        </button>
      </div>

      <div className="announcement-stats">
        <div className="announcement-stat">
          <span className="stat-icon"><Megaphone /></span>
          <div><small>Total Announcements</small><strong>{stats.total}</strong></div>
        </div>
        <div className="announcement-stat">
          <span className="stat-icon green"><CheckCircle2 /></span>
          <div><small>Published</small><strong>{stats.published}</strong></div>
        </div>
        <div className="announcement-stat">
          <span className="stat-icon purple"><FileText /></span>
          <div><small>Drafts</small><strong>{stats.drafts}</strong></div>
        </div>
        <div className="announcement-stat">
          <span className="stat-icon red"><AlertTriangle /></span>
          <div><small>Urgent</small><strong>{stats.urgent}</strong></div>
        </div>
      </div>

      <div className="announcement-toolbar">
        <div className="announcement-search">
          <Search size={17} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search announcements..."
          />
        </div>
        <button className="announcement-icon-btn" onClick={loadAnnouncements} title="Refresh">
          <RefreshCw size={17} />
        </button>
      </div>

      <div className="announcement-admin-list">
        {loading ? (
          <div className="announcement-empty"><RefreshCw className="spin" /> Loading announcements...</div>
        ) : filteredItems.length === 0 ? (
          <div className="announcement-empty">
            <Megaphone size={36} />
            <strong>No announcements found</strong>
            <span>Create your first announcement to get started.</span>
          </div>
        ) : filteredItems.map(item => (
          <article className="announcement-admin-card" key={item._id}>
            <div className="announcement-card-main">
              <div className="announcement-card-topline">
                <span className={`announcement-priority ${item.priority}`}>
                  {item.priority}
                </span>
                <span className={`announcement-status ${item.status}`}>
                  {item.status}
                </span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <div className="announcement-meta">
                <span><CalendarDays size={14} /> {formatDate(item.publishAt)}</span>
                <span><Users size={14} /> {
                  item.audienceType === 'everyone'
                    ? 'Everyone'
                    : item.audienceType === 'roles'
                      ? `${item.audienceRoles?.length || 0} roles`
                      : `${item.audienceUsers?.length || 0} users`
                }</span>
                <span><FileText size={14} /> {item.attachments?.length || 0} files</span>
                <span><Clock3 size={14} /> Expires: {formatDate(item.expiresAt)}</span>
              </div>
            </div>
            <div className="announcement-card-actions">
              <button title="Read analytics" onClick={() => loadAnalytics(item)}>
                <BarChart3 size={17} />
              </button>
              <button title="Edit" onClick={() => openEdit(item)}>
                <Edit3 size={17} />
              </button>
              <button className="danger" title="Delete" onClick={() => deleteAnnouncement(item)}>
                <Trash2 size={17} />
              </button>
            </div>
          </article>
        ))}
      </div>

      {modal && (
        <div className="announcement-overlay" onMouseDown={e => {
          if (e.target === e.currentTarget && !saving) setModal(false);
        }}>
          <form className="announcement-modal" onSubmit={saveAnnouncement}>
            <div className="announcement-modal-header">
              <div>
                <span>COMMUNICATION CENTER</span>
                <h2>{editing ? 'Edit Announcement' : 'Create Announcement'}</h2>
              </div>
              <button type="button" onClick={() => setModal(false)}><X /></button>
            </div>

            <div className="announcement-modal-body">
              {error && <div className="announcement-error">{error}</div>}

              <label className="announcement-field">
                <span>Announcement Title *</span>
                <input
                  value={form.title}
                  onChange={e => updateField('title', e.target.value)}
                  placeholder="Enter announcement title"
                  maxLength={180}
                  required
                />
              </label>

              <label className="announcement-field">
                <span>Description *</span>
                <textarea
                  value={form.description}
                  onChange={e => updateField('description', e.target.value)}
                  placeholder="Write your announcement..."
                  rows={6}
                  required
                />
              </label>

              <div className="announcement-form-grid">
                <label className="announcement-field">
                  <span>Priority</span>
                  <select value={form.priority} onChange={e => updateField('priority', e.target.value)}>
                    <option value="normal">Normal</option>
                    <option value="important">Important</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
                <label className="announcement-field">
                  <span>Status</span>
                  <select value={form.status} onChange={e => updateField('status', e.target.value)}>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
                <label className="announcement-field">
                  <span><CalendarDays size={14} /> Publish Date</span>
                  <input
                    type="datetime-local"
                    value={form.publishAt}
                    onChange={e => updateField('publishAt', e.target.value)}
                  />
                </label>
                <label className="announcement-field">
                  <span><Clock3 size={14} /> Expiry Date</span>
                  <input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={e => updateField('expiresAt', e.target.value)}
                  />
                </label>
              </div>

              <div className="announcement-field">
                <span>Target Audience</span>
                <div className="announcement-audience-options">
                  {[
                    ['everyone', 'Everyone'],
                    ['roles', 'Selected Roles'],
                    ['users', 'Selected Users']
                  ].map(([value, label]) => (
                    <button
                      type="button"
                      key={value}
                      className={form.audienceType === value ? 'active' : ''}
                      onClick={() => updateField('audienceType', value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {form.audienceType === 'roles' && (
                <div className="announcement-role-grid">
                  {ROLES.map(role => (
                    <label key={role.value} className="announcement-role-option">
                      <input
                        type="checkbox"
                        checked={form.audienceRoles.includes(role.value)}
                        onChange={() => toggleRole(role.value)}
                      />
                      {role.label}
                    </label>
                  ))}
                </div>
              )}

              {form.audienceType === 'users' && (
                <label className="announcement-field">
                  <span>Employee User IDs *</span>
                  <textarea
                    rows={3}
                    value={form.audienceUsers}
                    onChange={e => updateField('audienceUsers', e.target.value)}
                    placeholder="Paste MongoDB user IDs separated by commas"
                  />
                  <small>Backend ko valid MongoDB user IDs chahiye. IDs comma-separated enter kar.</small>
                </label>
              )}

              <div className="announcement-field">
                <span>Attachments</span>
                <div className="announcement-upload" onClick={() => fileRef.current?.click()}>
                  <Upload size={23} />
                  <strong>Click to upload files</strong>
                  <small>Images, PDF, DOC, DOCX, XLS, XLSX, TXT · Max 10MB each · 10 files</small>
                  <input ref={fileRef} type="file" multiple hidden onChange={handleFiles} />
                </div>

                {!!editing?.attachments?.length && (
                  <div className="announcement-file-list">
                    {editing.attachments.filter(file =>
                      !removedIds.includes(String(file._id))
                    ).map(file => {
                      const Icon = attachmentIcon(file);
                      return (
                        <div className="announcement-file" key={file._id}>
                          <Icon size={17} />
                          <span>{file.name}</span>
                          <button type="button" onClick={() => removeExistingFile(file._id)}>
                            <X size={15} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!!files.length && (
                  <div className="announcement-file-list">
                    {files.map((file, index) => (
                      <div className="announcement-file" key={`${file.name}-${index}`}>
                        <FileText size={17} />
                        <span>{file.name}</span>
                        <button type="button" onClick={() => removeNewFile(index)}>
                          <X size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="announcement-modal-footer">
              <button type="button" className="announcement-secondary-btn" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button type="submit" className="announcement-primary-btn" disabled={saving}>
                {saving ? <RefreshCw className="spin" size={17} /> : <Send size={17} />}
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Announcement'}
              </button>
            </div>
          </form>
        </div>
      )}

      {analytics && (
        <div className="announcement-overlay" onMouseDown={e => {
          if (e.target === e.currentTarget) setAnalytics(null);
        }}>
          <div className="announcement-analytics-modal">
            <div className="announcement-modal-header">
              <div>
                <span>READ ANALYTICS</span>
                <h2>{analytics.title}</h2>
              </div>
              <button onClick={() => setAnalytics(null)}><X /></button>
            </div>
            {analyticsLoading ? (
              <div className="announcement-empty"><RefreshCw className="spin" /> Loading...</div>
            ) : (
              <>
                <div className="announcement-read-total">
                  <Eye size={22} />
                  <div><small>Total Reads</small><strong>{analytics.totalReads}</strong></div>
                </div>
                <div className="announcement-reader-list">
                  {analytics.readers?.length ? analytics.readers.map((reader, index) => (
                    <div className="announcement-reader" key={reader._id || index}>
                      <div className="reader-avatar">{(reader.name || reader.email || 'U')[0].toUpperCase()}</div>
                      <div>
                        <strong>{reader.name || reader.email || 'Employee'}</strong>
                        <small>{reader.role || 'User'} · {formatDate(reader.readAt)}</small>
                      </div>
                    </div>
                  )) : <div className="announcement-empty">No reads recorded yet.</div>}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
