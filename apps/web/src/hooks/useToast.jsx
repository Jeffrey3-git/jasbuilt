import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (message, { type = 'success', title, duration = 3200 } = {}) => {
      const id = ++nextId.current;
      setToasts((current) => [...current.slice(-2), { id, message, type, title }]);
      setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      show,
      success: (message, opts) => show(message, { ...opts, type: 'success' }),
      error: (message, opts) => show(message, { ...opts, type: 'error', duration: 5000 }),
      info: (message, opts) => show(message, { ...opts, type: 'info' }),
      dismiss,
    }),
    [show, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const Icon = ICONS[toast.type] || Info;
            return (
              <motion.div
                key={toast.id}
                layout
                className={`toast toast-${toast.type}`}
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              >
                <Icon size={18} strokeWidth={2.25} className="toast-icon" />
                <div className="toast-text">
                  {toast.title && <strong>{toast.title}</strong>}
                  <span>{toast.message}</span>
                </div>
                <button
                  type="button"
                  className="toast-close"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                >
                  <X size={14} />
                </button>
                <span className="toast-progress" />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

const noop = () => {};
const fallback = { show: noop, success: noop, error: noop, info: noop, dismiss: noop };

// Falls back to no-ops outside the provider (e.g. isolated component tests).
export const useToast = () => useContext(ToastContext) || fallback;
