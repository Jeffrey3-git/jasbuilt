import { useEffect } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import { apiGet } from '../lib/api';

/**
 * Re-checks a saved session once per token, so a changed role shows up without
 * signing in again and an expired or suspended session ends cleanly.
 * Network and server errors are ignored: they say nothing about the session.
 */
export const useSessionRefresh = () => {
  const { token, updateUser, logoutSession } = useAuth();
  const toast = useToast();

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();

    apiGet('/api/auth/me', { token, signal: controller.signal })
      .then((result) => {
        if (result.ok && result.data?.user) {
          updateUser(result.data.user);
        } else if (result.status === 401 || result.status === 403) {
          logoutSession();
          toast.info(result.status === 403 ? result.message : 'Your session expired. Sign in again to continue.', {
            title: 'Signed out',
          });
        }
      })
      .catch(() => {}); // Aborted

    return () => controller.abort();
  }, [token, updateUser, logoutSession, toast]);
};
