import './src/i18n';

import { useEffect } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';

import LanguageSwitcher from './src/components/LanguageSwitcher';
import { isRTL } from './src/i18n';

const SECTIONS = ['appliances', 'maintenance', 'reminders', 'repairs', 'knowledge'] as const;

export default function App() {
  const { t, i18n } = useTranslation();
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
        <Text style={styles.title}>{t('home.welcome')}</Text>
        <Text style={styles.subtitle}>{t('home.subtitle')}</Text>

        {SECTIONS.map((key) => (
          <View key={key} style={styles.card}>
            <Text style={styles.cardText}>{t(`nav.${key}`)}</Text>
          </View>
        ))}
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
  content: { padding: 16, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  subtitle: { fontSize: 15, color: '#475569', marginBottom: 8, textAlign: 'auto' },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardText: { fontSize: 16, color: '#0F172A' },
});
