import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send } from 'lucide-react';

// One "Are you sure?" dialog for the whole app, styled like the logout confirmation.
//   const confirm = useConfirm();
//   if (!(await confirm({ title: 'Send message?', message: 'Are you sure you want to send this?' }))) return;
const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
  const [opts, setOpts] = useState(null);
  const resolver = useRef(null);
  const openedAt = useRef(0);

  const confirm = useCallback((o = {}) => new Promise((resolve) => {
    if (resolver.current) resolver.current(false);
    resolver.current = resolve;
    openedAt.current = Date.now();
    setOpts(o);
  }), []);

  const close = useCallback((result) => {
    const done = resolver.current;
    resolver.current = null;
    setOpts(null);
    if (done) done(result);
  }, []);

  // Esc cancels. Captured first so a pop-up underneath does not also close.
  useEffect(() => {
    if (!opts) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(false); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [opts, close]);

  const Icon = opts?.icon || Send;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {opts && createPortal(
        <div className="logout-confirm-backdrop confirm-layer" onClick={() => close(false)}>
          <div
            className="logout-confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="send-confirm-title"
            aria-describedby="send-confirm-text"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="logout-confirm-icon"><Icon size={22} /></div>
            <h3 id="send-confirm-title">{opts.title || 'Send this?'}</h3>
            <p id="send-confirm-text">{opts.message || 'Are you sure you want to send this?'}</p>
            <div className="logout-confirm-actions">
              <button type="button" className="logout-confirm-cancel" onClick={() => close(false)}>
                {opts.cancelText || 'Cancel'}
              </button>
              <button
                type="button"
                className="logout-confirm-yes"
                autoFocus
                onClick={() => { if (Date.now() - openedAt.current > 250) close(true); }}
              >
                {opts.confirmText || 'Yes, send'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </ConfirmContext.Provider>
  );
}

// Falls back to the browser's own confirm if used outside the provider.
export const useConfirm = () => useContext(ConfirmContext) || ((o = {}) => Promise.resolve(window.confirm(o.message || 'Are you sure?')));
