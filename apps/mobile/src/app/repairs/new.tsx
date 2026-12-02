import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import RepairForm from '../../components/RepairForm';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { createRepair } from '../../lib/repairs';

/** Report a fault (optionally for a specific appliance: /repairs/new?applianceId=...). */
export default function NewRepairPage() {
  const { applianceId } = useLocalSearchParams<{ applianceId?: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();

  return (
    <Screen>
      <ScreenHeader title={t('repairs.reportTitle')} parent="/repairs" />
      <RepairForm
        applianceId={applianceId}
        onSubmit={async (data) => {
          const created = await createRepair(token!, data);
          // Open the new repair, so invoices and photos can be added right away.
          router.replace({ pathname: '/repairs/[id]', params: { id: created.id } });
        }}
      />
    </Screen>
  );
}
