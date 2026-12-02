import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import TaskForm from '../../components/TaskForm';
import { createTask } from '../../lib/tasks';

/** Add a maintenance task (optionally for a specific appliance: /maintenance/new?applianceId=...). */
export default function NewTaskPage() {
  const { applianceId } = useLocalSearchParams<{ applianceId?: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();

  return (
    <Screen>
      <ScreenHeader title={t('maintenance.addTitle')} parent="/maintenance" />
      <TaskForm
        applianceId={applianceId}
        onSubmit={async (data) => {
          await createTask(token!, data);
          if (router.canGoBack()) router.back();
          else router.replace('/maintenance');
        }}
      />
    </Screen>
  );
}
