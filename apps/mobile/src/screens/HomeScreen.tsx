import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';

const SECTIONS = ['appliances', 'maintenance', 'reminders', 'repairs', 'knowledge'] as const;

/** The main screen after login. */
export default function HomeScreen() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('home.hello', { name: user?.name ?? '' })}</Text>
      <Text style={styles.subtitle}>{t('home.subtitle')}</Text>

      {SECTIONS.map((key) => (
        <View key={key} style={styles.card}>
          <Text style={styles.cardText}>{t(`nav.${key}`)}</Text>
        </View>
      ))}

      <Pressable style={styles.logout} onPress={logout} accessibilityRole="button">
        <Text style={styles.logoutText}>{t('auth.logout')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  title: { fontSize: 24, fontWeight: '700', color: '#0F172A', textAlign: 'auto' },
  subtitle: { fontSize: 15, color: '#475569', marginBottom: 8, textAlign: 'auto' },
  card: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardText: { fontSize: 16, color: '#0F172A', textAlign: 'auto' },
  logout: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
  },
  logoutText: { color: '#B91C1C', fontSize: 15, fontWeight: '600' },
});