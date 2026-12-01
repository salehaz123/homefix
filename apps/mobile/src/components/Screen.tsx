import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

/** Scrollable page with a comfortable max width (looks good on phones and on the website). */
export default function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
