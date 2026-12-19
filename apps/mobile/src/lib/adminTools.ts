import { useEffect, useState } from 'react';
import { Platform, Share } from 'react-native';

import { listFeedback } from './admin';
import { API_URL, ApiError } from './api';

// Admin helpers that need the phone or the browser (kept apart so lib/admin.ts stays testable).

/**
 * Downloads every user as a CSV file (opens in Excel or Google Sheets).
 * On the website it saves the file; on a phone it opens the share sheet.
 */
export async function exportUsers(token: string) {
  const response = await fetch(`${API_URL}/api/admin/users/export`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new ApiError('SERVER_ERROR', response.status);
  const csv = await response.text();
  const name = `homefix-users-${new Date().toISOString().slice(0, 10)}.csv`;
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    await Share.share({ title: name, message: csv });
  }
}

/** How many new reports wait in the inbox (for the badge in the admin menu); refreshes when `key` changes. */
export function useNewReports(token: string | null, enabled: boolean, key: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!token || !enabled) return;
    let alive = true;
    listFeedback(token, 'NEW')
      .then((r) => alive && setCount(r.counts.NEW))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token, enabled, key]);
  return count;
}
