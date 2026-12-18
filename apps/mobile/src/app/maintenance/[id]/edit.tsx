import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import TaskForm from '../../../components/TaskForm';
import { getTask, updateTask, type Task } from '../../../lib/tasks';
import { makeStyles, useColors } from '../../../theme';

/** Change a maintenance task (how often, next date, appliance...). */
export default function EditTaskPage() {
  const styles = useStyles();
  const colors = useColors();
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
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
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

const useStyles = makeStyles((c) => ({
  loader: { marginTop: 32 },
  error: { color: c.danger, textAlign: 'center', marginTop: 24 },
}));
