import './src/i18n';

import { useEffect } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import { AuthProvider, useAuth } from './src/auth/AuthContext';
import LanguageSwitcher from './src/components/LanguageSwitcher';
import { isRTL } from './src/i18n';
import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';

export default function App() {
  return (
    <AuthProvider>
      <Main />
    </AuthProvider>
  );
}

function Main() {
  const { t, i18n } = useTranslation();
  const { user, loading } = useAuth();
  const rtl = isRTL(i18n.language);

  // On the web, also set the page direction and language for the browser.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = i18n.language;
    }
  }, [rtl, i18n.language]);

  return (
    <View style={[styles.root, { direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={styles.header}>
        <Text style={styles.logo}>{t('app.name')}</Text>
        <LanguageSwitcher />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
        ) : user ? (
          <HomeScreen />
        ) : (
          <AuthScreen />
        )}
      </ScrollView>

      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 48,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  logo: { fontSize: 20, fontWeight: '700', color: '#1E40AF' },
  content: { padding: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  loader: { marginTop: 48 },
});