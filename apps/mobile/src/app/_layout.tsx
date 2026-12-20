import '../i18n';

import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, useWindowDimensions, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AuthProvider, useAuth } from '../auth/AuthContext';
import { Icon } from '../components/Icon';
import LanguageMenu from '../components/LanguageMenu';
import LanguageSwitcher from '../components/LanguageSwitcher';
import NotificationBell from '../components/NotificationBell';
import QuickActions from '../components/QuickActions';
import Sidebar from '../components/Sidebar';
import TabBar from '../components/TabBar';
import ThemeProvider from '../components/ThemeProvider';
import ThemeToggle from '../components/ThemeToggle';
import { HomeProvider } from '../components/HomeProvider';
import { ToastProvider } from '../components/Toast';
import { IconButton } from '../components/ui';
import { isRTL } from '../i18n';
import { onDataChanged } from '../lib/dataChanged';
import { cancelDeviceAlerts, useAlertTaps } from '../lib/deviceAlerts';
import { hidesTabBar } from '../lib/navigation';
import { syncDeviceAlerts } from '../lib/syncDeviceAlerts';
import { makeStyles, useColors, WIDE_SCREEN } from '../theme';

/**
 * The frame around every page: login state, language direction, and the way around the app —
 * a bottom bar with a + button on phones, a side menu on wide screens.
 */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <HomeProvider>
            <ToastProvider>
              <Shell />
            </ToastProvider>
          </HomeProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { user, token, loading, isAdmin, logout } = useAuth();
  const rtl = isRTL(i18n.language);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_SCREEN;
  const path = usePathname();
  const [plusOpen, setPlusOpen] = useState(false);
  const signedIn = Boolean(user) && !loading;

  // Phone alerts: tapping one opens its page; the planned alerts follow the data and the language.
  useAlertTaps();
  useEffect(() => {
    if (!token || !user) return;
    if (isAdmin) {
      cancelDeviceAlerts(); // an admin has no home reminders
      return;
    }
    syncDeviceAlerts(token, t);
    // After any change (a task done, an appliance deleted...), plan the alerts again — once, after a short pause.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onDataChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(() => syncDeviceAlerts(token, t), 1200);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [token, user, isAdmin, t]);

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
      {/* Phones: a slim top bar. Wide screens get the side menu instead. */}
      {(!signedIn || !wide) && (
        <View style={styles.header}>
          <View style={styles.headerStart}>
            <Text style={styles.logo}>{t('app.name')}</Text>
            {signedIn && isAdmin && (
              <View style={styles.adminBadge}>
                <Icon name="shield-checkmark" size={12} color={colors.onPrimary} />
                <Text style={styles.adminBadgeText}>{t('admin.admin')}</Text>
              </View>
            )}
          </View>
          <View style={styles.headerEnd}>
            {signedIn && !isAdmin && <NotificationBell />}
            <ThemeToggle />
            {signedIn ? <LanguageMenu /> : <LanguageSwitcher />}
            {signedIn && isAdmin && <IconButton icon="log-out-outline" label={t('auth.logout')} onPress={logout} color={colors.danger} />}
          </View>
        </View>
      )}

      <View style={styles.body}>
        {signedIn && wide && <Sidebar onPlus={() => setPlusOpen(true)} />}
        <View style={styles.content}>
          {loading ? (
            <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
          ) : (
            <Stack screenOptions={{ headerShown: false, contentStyle: styles.page }}>
              {/* The start page: a home owner's home, or (for an admin) a jump to the admin dashboard. */}
              <Stack.Protected guard={Boolean(user)}>
                <Stack.Screen name="index" />
              </Stack.Protected>
              {/* Home pages. Admins manage the app and have no home, so these are closed to them. */}
              <Stack.Protected guard={Boolean(user) && !isAdmin}>
                <Stack.Screen name="rooms/[room]" />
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
                <Stack.Screen name="household" />
                <Stack.Screen name="report" />
                <Stack.Screen name="notifications/index" />
                <Stack.Screen name="notifications/settings" />
                <Stack.Screen name="night-check" />
                <Stack.Screen name="knowledge/index" />
                <Stack.Screen name="assistant" />
                <Stack.Screen name="feedback" />
              </Stack.Protected>
              {/* Admin pages: only for admins (the server checks too). */}
              <Stack.Protected guard={isAdmin}>
                <Stack.Screen name="admin/index" />
                <Stack.Screen name="admin/users/index" />
                <Stack.Screen name="admin/users/[id]" />
                <Stack.Screen name="admin/feedback" />
                <Stack.Screen name="admin/log" />
              </Stack.Protected>
              <Stack.Protected guard={!user}>
                <Stack.Screen name="login" />
              </Stack.Protected>
            </Stack>
          )}
        </View>
      </View>

      {signedIn && !wide && !hidesTabBar(path) && <TabBar onPlus={() => setPlusOpen(true)} />}
      {signedIn && !isAdmin && <QuickActions open={plusOpen} onClose={() => setPlusOpen(false)} />}

      <StatusBar style={colors.scheme === 'dark' ? 'light' : 'dark'} />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((c) => ({
  root: { flex: 1, backgroundColor: c.card },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: c.card,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  logo: { fontSize: 21, fontWeight: '800', color: c.accent },
  headerStart: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: c.primary,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  adminBadgeText: { color: c.onPrimary, fontSize: 12, fontWeight: '700' },
  headerEnd: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { flex: 1, flexDirection: 'row' },
  content: { flex: 1 },
  loader: { marginTop: 48 },
  page: { backgroundColor: c.bg },
}));
