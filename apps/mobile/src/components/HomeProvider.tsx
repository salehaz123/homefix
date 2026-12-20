import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../auth/AuthContext';
import { onDataChanged } from '../lib/dataChanged';
import { getHome, type HomeInfo } from '../lib/home';

type HomeValue = {
  info: HomeInfo | null;
  /** Owners and members can add and change things; viewers only look. */
  canEdit: boolean;
  isOwner: boolean;
  refresh: () => Promise<void>;
};

const HomeContext = createContext<HomeValue | null>(null);

/** The home the user is looking at, their role in it and who else lives there — shared with every screen. */
export function HomeProvider({ children }: { children: ReactNode }) {
  const { token, user, isAdmin } = useAuth();
  const [info, setInfo] = useState<HomeInfo | null>(null);

  const refresh = useCallback(async () => {
    if (!token || !user || isAdmin) {
      setInfo(null);
      return;
    }
    try {
      setInfo(await getHome(token));
    } catch {
      // Keep what we had; screens still work, and the server checks every change anyway.
    }
  }, [token, user, isAdmin]);

  useEffect(() => {
    refresh();
    return onDataChanged(refresh); // e.g. after joining or switching homes
  }, [refresh]);

  const role = info?.myRole;
  return (
    <HomeContext.Provider value={{ info, canEdit: role !== 'VIEWER', isOwner: role === 'OWNER', refresh }}>{children}</HomeContext.Provider>
  );
}

export function useHome(): HomeValue {
  const value = useContext(HomeContext);
  if (!value) throw new Error('useHome must be used inside <HomeProvider>');
  return value;
}
