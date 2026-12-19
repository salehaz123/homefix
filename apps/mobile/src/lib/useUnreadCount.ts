import { useEffect, useState } from 'react';
import { usePathname } from 'expo-router';

import { useAuth } from '../auth/AuthContext';
import { unreadCount } from './notifications';

const REFRESH_MS = 60_000;

/** Number of unread notifications, refreshed on every page change and every minute (`enabled: false` skips it). */
export function useUnreadCount(enabled = true): number {
  const { token } = useAuth();
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!token || !enabled) return;
    let alive = true;
    const load = () =>
      unreadCount(token)
        .then((n) => alive && setCount(n))
        .catch(() => {});
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [token, pathname, enabled]);

  return count;
}
