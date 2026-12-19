import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import { Icon, type IconName } from '../components/Icon';
import Screen from '../components/Screen';
import ScreenHeader from '../components/ScreenHeader';
import { Card, Spinner } from '../components/ui';
import type { FeedbackKind } from '../lib/admin';
import { ApiError } from '../lib/api';
import { sendFeedback } from '../lib/feedback';
import { makeStyles, useColors } from '../theme';

const KINDS: { kind: FeedbackKind; icon: IconName }[] = [
  { kind: 'BUG', icon: 'bug-outline' },
  { kind: 'IDEA', icon: 'bulb-outline' },
  { kind: 'OTHER', icon: 'chatbubble-outline' },
];

/** "Report a problem with the app": something broke, or an idea. Goes straight to the admins. */
export default function FeedbackPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const { token } = useAuth();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [kind, setKind] = useState<FeedbackKind>('BUG');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    if (message.trim().length < 5) {
      setError(t('feedback.tooShort'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      await sendFeedback(token!, kind, message.trim(), from);
      setSent(true);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
      setError(t(`feedback.errors.${code}`, { defaultValue: t('auth.errors.SERVER_ERROR') }));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <Screen>
        <ScreenHeader title={t('feedback.title')} />
        <Card style={styles.done}>
          <View style={styles.doneCircle}>
            <Icon name="checkmark" size={36} color={colors.ok} />
          </View>
          <Text style={styles.doneTitle}>{t('feedback.thanksTitle')}</Text>
          <Text style={styles.doneText}>{t('feedback.thanksText')}</Text>
          <Pressable style={styles.button} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button">
            <Text style={styles.buttonText}>{t('feedback.back')}</Text>
          </Pressable>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={t('feedback.title')} />
      <Card>
        <Text style={styles.intro}>{t('feedback.intro')}</Text>

        <Text style={styles.label}>{t('feedback.kindLabel')}</Text>
        <View style={styles.kinds} accessibilityRole="radiogroup">
          {KINDS.map(({ kind: k, icon }) => {
            const active = kind === k;
            return (
              <Pressable
                key={k}
                style={[styles.kind, active && styles.kindActive]}
                onPress={() => setKind(k)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                aria-checked={active}
              >
                <Icon name={icon} size={24} color={active ? colors.onPrimary : colors.accent} />
                <Text style={[styles.kindText, active && styles.kindTextActive]}>{t(`admin.kinds.${k}`)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>{t('feedback.messageLabel')}</Text>
        <TextInput
          style={styles.input}
          value={message}
          onChangeText={setMessage}
          placeholder={t(`feedback.placeholders.${kind}`)}
          placeholderTextColor={colors.text3}
          multiline
          maxLength={2000}
          accessibilityLabel={t('feedback.messageLabel')}
        />
        <Text style={styles.counter}>{message.length}/2000</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable style={[styles.button, busy && styles.busy]} onPress={send} disabled={busy} accessibilityRole="button">
          {busy ? <Spinner color={colors.onPrimary} /> : (
            <>
              <Icon name="send" size={18} color={colors.onPrimary} />
              <Text style={styles.buttonText}>{t('feedback.send')}</Text>
            </>
          )}
        </Pressable>
        <View style={styles.privacy}>
          <Icon name="information-circle-outline" size={15} color={colors.text2} />
          <Text style={styles.privacyText}>{t('feedback.privacy')}</Text>
        </View>
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  intro: { fontSize: 15, color: c.textMid, textAlign: 'auto', lineHeight: 22 },
  label: { fontSize: 13, fontWeight: '700', color: c.textMid, textAlign: 'auto', marginTop: 4 },
  kinds: { flexDirection: 'row', gap: 8 },
  kind: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.card2,
  },
  kindActive: { backgroundColor: c.primary, borderColor: c.primary },
  kindText: { fontSize: 13, fontWeight: '700', color: c.textMid },
  kindTextActive: { color: c.onPrimary },
  input: {
    minHeight: 140,
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    color: c.text,
    backgroundColor: c.card2,
    textAlign: 'auto',
    textAlignVertical: 'top',
  },
  counter: { fontSize: 11, color: c.text3, textAlign: 'right' },
  error: { fontSize: 14, color: c.danger, textAlign: 'auto' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: c.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
  },
  busy: { opacity: 0.7 },
  buttonText: { color: c.onPrimary, fontWeight: '700', fontSize: 16 },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  privacyText: { flex: 1, fontSize: 12, color: c.text2, textAlign: 'auto' },
  done: { alignItems: 'center', paddingVertical: 32 },
  doneCircle: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.okSoft, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 20, fontWeight: '800', color: c.text, textAlign: 'center' },
  doneText: { fontSize: 15, color: c.text2, textAlign: 'center', maxWidth: 360 },
}));
