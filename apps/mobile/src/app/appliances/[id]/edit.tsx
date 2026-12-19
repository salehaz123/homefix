import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../../auth/AuthContext';
import ApplianceForm from '../../../components/ApplianceForm';
import Screen from '../../../components/Screen';
import ScreenHeader from '../../../components/ScreenHeader';
import { getAppliance, updateAppliance, type Appliance } from '../../../lib/appliances';
import { makeStyles, useColors } from '../../../theme';

/** Edit an existing appliance. */
export default function EditAppliancePage() {
  const styles = useStyles();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { token } = useAuth();
  const [appliance, setAppliance] = useState<Appliance | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getAppliance(token!, id)
      .then(setAppliance)
      .catch(() => setError(true));
  }, [token, id]);

  return (
    <Screen wide>
      <ScreenHeader
        title={t('appliances.editTitle')}
        parent={{ pathname: '/appliances/[id]', params: { id } }}
      />
      {error ? (
        <Text style={styles.error}>{t('appliances.notFound')}</Text>
      ) : !appliance ? (
        <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
      ) : (
        <ApplianceForm
          initial={appliance}
          onSubmit={async (data) => {
            await updateAppliance(token!, id, data);
            if (router.canGoBack()) router.back();
            else router.replace({ pathname: '/appliances/[id]', params: { id } });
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
