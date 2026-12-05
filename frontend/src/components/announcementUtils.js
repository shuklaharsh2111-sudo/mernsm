// Shared helpers for the Announcement screens (admin manager + employee feed).

export const ROLE_LABELS = {
  operation_manager: 'Operation Manager',
  reporting_manager: 'Reporting Manager',
  sme: 'SME',
  smi: 'SMI',
  des: 'Designer',
  hr: 'HR',
  finance: 'Finance',
  clients: 'Clients',
  admin: 'Admin'
};

export const ROLES = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }));

export const PRIORITIES = [
  { value: 'normal', label: 'Normal' },
  { value: 'important', label: 'Important' },
  { value: 'urgent', label: 'Urgent' }
];

export const roleLabel = (role) => ROLE_LABELS[role] || (role ? String(role) : 'User');

export const initials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'A';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
};

export const formatDateTime = (value, fallback = '—') => {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const formatDay = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

export const timeAgo = (value) => {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff)) return '';
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  return formatDay(value);
};

// "Expires in 2 days" style info for the employee feed.
export const expiryInfo = (item) => {
  if (!item?.expiresAt) return null;
  const ms = new Date(item.expiresAt).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return { label: 'Expired', soon: false };
  const hrs = Math.ceil(ms / 3600000);
  if (hrs < 24) return { label: `Expires in ${hrs}h`, soon: true };
  const days = Math.ceil(hrs / 24);
  return { label: `Expires in ${days} day${days > 1 ? 's' : ''}`, soon: days <= 3 };
};

// Where an announcement stands from the admin's point of view.
export const scheduleState = (item) => {
  if (item.status === 'draft') return 'draft';
  if (item.status === 'archived') return 'archived';
  const now = Date.now();
  if (item.publishAt && new Date(item.publishAt).getTime() > now) return 'scheduled';
  if (item.expiresAt && new Date(item.expiresAt).getTime() <= now) return 'expired';
  return 'live';
};

export const STATE_LABELS = {
  live: 'Live',
  scheduled: 'Scheduled',
  draft: 'Draft',
  expired: 'Expired',
  archived: 'Archived'
};

export const audienceLabel = (item) => {
  if (item.audienceType === 'roles') {
    const roles = item.audienceRoles || [];
    if (!roles.length) return 'No roles';
    return roles.length <= 2 ? roles.map(roleLabel).join(', ') : `${roles.length} roles`;
  }
  if (item.audienceType === 'users') {
    const n = item.audienceUsers?.length || 0;
    return `${n} user${n === 1 ? '' : 's'}`;
  }
  return 'Everyone';
};

export const bucketOf = (value) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today.getTime() - new Date(value).setHours(0, 0, 0, 0)) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays < 7) return 'This week';
  if (diffDays < 31) return 'This month';
  return 'Earlier';
};

export const BUCKET_ORDER = ['Today', 'This week', 'This month', 'Earlier'];

export const formatBytes = (n) => {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
};

export const isImage = (file) => !!file?.mimeType?.startsWith('image/');

export const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain'
];

// Splits text into plain strings and URLs so links can be rendered safely
// as real <a> elements (no innerHTML involved).
export const splitLinks = (text = '') => String(text).split(/(https?:\/\/[^\s<]+)/g);
export const isUrl = (part) => /^https?:\/\//.test(part);
