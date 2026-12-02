
import { useEffect, useState } from 'react';
import {
  Megaphone, Search, CalendarDays, Clock3, Eye,
  Image, FileText, X, AlertTriangle, RefreshCw,
  CheckCircle2, Paperclip, Download
} from 'lucide-react';
import api from '../api';
import '../styles/announcements.css';

const formatDate = value => value
  ? new Date(value).toLocaleString()
  : 'No expiry';

const isImage = file => file?.mimeType?.startsWith('image/');

export default function AnnouncementFeed() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  const loadFeed = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/announcements/feed');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Announcements load nahi ho paaye.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, []);

  const openAnnouncement = async item => {
    setSelected(item);

    if (!item.isRead) {
      try {
        await api.post(`/announcements/${item._id}/read`);
        setItems(prev => prev.map(a =>
          a._id === item._id ? { ...a, isRead: true } : a
        ));
        setSelected(prev => prev?._id === item._id
          ? { ...prev, isRead: true }
          : prev
        );
      } catch (err) {
        console.error('Announcement read status update failed:', err);
      }
    }
  };

  const filteredItems = items.filter(item => {
    const matchesSearch =
      item.title?.toLowerCase().includes(search.toLowerCase()) ||
      item.description?.toLowerCase().includes(search.toLowerCase());

    const matchesFilter =
      filter === 'all' ||
      (filter === 'unread' && !item.isRead) ||
      (filter === 'read' && item.isRead);

    return matchesSearch && matchesFilter;
  });

  const unreadCount = items.filter(item => !item.isRead).length;

  return (
    <div className="announcement-page announcement-employee-page">
      <div className="announcement-header">
        <div>
          <div className="announcement-eyebrow">
            <Megaphone size={15} /> COMPANY UPDATES
          </div>
          <h1>Announcements</h1>
          <p>Stay updated with the latest news and important updates.</p>
        </div>
        <div className="announcement-unread-counter">
          <span>{unreadCount}</span>
          <small>Unread</small>
        </div>
      </div>

      <div className="announcement-feed-controls">
        <div className="announcement-search">
          <Search size={17} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search announcements..."
          />
        </div>
        <div className="announcement-filter-tabs">
          {[
            ['all', 'All'],
            ['unread', `Unread (${unreadCount})`],
            ['read', 'Read']
          ].map(([value, label]) => (
            <button
              key={value}
              className={filter === value ? 'active' : ''}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="announcement-error">{error}</div>}

      {loading ? (
        <div className="announcement-empty"><RefreshCw className="spin" /> Loading announcements...</div>
      ) : filteredItems.length === 0 ? (
        <div className="announcement-empty">
          <Megaphone size={38} />
          <strong>{filter === 'unread' ? 'You are all caught up!' : 'No announcements found'}</strong>
          <span>{filter === 'unread' ? 'There are no unread announcements.' : 'New company updates will appear here.'}</span>
        </div>
      ) : (
        <div className="announcement-feed-grid">
          {filteredItems.map(item => (
            <article
              className={`announcement-feed-card ${!item.isRead ? 'unread' : ''}`}
              key={item._id}
              onClick={() => openAnnouncement(item)}
            >
              <div className="announcement-feed-card-top">
                <span className={`announcement-priority ${item.priority}`}>
                  {item.priority === 'urgent' && <AlertTriangle size={12} />}
                  {item.priority}
                </span>
                {!item.isRead ? (
                  <span className="announcement-unread-tag"><span /> New</span>
                ) : (
                  <span className="announcement-read-tag"><CheckCircle2 size={13} /> Read</span>
                )}
              </div>

              <h3>{item.title}</h3>
              <p>{item.description}</p>

              {!!item.attachments?.length && (
                <div className="announcement-attachment-preview">
                  {item.attachments.slice(0, 3).map((file, index) => (
                    <div key={file._id || index}>
                      {isImage(file) ? <Image size={14} /> : <FileText size={14} />}
                      <span>{file.name}</span>
                    </div>
                  ))}
                  {item.attachments.length > 3 && (
                    <small>+{item.attachments.length - 3} more</small>
                  )}
                </div>
              )}

              <div className="announcement-feed-footer">
                <span><CalendarDays size={13} /> {formatDate(item.publishAt)}</span>
                <button type="button" onClick={e => {
                  e.stopPropagation();
                  openAnnouncement(item);
                }}>
                  Read More <Eye size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {selected && (
        <div className="announcement-overlay" onMouseDown={e => {
          if (e.target === e.currentTarget) setSelected(null);
        }}>
          <div className="announcement-detail-modal">
            <div className="announcement-modal-header">
              <div>
                <span>COMPANY ANNOUNCEMENT</span>
                <h2>{selected.title}</h2>
              </div>
              <button onClick={() => setSelected(null)}><X /></button>
            </div>

            <div className="announcement-detail-body">
              <div className="announcement-detail-meta">
                <span className={`announcement-priority ${selected.priority}`}>
                  {selected.priority}
                </span>
                <span><CalendarDays size={14} /> {formatDate(selected.publishAt)}</span>
                <span><Clock3 size={14} /> Expires: {formatDate(selected.expiresAt)}</span>
              </div>

              <div className="announcement-detail-description">
                {selected.description}
              </div>

              {!!selected.attachments?.length && (
                <div className="announcement-detail-attachments">
                  <h3><Paperclip size={17} /> Attachments ({selected.attachments.length})</h3>
                  <div className="announcement-detail-file-grid">
                    {selected.attachments.map((file, index) => (
                      <div className="announcement-detail-file" key={file._id || index}>
                        {isImage(file) ? (
                          <a href={file.url} target="_blank" rel="noreferrer">
                            <img src={file.url} alt={file.name || 'Announcement attachment'} />
                          </a>
                        ) : (
                          <div className="announcement-document-icon"><FileText size={28} /></div>
                        )}
                        <div className="announcement-detail-file-info">
                          <strong title={file.name}>{file.name}</strong>
                          <a href={file.url} target="_blank" rel="noreferrer">
                            {isImage(file) ? 'View image' : 'Open / Download'}
                            <Download size={13} />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="announcement-modal-footer">
              <span className="announcement-read-confirmation">
                <CheckCircle2 size={16} /> Marked as read
              </span>
              <button className="announcement-primary-btn" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}