import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../api';
import { useAuth } from '../AuthContext';
import {
  isMuted,
  setMuted as saveMuted,
  setSoundOwner,
  playNotification,
  audioState,
  showSystemNotification
} from './sound';
const NotificationContext = createContext(null);
const TONE_ORDER = ['danger', 'warning', 'success', 'info'];
const loudestTone = (list) =>
  [...list].sort(
    (a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone)
  )[0]?.tone || 'info';
const POLL_MS = 3000;
const TOAST_MS = 7000;
const alertKey = (uid) => `notifAlerted_${uid || 'guest'}`;
const getAlerted = (uid) => {
  try {
    return new Set(
      JSON.parse(localStorage.getItem(alertKey(uid)) || '[]')
    );
  } catch {
    return new Set();
  }
};
const saveAlerted = (uid, set) => {
  try {
    localStorage.setItem(
      alertKey(uid),
      JSON.stringify([...set].slice(-200))
    );
  } catch {}
};
export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role || 'guest';
  const userId = user?.id || user?._id;
  setSoundOwner(role);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [mutedBy, setMutedBy] = useState({
    role,
    value: isMuted()
  });
  const muted = mutedBy.role === role
    ? mutedBy.value
    : isMuted();
  const known = useRef(null);
  const baseTitle = useRef(
    typeof document !== 'undefined' ? document.title : ''
  );
  const dismiss = useCallback((id) => {
    setToasts(list => list.filter(item => item.id !== id));
  }, []);
  const receiveNotification = useCallback((notification) => {
    if (!notification?.id) return;
    if (known.current?.has(notification.id)) return;
    if (known.current === null) {
      known.current = new Set();
    }
    known.current.add(notification.id);
    setItems(list => [
      notification,
      ...list.filter(item => item.id !== notification.id)
    ].slice(0, 40));
    if (!notification.read) {
      setUnread(count => count + 1);
    }
    const alerted = getAlerted(userId);
    alerted.add(notification.id);
    saveAlerted(userId, alerted);
    playNotification(notification.tone || 'info');
    if (document.hidden && !isMuted()) {
      showSystemNotification(notification);
    }
    if (audioState() !== 'running' && document.hidden) {
      document.title = `New notification - ${baseTitle.current}`;
    }
    setToasts(list => [
      notification,
      ...list.filter(item => item.id !== notification.id)
    ].slice(0, 4));
    setTimeout(() => dismiss(notification.id), TOAST_MS);
  }, [dismiss, userId]);
  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      const list = data.notifications || [];
      if (known.current === null) {
        known.current = new Set(list.map(item => item.id));
        const alerted = getAlerted(userId);
        const newOnes = list.filter(
          item => !item.read && !alerted.has(item.id)
        );
        if (newOnes.length) {
          newOnes.forEach(item => alerted.add(item.id));
          saveAlerted(userId, alerted);
          playNotification(loudestTone(newOnes));
        }
      } else {
        const fresh = list.filter(
          item => !known.current.has(item.id)
        );
        fresh.forEach(item => known.current.add(item.id));
        if (fresh.length) {
          const alerted = getAlerted(userId);
          fresh.forEach(item => alerted.add(item.id));
          saveAlerted(userId, alerted);
          playNotification(loudestTone(fresh));
          if (document.hidden && !isMuted()) {
            fresh.slice(0, 3).forEach(showSystemNotification);
          }
          if (audioState() !== 'running' && document.hidden) {
            document.title = `New notification - ${baseTitle.current}`;
          }
          setToasts(current => [
            ...fresh.slice(0, 3),
            ...current
          ].slice(0, 4));
          fresh.slice(0, 3).forEach(item => {
            setTimeout(() => dismiss(item.id), TOAST_MS);
          });
        }
      }
      setItems(list);
      setUnread(data.unreadCount || 0);
    } catch {
      // Offline or signed out.
    }
  }, [dismiss, userId]);
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    let socket;
    known.current = null;
    const initialize = async () => {
      await load();
      if (!active) return;
      socket = io({
        withCredentials: true
      });
      socket.on('connect_error', error => {
        console.error('Notification socket:', error.message);
      });
      socket.on('notification:new', receiveNotification);
    };
    initialize();
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      active = false;
      clearInterval(timer);
      socket?.disconnect();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [user, load, receiveNotification]);
  useEffect(() => {
    document.title = unread > 0
      ? `(${unread}) ${baseTitle.current}`
      : baseTitle.current;
    return () => {
      document.title = baseTitle.current;
    };
  }, [unread]);
  const markRead = useCallback(async (id) => {
    const existing = items.find(item => item.id === id);
    if (!existing || existing.read) return;
    setItems(list =>
      list.map(item =>
        item.id === id ? { ...item, read: true } : item
      )
    );
    setUnread(count => Math.max(0, count - 1));
    try {
      await api.put(`/notifications/${id}/read`);
    } catch {}
  }, [items]);
  const markAllRead = useCallback(async () => {
    setItems(list =>
      list.map(item => ({ ...item, read: true }))
    );
    setUnread(0);
    try {
      await api.put('/notifications/read-all');
    } catch {}
  }, []);
  const clearAll = useCallback(async () => {
    setItems([]);
    setUnread(0);
    try {
      await api.delete('/notifications');
    } catch {}
  }, []);
  const open = useCallback((notification) => {
    dismiss(notification.id);
    if (!notification.read) {
      markRead(notification.id);
    }
    if (notification.link) {
      // the super admin's announcements page lives under /superadmin
      const target = user?.isSuperAdmin
        ? notification.link.replace('/admin/announcements', '/superadmin/announcements')
        : notification.link;
      navigate(target);
    }
  }, [dismiss, markRead, navigate, user]);
  const toggleMuted = useCallback(() => {
    const next = !isMuted();
    saveMuted(next);
    setMutedBy({ role, value: next });
  }, [role]);
  const value = useMemo(() => ({
    items,
    unread,
    toasts,
    muted,
    dismiss,
    open,
    markRead,
    markAllRead,
    clearAll,
    toggleMuted,
    reload: load
  }), [
    items,
    unread,
    toasts,
    muted,
    dismiss,
    open,
    markRead,
    markAllRead,
    clearAll,
    toggleMuted,
    load
  ]);
  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};
export const useNotifications = () =>
  useContext(NotificationContext);