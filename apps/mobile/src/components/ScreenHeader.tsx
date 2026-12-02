import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isRTL } from '../i18n';

type Props = {
  title: string;
  right?: ReactNode;
  /** Where "back" goes when there is no history (page opened from a link or QR code). */
  parent?: Href;
};

/** Title row with a back button, and an optional button on the other side. */
export default function ScreenHeader({ title, right, parent = '/' }: Props) {
  const { t, i18n } = useTranslation();
  const arrow = isRTL(i18n.language) ? '→' : '←';

  const goBack = () => (router.canGoBack() ? router.back() : router.replace(parent));

  return (
    <View style={styles.row}>
      <View style={styles.side}>
        <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel={t('common.back')}>
          <Text style={styles.back}>
            {arrow} {t('common.back')}
          </Text>
        </Pressable>
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.side, styles.sideEnd]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, minHeight: 40 },
  side: { flex: 1, alignItems: 'flex-start' },
  sideEnd: { alignItems: 'flex-end' },
  back: { color: '#1E40AF', fontSize: 15, fontWeight: '600' },
  title: { flex: 2, textAlign: 'center', fontSize: 20, fontWeight: '700', color: '#0F172A' },
});
