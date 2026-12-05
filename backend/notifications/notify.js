import Notification from './Notification.js';
import Sme from '../sme/Sme.js';
import Company from '../company/Company.js';
import { roleModels, Client } from '../admin/UserModels.js';

let notificationIO = null;

export const setNotificationIO = (io) => {
  notificationIO = io;
};

const LINKS = {
  creatives: {
    admin: '/admin/creatives',
    operation_manager: '/om/creatives',
    reporting_manager: '/rm/creatives',
    sme: '/sme/pending-creatives',
    des: '/des/creatives',
    clients: '/client/calendar'
  },
  meetings: {
    admin: '/admin/meetings',
    operation_manager: '/om/meetings',
    reporting_manager: '/rm/meetings',
    sme: '/sme'
  },
  tasks: {
    admin: '/admin',
    operation_manager: '/om',
    reporting_manager: '/rm/team',
    sme: '/sme',
    smi: '/smi'
  },
  sops: {
    sme: '/sme',
    smi: '/smi'
  },
  invoices: {
    admin: '/admin/invoices',
    operation_manager: '/om/invoices'
  },
  team: {
    reporting_manager: '/rm/team'
  },
  forms: {
    sme: '/sme/companies',
    smi: '/smi/companies',
    clients: '/client/forms'
  },
  suggestions: {
    admin: '/admin/suggestions',
    hr: '/hr/suggestions'
  },
  announcement: {
    admin: '/admin/announcements',
    operation_manager: '/om/announcements',
    reporting_manager: '/rm/announcements',
    sme: '/sme/announcements',
    smi: '/smi/announcements',
    des: '/des/announcements',
    hr: '/hr/announcements',
    clients: '/client/announcements'
  },
  home: {
    admin: '/admin',
    operation_manager: '/om',
    reporting_manager: '/rm',
    sme: '/sme',
    smi: '/smi',
    des: '/des',
    hr: '/hr/recruitment',
    clients: '/client'
  }
};

export const linkFor = (role, topic) =>
  LINKS[topic]?.[role] || LINKS.home[role] || '/';

const actorInfo = async (actor) => {
  if (!actor?.id) {
    return {
      actorId: null,
      actorName: '',
      actorRole: ''
    };
  }

  try {
    const Model = roleModels[actor.role];
    const user = Model
      ? await Model.findById(actor.id).select('name fullname email').lean()
      : null;

    return {
      actorId: actor.id,
      actorName: user?.name || user?.fullname || user?.email || '',
      actorRole: actor.role
    };
  } catch {
    return {
      actorId: actor.id,
      actorName: '',
      actorRole: actor.role
    };
  }
};

const fill = (text, name) =>
  String(text || '').replaceAll('{actor}', name || 'Someone');

const notificationView = (n) => ({
  id: String(n._id),
  topic: n.topic,
  tone: n.tone,
  title: n.title,
  message: n.message,
  link: n.link,
  actorName: n.actorName,
  actorRole: n.actorRole,
  read: Boolean(n.readAt),
  createdAt: n.createdAt
});

export const notifyUsers = async (recipients, payload, actor) => {
  try {
    const who = await actorInfo(actor);
    const seen = new Set();
    const rows = [];

    for (const recipient of recipients || []) {
      if (!recipient?.id || !recipient?.role) continue;

      const role = String(recipient.role).toLowerCase();
      const id = String(recipient.id);
      const key = `${role}:${id}`;

      if (seen.has(key)) continue;
      seen.add(key);

      if (who.actorId && id === String(who.actorId)) continue;

      const requestedTone = payload.tone || 'info';
      const tone = requestedTone === 'urgent'
        ? 'danger'
        : ['info', 'success', 'warning', 'danger'].includes(requestedTone)
          ? requestedTone
          : 'info';

      rows.push({
        userId: recipient.id,
        role,
        topic: payload.topic || 'general',
        tone,
        title: fill(payload.title, who.actorName),
        message: fill(payload.message, who.actorName),
        link: payload.link || `${linkFor(role, payload.topic)}${payload.linkQuery || ''}`,
        ...who
      });
    }

    if (!rows.length) return [];

    const saved = await Notification.insertMany(rows);

    for (const notification of saved) {
      const room = `${notification.role}:${notification.userId}`;

      notificationIO?.to(room).emit(
        'notification:new',
        notificationView(notification)
      );
    }

    return saved;
  } catch (error) {
    console.error('Notification error:', error.message);
    return [];
  }
};

export const roleRecipients = async (roles) => {
  const groups = await Promise.all(
    roles.map(async (role) => {
      const Model = roleModels[role];
      const docs = Model
        ? await Model.find().select('_id').lean()
        : [];

      return docs.map(doc => ({
        id: doc._id,
        role
      }));
    })
  );

  return groups.flat();
};

export const notifyRoles = async (roles, payload, actor) => {
  try {
    return await notifyUsers(
      await roleRecipients(roles),
      payload,
      actor
    );
  } catch (error) {
    console.error('Notification error:', error.message);
    return [];
  }
};

export const notifyReviewers = async (smeId, payload, actor) => {
  try {
    const recipients = await roleRecipients([
      'admin',
      'operation_manager'
    ]);

    const sme = await Sme.findById(smeId)
      .select('reportingManagerId')
      .lean();

    if (sme?.reportingManagerId) {
      recipients.push({
        id: sme.reportingManagerId,
        role: 'reporting_manager'
      });
    }

    return await notifyUsers(recipients, payload, actor);
  } catch (error) {
    console.error('Notification error:', error.message);
    return [];
  }
};

export const notifyCompanyClients = async (companyId, payload, actor) => {
  try {
    const id = companyId?._id || companyId;
    if (!id) return [];

    // A company's login can be linked either way: Client.companies has the company,
    // or Company.clientUser points at the client. Notify both so no client is missed.
    const [linked, company] = await Promise.all([
      Client.find({ companies: id }).select('_id').lean(),
      Company.findById(id).select('clientUser').lean()
    ]);

    const ids = new Set(linked.map(client => String(client._id)));
    if (company?.clientUser) ids.add(String(company.clientUser));

    return await notifyUsers(
      [...ids].map(clientId => ({
        id: clientId,
        role: 'clients'
      })),
      payload,
      actor
    );
  } catch (error) {
    console.error('Notification error:', error.message);
    return [];
  }
};
