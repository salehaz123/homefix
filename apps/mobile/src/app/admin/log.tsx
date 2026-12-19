import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import { LogRow } from '../../components/AdminUI';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { Card, EmptyState, LoadError, SkeletonList } from '../../components/ui';
import { getLog, type LogEntry } from '../../lib/admin';

/** What admins did, newest first: who was made admin, disabled, deleted, which reports were handled. */
export default function AdminLog() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [log, setLog] = useState<LogEntry[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    getLog(token!)
      .then(setLog)
      .catch(() => setError(true));
  }, [token]);

  useFocusEffect(load);

  return (
    <Screen>
      <ScreenHeader title={t('admin.tabs.log')} root />
      {error ? (
        <LoadError onRetry={load} />
      ) : !log ? (
        <SkeletonList count={4} />
      ) : log.length === 0 ? (
        <EmptyState icon="list-outline" title={t('admin.noLogTitle')} text={t('admin.noLog')} />
      ) : (
        <Card>
          {log.map((entry) => (
            <LogRow
              key={entry.id}
              entry={entry}
              onOpenUser={(id) => router.push({ pathname: '/admin/users/[id]', params: { id } })}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}
