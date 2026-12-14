import '../i18n';

import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AuthProvider, useAuth } from '../auth/AuthContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import NotificationBell from '../components/NotificationBell';
import { isRTL } from '../i18n';
import { useAlertTaps } from '../lib/deviceAlerts';
import { syncDeviceAlerts } from '../lib/syncDeviceAlerts';

/** The frame around every page: login state, top bar, language direction. */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const { t, i18n } = useTranslation();
  const { user, token, loading } = useAuth();
  const rtl = isRTL(i18n.language);

  // Phone alerts: tapping one opens its page; the planned alerts follow the data and the language.
  useAlertTaps();
  useEffect(() => {
    if (token) syncDeviceAlerts(token, t);
  }, [token, t]);

  // On the web, also set the page direction and language for the browser.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = i18n.language;
      document.title = t('app.name');
    }
  }, [rtl, i18n.language, t]);

  return (
    <SafeAreaView style={[styles.root, { direction: rtl ? 'rtl' : 'ltr' }]} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.logo}>{t('app.name')}</Text>
        <View style={styles.headerEnd}>
          {user && <NotificationBell />}
          <LanguageSwitcher />
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: styles.page }}>
          {/* Pages for logged-in users. Anyone else is sent to the login page. */}
          <Stack.Protected guard={Boolean(user)}>
            <Stack.Screen name="index" />
            <Stack.Screen name="appliances/index" />
            <Stack.Screen name="appliances/new" />
            <Stack.Screen name="appliances/[id]/index" />
            <Stack.Screen name="appliances/[id]/edit" />
            <Stack.Screen name="maintenance/index" />
            <Stack.Screen name="maintenance/new" />
            <Stack.Screen name="maintenance/[id]/index" />
            <Stack.Screen name="maintenance/[id]/edit" />
            <Stack.Screen name="repairs/index" />
            <Stack.Screen name="repairs/new" />
            <Stack.Screen name="repairs/[id]/index" />
            <Stack.Screen name="repairs/[id]/edit" />
            <Stack.Screen name="notifications/index" />
            <Stack.Screen name="notifications/settings" />
            <Stack.Screen name="night-check" />
            <Stack.Screen name="knowledge/index" />
            <Stack.Screen name="assistant" />
          </Stack.Protected>
          <Stack.Protected guard={!user}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      )}

      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  logo: { fontSize: 20, fontWeight: '700', color: '#1E40AF' },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loader: { marginTop: 48 },
  page: { backgroundColor: '#F8FAFC' },
});
