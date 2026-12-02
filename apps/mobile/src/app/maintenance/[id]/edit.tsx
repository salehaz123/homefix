import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import TaskForm from '../../../components/TaskForm';
import { getTask, updateTask, type Task } from '../../../lib/tasks';

/** Change a maintenance task (how often, next date, appliance...). */
export default function EditTaskPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getTask(token!, id)
      .then(setTask)
      .catch(() => setError(true));
  }, [token, id]);

  return (
    <Screen>
      <ScreenHeader title={t('maintenance.editTitle')} parent={{ pathname: '/maintenance/[id]', params: { id } }} />
      {error ? (
        <Text style={styles.error}>{t('maintenance.notFound')}</Text>
      ) : !task ? (
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      ) : (
        <TaskForm
          initial={task}
          onSubmit={async (data) => {
            await updateTask(token!, id, data);
            if (router.canGoBack()) router.back();
            else router.replace({ pathname: '/maintenance/[id]', params: { id } });
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: 32 },
  error: { color: '#B91C1C', textAlign: 'center', marginTop: 24 },
});
