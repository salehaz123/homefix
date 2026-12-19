import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../auth/AuthContext';
import ApplianceForm from '../../components/ApplianceForm';
import Screen from '../../components/Screen';
import ScreenHeader from '../../components/ScreenHeader';
import { createAppliance } from '../../lib/appliances';

/** Add a new appliance, then open its page (to attach the warranty certificate). */
export default function NewAppliancePage() {
  const { t } = useTranslation();
  const { token } = useAuth();

  return (
    <Screen wide>
      <ScreenHeader title={t('appliances.addTitle')} parent="/appliances" />
      <ApplianceForm
        onSubmit={async (data) => {
          const created = await createAppliance(token!, data);
          router.replace({ pathname: '/appliances/[id]', params: { id: created.id } });
        }}
      />
    </Screen>
  );
}
