import Announcement from './Announcement.js';
import { ANNOUNCEMENT_ROLES } from './announcementHelpers.js';
import { notifyUsers, roleRecipients } from '../notifications/notify.js';

const TONE = { urgent: 'danger', important: 'warning', normal: 'info' };
const LABEL = {
  urgent: 'Urgent announcement',
  important: 'Important announcement',
  normal: 'New announcement'
};

// "true" / "false" strings from multipart forms, real booleans, or a fallback.
export const parseFlag = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback;
  return value === true || value === 'true' || value === '1';
};

const snippet = (text = '', max = 160) => {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

export const announcementRecipients = async (announcement) => {
  if (announcement.audienceType === 'roles') {
    return roleRecipients(announcement.audienceRoles || []);
  }

  const everyone = await roleRecipients(ANNOUNCEMENT_ROLES);

  if (announcement.audienceType === 'users') {
    const selected = new Set((announcement.audienceUsers || []).map(String));
    return everyone.filter((user) => selected.has(String(user.id)));
  }

  return everyone;
};

// Sends the bell notification (+ live socket push) to everyone in the audience.
// Returns how many notifications were created.
export const sendAnnouncementNotifications = async (announcement, actor, { updated = false } = {}) => {
  try {
    if (announcement.status !== 'published') return 0;

    const now = new Date();
    if (new Date(announcement.publishAt) > now) return 0;
    if (announcement.expiresAt && new Date(announcement.expiresAt) <= now) return 0;

    const recipients = await announcementRecipients(announcement);
    if (!recipients.length) return 0;

    const priority = announcement.priority || 'normal';
    const label = updated ? 'Announcement updated' : LABEL[priority] || LABEL.normal;

    const saved = await notifyUsers(recipients, {
      topic: 'announcement',
      tone: TONE[priority] || 'info',
      title: `${label}: ${announcement.title}`,
      message: snippet(announcement.description),
      // opens this exact announcement on the announcements page
      linkQuery: `?open=${announcement._id}`
    }, actor);

    return saved.length;
  } catch (error) {
    console.error('Announcement notification failed:', error.message);
    return 0;
  }
};

// Scheduled announcements: notify when their publish time arrives.
export const startAnnouncementScheduler = (intervalMs = 30 * 1000) => {
  const tick = async () => {
    try {
      const due = await Announcement.find({
        notifyPending: true,
        status: 'published',
        publishAt: { $lte: new Date() }
      });

      for (const item of due) {
        // claim it first so it can never be sent twice
        const claimed = await Announcement.findOneAndUpdate(
          { _id: item._id, notifyPending: true },
          { $set: { notifyPending: false } }
        );
        if (!claimed) continue;

        await sendAnnouncementNotifications(item, {
          id: String(item.createdBy),
          role: item.creatorRole || 'admin'
        });
      }

      // drafts / archived items never go out
      await Announcement.updateMany(
        { notifyPending: true, status: { $ne: 'published' } },
        { $set: { notifyPending: false } }
      );
    } catch (error) {
      console.error('Announcement scheduler error:', error.message);
    }
  };

  tick();
  return setInterval(tick, intervalMs);
};
