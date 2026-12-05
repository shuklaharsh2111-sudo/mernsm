
export const ANNOUNCEMENT_ROLES = [
  'admin',
  'operation_manager',
  'reporting_manager',
  'sme',
  'smi',
  'des',
  'hr',
  'finance',
  'clients'
];

export const getUserId = (user) =>
  String(user?._id || user?.id || '');

export const canManageAnnouncement = (user, announcement) => {
  if (!user) return false;
  if (user.isSuperAdmin) return true;

  return (
    user.role === 'admin' &&
    String(announcement.createdBy) === getUserId(user)
  );
};

export const canViewAnnouncement = (announcement, user) => {
  if (!user) return false;

  if (user.isSuperAdmin) return true;

  if (announcement.audienceType === 'everyone') return true;

  if (announcement.audienceType === 'roles') {
    return announcement.audienceRoles.includes(user.role);
  }

  if (announcement.audienceType === 'users') {
    return announcement.audienceUsers.some(
      id => String(id) === getUserId(user)
    );
  }

  return false;
};

export const isAnnouncementActive = (announcement, now = new Date()) => {
  if (announcement.status !== 'published') return false;
  if (new Date(announcement.publishAt) > now) return false;

  if (
    announcement.expiresAt &&
    new Date(announcement.expiresAt) < now
  ) return false;

  return true;
};

export const isAnnouncementRead = (announcement, user) => {
  const userId = getUserId(user);

  return announcement.readBy.some(
    item => String(item.userId) === userId
  );
};
