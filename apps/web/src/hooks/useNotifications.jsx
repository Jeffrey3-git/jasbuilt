import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiGet } from '../lib/api';
import { useAuth } from './useAuth';

const CHECK_EVERY = 2 * 60 * 1000;
const REST = 20 * 1000; // Switching tabs quickly shouldn't send a request each time

const NotificationsContext = createContext({ unread: 0, clearUnread: () => {} });

/** Keeps the bell's count fresh while the tab is open and visible. */
export const NotificationsProvider = ({ children }) => {
  const { token } = useAuth();
  const [unread, setUnread] = useState(0);
  const clearUnread = useCallback(() => setUnread(0), []);

  useEffect(() => {
    setUnread(0);
    if (!token) return undefined;

    const controller = new AbortController();
    let last = 0;
    const check = () => {
      if (document.hidden || Date.now() - last < REST) return;
      last = Date.now();
      apiGet('/api/notifications/unread', { token, signal: controller.signal })
        .then((result) => result.ok && setUnread(Number(result.data?.unread) || 0))
        .catch(() => {}); // Aborted
    };

    check();
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [token]);

  const value = useMemo(() => ({ unread, clearUnread }), [unread, clearUnread]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
};

export const useNotifications = () => useContext(NotificationsContext);
