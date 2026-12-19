import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import Screen from '../components/Screen';
import { ApiError } from '../lib/api';
import { makeStyles, useColors } from '../theme';

/** Login and Sign-up in one page, with a link to switch between them. */
export default function LoginPage() {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { login, register, notice } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(notice ? t(`auth.errors.${notice}`) : '');
  const [busy, setBusy] = useState(false);

  const isRegister = mode === 'register';

  function validate(): string {
    if (isRegister && name.trim().length < 2) return t('auth.errors.NAME_SHORT');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return t('auth.errors.EMAIL_INVALID');
    if (isRegister && password.length < 8) return t('auth.errors.PASSWORD_SHORT');
    if (!password) return t('auth.errors.PASSWORD_REQUIRED');
    return '';
  }

  async function submit() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (isRegister) await register(name.trim(), email.trim(), password, i18n.language);
      else await login(email.trim(), password);
      // After login the layout shows the home page automatically.
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
      setError(t(`auth.errors.${code}`, { defaultValue: t('auth.errors.SERVER_ERROR') }));
      setBusy(false);
    }
  }

  function switchMode() {
    setMode(isRegister ? 'login' : 'register');
    setError('');
  }

  return (
    <Screen>
      <View style={styles.card}>
        <Text style={styles.title}>{isRegister ? t('auth.registerTitle') : t('auth.loginTitle')}</Text>

        {isRegister && (
          <TextInput
            style={styles.input}
            placeholder={t('auth.name')}
            value={name}
            onChangeText={setName}
            autoComplete="name"
          />
        )}
        <TextInput
          style={styles.input}
          placeholder={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
        <TextInput
          style={styles.input}
          placeholder={t('auth.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          onSubmitEditing={submit}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable style={[styles.button, busy && styles.buttonBusy]} onPress={submit} disabled={busy} accessibilityRole="button">
          {busy ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>{isRegister ? t('auth.registerButton') : t('auth.loginButton')}</Text>
          )}
        </Pressable>

        <Pressable onPress={switchMode} accessibilityRole="link">
          <Text style={styles.link}>{isRegister ? t('auth.haveAccount') : t('auth.noAccount')}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  card: { backgroundColor: c.card, borderRadius: 16, padding: 24, gap: 12, borderWidth: 1, borderColor: c.line },
  title: { fontSize: 22, fontWeight: '700', color: c.text, marginBottom: 4, textAlign: 'auto' },
  input: {
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: c.card2,
    textAlign: 'auto',
  },
  error: { color: c.danger, fontSize: 14, textAlign: 'auto' },
  button: { backgroundColor: c.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: c.onPrimary, fontSize: 16, fontWeight: '600' },
  link: { color: c.accent, textAlign: 'center', marginTop: 4, fontSize: 14 },
}));
