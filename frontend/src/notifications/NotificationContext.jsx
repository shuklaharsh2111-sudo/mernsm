import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { useAuth } from '../AuthContext';
import { isMuted, setMuted as saveMuted, setSoundOwner, playNotification, audioState, showSystemNotification } from './sound';

const NotificationContext = createContext(null);
const TONE_ORDER = ['danger', 'warning', 'success', 'info'];
const loudestTone = (list) => [...list].sort((a, b) => TONE_ORDER.indexOf(a.tone) - TONE_ORDER.indexOf(b.tone))[0]?.tone || 'info';
const POLL_MS = 3000;
const TOAST_MS = 7000;

// ids of notifications the person has already been alerted about (sound/toast), remembered per user in this browser
const alertKey = (uid) => `notifAlerted_${uid || 'guest'}`;
const getAlerted = (uid) => {
  try { return new Set(JSON.parse(localStorage.getItem(alertKey(uid)) || '[]')); } catch { return new Set(); }
};
const saveAlerted = (uid, set) => {
  try { localStorage.setItem(alertKey(uid), JSON.stringify([...set].slice(-200))); } catch { /* ignore */ }
};

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  // each panel (role) has its own notification sound settings; switch to this role's before anything reads them
  const role = user?.role || 'guest';
  setSoundOwner(role);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [mutedBy, setMutedBy] = useState({ role, value: isMuted() });
  const muted = mutedBy.role === role ? mutedBy.value : isMuted();
  // ids already shown. null until the first load, so old notifications do not ring when you open the app.
  const known = useRef(null);
  const baseTitle = useRef(typeof document !== 'undefined' ? document.title : '');

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      const list = data.notifications || [];
      if (known.current === null) {
        known.current = new Set(list.map((n) => n.id));
        // First load (login / refresh / new tab): ring only for unread notifications this person has NOT been alerted about before.
        // Alerted ids are remembered per user in this browser, so an unread notification never rings twice; it stays unread until clicked.
        const alerted = getAlerted(user?.id || user?._id);
        const newOnes = list.filter((n) => !n.read && !alerted.has(n.id));
        if (newOnes.length) {
          newOnes.forEach((n) => alerted.add(n.id));
          saveAlerted(user?.id || user?._id, alerted);
          playNotification(loudestTone(newOnes));
        }
      } else {
        const fresh = list.filter((n) => !known.current.has(n.id));
        fresh.forEach((n) => known.current.add(n.id));
        if (fresh.length) {
          const alerted = getAlerted(user?.id || user?._id);
          fresh.forEach((n) => alerted.add(n.id));
          saveAlerted(user?.id || user?._id, alerted);
          playNotification(loudestTone(fresh));
          // tab in the background: also raise a system notification, which makes the OS play its own sound
          if (document.hidden && !isMuted()) fresh.slice(0, 3).forEach(showSystemNotification);
          // if the browser is still blocking sound, at least flag it in the tab title so it is noticed
          if (audioState() !== 'running' && document.hidden) document.title = `New notification - ${baseTitle.current}`;
          setToasts((t) => [...fresh.slice(0, 3), ...t].slice(0, 4));
          fresh.slice(0, 3).forEach((n) => setTimeout(() => dismiss(n.id), TOAST_MS));
        }
      }
      setItems(list);
      setUnread(data.unreadCount || 0);
    } catch {
      /* offline or signed out: try again on the next tick */
    }
  }, [dismiss, user]);

  useEffect(() => {
    if (!user) return undefined;
    known.current = null;
    load();
    const timer = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [user, load]);

  // "(3) Neuro" in the browser tab so it is visible from other tabs too
  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) ${baseTitle.current}` : baseTitle.current;
    return () => { document.title = baseTitle.current; };
  }, [unread]);

  const markRead = useCallback(async (id) => {
    setItems((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnread((c) => Math.max(0, c - 1));
    try { await api.put(`/notifications/${id}/read`); } catch { /* ignore */ }
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    try { await api.put('/notifications/read-all'); } catch { /* ignore */ }
  }, []);

  const clearAll = useCallback(async () => {
    setItems([]);
    setUnread(0);
    try { await api.delete('/notifications'); } catch { /* ignore */ }
  }, []);

  const open = useCallback((n) => {
    dismiss(n.id);
    if (!n.read) markRead(n.id);
    if (n.link) navigate(n.link);
  }, [dismiss, markRead, navigate]);

  const toggleMuted = useCallback(() => {
    const next = !isMuted();
    saveMuted(next);
    setMutedBy({ role, value: next });
  }, [role]);

  const value = useMemo(() => ({
    items, unread, toasts, muted, dismiss, open, markRead, markAllRead, clearAll, toggleMuted, reload: load
  }), [items, unread, toasts, muted, dismiss, open, markRead, markAllRead, clearAll, toggleMuted, load]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

export const useNotifications = () => useContext(NotificationContext);