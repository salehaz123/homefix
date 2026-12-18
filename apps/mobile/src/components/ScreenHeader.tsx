import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { isRTL } from '../i18n';
import { makeStyles, useColors } from '../theme';
import { Icon } from './Icon';

type Props = {
  title: string;
  right?: ReactNode;
  /** Where "back" goes when there is no history (page opened from a link or QR code). */
  parent?: Href;
  /** A main section (reached from the bottom bar or side menu): no back button. */
  root?: boolean;
};

/** Title row: a back button (except on main sections), the title, and an optional button at the end. */
export default function ScreenHeader({ title, right, parent = '/', root = false }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(parent));

  return (
    <View style={styles.row}>
      {!root && (
        <Pressable onPress={goBack} style={styles.back} accessibilityRole="button" accessibilityLabel={t('common.back')}>
          <Icon name={isRTL(i18n.language) ? 'arrow-forward' : 'arrow-back'} size={20} color={colors.text} />
        </Pressable>
      )}
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {right ? <View style={styles.end}>{right}</View> : null}
    </View>
  );
}

/** ">" that points the reading direction (left in Arabic and Hebrew). */
export function Chevron({ color }: { color?: string }) {
  const { i18n } = useTranslation();
  const colors = useColors();
  return <Icon name={isRTL(i18n.language) ? 'chevron-back' : 'chevron-forward'} size={18} color={color ?? colors.text2} />;
}

const useStyles = makeStyles((c) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16, minHeight: 42 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: c.text, textAlign: 'auto' },
  end: { alignItems: 'flex-end' },
}));
