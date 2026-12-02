import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import RepairForm from '../../../components/RepairForm';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { getRepair, updateRepair, type Repair } from '../../../lib/repairs';

/** Edit a repair (status, cost, technician...). */
export default function EditRepairPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();
  const [repair, setRepair] = useState<Repair | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getRepair(token!, id)
      .then(setRepair)
      .catch(() => setError(true));
  }, [token, id]);

  return (
    <Screen>
      <ScreenHeader title={t('repairs.editTitle')} parent={{ pathname: '/repairs/[id]', params: { id } }} />
      {error ? (
        <Text style={styles.error}>{t('repairs.notFound')}</Text>
      ) : !repair ? (
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      ) : (
        <RepairForm
          initial={repair}
          onSubmit={async (data) => {
            await updateRepair(token!, id, data);
            if (router.canGoBack()) router.back();
            else router.replace({ pathname: '/repairs/[id]', params: { id } });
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
