import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { makeStyles } from '../theme';
import { FadeIn } from './ui';

/**
 * Scrollable page with a comfortable max width (looks good on phones and on the website).
 * `wide` lets list pages use more of a computer screen (cards side by side).
 */
export default function Screen({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const styles = useStyles();
  return (
    <ScrollView contentContainerStyle={[styles.content, wide && styles.wide]} keyboardShouldPersistTaps="handled">
      <FadeIn>{children}</FadeIn>
    </ScrollView>
  );
}

const useStyles = makeStyles(() => ({
  content: { padding: 16, paddingBottom: 48, maxWidth: 560, width: '100%', alignSelf: 'center' },
  wide: { maxWidth: 1080, paddingHorizontal: 20 },
}));
