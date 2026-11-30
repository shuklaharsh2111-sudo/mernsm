import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, CalendarDays, Clock3, Sun, Moon } from 'lucide-react';
import { useAuth } from './AuthContext';
import { titleFor } from './navConfig';
import NotificationBell from './notifications/NotificationBell';
import { useTheme } from './theme/ThemeContext';
const FALLBACK_QUOTES = [
  { quote: 'Great things are done by a series of small things brought together.', author: 'Vincent van Gogh' },
  { quote: 'The secret of getting ahead is getting started.', author: 'Mark Twain' },
  { quote: 'Believe you can and you are halfway there.', author: 'Theodore Roosevelt' },
  { quote: 'Success is the sum of small efforts, repeated day in and day out.', author: 'Robert Collier' },
  { quote: 'It always seems impossible until it is done.', author: 'Nelson Mandela' },
  { quote: 'Do what you can, with what you have, where you are.', author: 'Theodore Roosevelt' },
  { quote: 'Your limitation—it’s only your imagination.', author: 'Unknown' },
  { quote: 'Dream big. Start small. Act now.', author: 'Robin Sharma' },
  { quote: 'Great things never come from comfort zones.', author: 'Unknown' },
  { quote: 'Focus on progress, not perfection.', author: 'Unknown' }
];
const getDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const getQuoteIndex = (userId, date, length) => {
  const value = `${userId}-${date}`;
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % length;
};
const Topbar = ({ onMenu }) => {
  const { user } = useAuth();
  const { theme, update } = useTheme();
  const isLight = theme.mode === 'light';
  const { pathname } = useLocation();
  const [now, setNow] = useState(new Date());
  const [quotes, setQuotes] = useState(FALLBACK_QUOTES);
  const userId = String(
    user?._id || user?.id || user?.userId || user?.email || user?.name || 'guest'
  );
  const dateKey = getDateKey(now);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const fetchQuotes = async () => {
      try {
        const response = await fetch(
          'https://dummyjson.com/quotes?limit=0&select=quote,author',
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error('Quotes API unavailable');
        const data = await response.json();
        if (Array.isArray(data.quotes) && data.quotes.length > 0) {
          setQuotes(data.quotes);
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          setQuotes(FALLBACK_QUOTES);
        }
      }
    };
    fetchQuotes();
    return () => controller.abort();
  }, []);
  const dailyQuote = useMemo(() => {
    const index = getQuoteIndex(userId, dateKey, quotes.length);
    return quotes[index];
  }, [userId, dateKey, quotes]);
  const found = titleFor(user?.role, pathname, !!user?.isSuperAdmin);
  const isHome = ['/sme', '/admin', '/om', '/rm', '/smi', '/des'].includes(pathname);
  const hour = now.getHours();
  const greeting = hour < 12
    ? 'Good Morning'
    : hour < 17
      ? 'Good Afternoon'
      : 'Good Evening';
  const title = isHome
    ? `${greeting}, ${user?.name || 'there'}!`
    : found.title;
  const section = found.section;
  const date = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const time = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return (
    <header className="app-topbar">
      <button
        type="button"
        className="top-menu"
        onClick={onMenu}
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>
      <div className="top-title">
        <span>
          {user?.isSuperAdmin
            ? 'Super Admin'
            : {
                admin: 'Administration',
                operation_manager: 'Operations Workspace',
                reporting_manager: 'Manager Workspace',
                sme: 'SME Workspace',
                des: 'Designer Workspace',
                smi: 'SMI Workspace',
                hr: 'HR Workspace',
                clients: 'Client Workspace'
              }[user?.role] || 'Workspace'} · {section}
        </span>
        <h1>{title}</h1>
      </div>
      {user && (
        <div className="top-daily-quote" key={`${userId}-${dateKey}`}>
          <span className="quote-mark">“</span>
          <div className="quote-content">
            <span className="quote-label">DAILY INSPIRATION</span>
            <p>{dailyQuote.quote}</p>
            <span className="quote-author">— {dailyQuote.author}</span>
          </div>
        </div>
      )}
      <div className="top-meta">
        <span className="top-chip">
          <CalendarDays size={15} /> {date}
        </span>
        <span className="top-chip">
          <Clock3 size={15} /> {time}
        </span>
        <button
          type="button"
          className="top-theme"
          onClick={() => update({ mode: isLight ? 'dark' : 'light' })}
          aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
          title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {isLight ? <Moon size={17} /> : <Sun size={17} />}
        </button>
        <NotificationBell />
      </div>
    </header>
  );
};
export default Topbar;
