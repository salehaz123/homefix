import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../auth/AuthContext';
import ScreenHeader from '../components/ScreenHeader';
import { isRTL } from '../i18n';
import { ApiError } from '../lib/api';
import {
  actionHref,
  clearChat,
  EMERGENCY_NUMBERS,
  fullImageUrl,
  getChat,
  LEVEL_STYLE,
  sendMessage,
  STARTERS,
  type AssistantAction,
  type ChatMessage,
} from '../lib/assistant';
import { speechSupported, startSpeech, type SpeechSession } from '../lib/speech';
import { createTask } from '../lib/tasks';

/**
 * The AI home assistant: describe a problem (or send a photo) and it says whether
 * you can fix it yourself or need a technician, using what HomeFix knows about your home.
 * /assistant?about=Living%20room%20AC starts the question with an appliance name;
 * /assistant?q=... sends a ready question right away (from the home page).
 */
export default function AssistantPage() {
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const { about, q } = useLocalSearchParams<{ about?: string; q?: string }>();

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState(about ? `${about}: ` : '');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({}); // reminders already added
  const scroll = useRef<ScrollViewInstance>(null);
  const [listening, setListening] = useState(false);
  const speech = useRef<SpeechSession | null>(null);
  const canSpeak = speechSupported();

  // Stop listening when leaving the page.
  useEffect(() => () => speech.current?.stop(), []);

  /** 🎤 Speak instead of typing: what you say is added to the text box, then you can fix it and send. */
  function toggleMic() {
    if (listening) {
      speech.current?.stop();
      return;
    }
    setError(null);
    const before = text.trim();
    const join = (said: string) => (before ? `${before} ${said}` : said);
    speech.current = startSpeech(i18n.language, {
      onText: (said) => setText(join(said)),
      onEnd: () => {
        setListening(false);
        speech.current = null;
      },
      onError: (code) =>
        setError(code === 'not-allowed' ? t('assistant.errors.mic') : code === 'no-speech' ? t('assistant.errors.noSpeech') : t('assistant.errors.speech')),
    });
    setListening(Boolean(speech.current));
    if (!speech.current) setError(t('assistant.errors.speech'));
  }

  useFocusEffect(
    useCallback(() => {
      getChat(token!)
        .then((r) => {
          setEnabled(r.enabled);
          setMessages(r.messages);
        })
        .catch(() => setError(t('assistant.errors.load')));
    }, [token, t]),
  );

  // A ready question from the home page is sent once, as soon as the chat is ready.
  const askedReady = useRef(false);
  useEffect(() => {
    if (enabled && q && !askedReady.current) {
      askedReady.current = true;
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, q]);

  // Keep the newest message in view.
  useEffect(() => {
    const timer = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(timer);
  }, [messages.length, sending]);

  async function pickPhoto(fromCamera: boolean) {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    if (fromCamera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError(t('assistant.errors.camera'));
        return;
      }
    }
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets[0]) setPhoto(result.assets[0]);
  }

  async function send(question = text) {
    const q = question.trim();
    if ((!q && !photo) || sending) return;
    speech.current?.stop();
    setSending(true);
    setError(null);
    try {
      const saved = await sendMessage(token!, { text: q, language: i18n.language, photo });
      setMessages((list) => [...list, ...saved]);
      setText('');
      setPhoto(null);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'NETWORK_ERROR';
      setError(
        code === 'TOO_MANY_MESSAGES'
          ? t('assistant.errors.limit')
          : code === 'AI_NOT_CONFIGURED'
            ? t('assistant.off.title')
            : code === 'UNSUPPORTED_FILE_TYPE' || code === 'FILE_TOO_LARGE'
              ? t('assistant.errors.photo')
              : t('assistant.errors.send'),
      );
    } finally {
      setSending(false);
    }
  }

  async function newChat() {
    await clearChat(token!).catch(() => {});
    setMessages([]);
    setDone({});
  }

  async function runAction(messageId: string, index: number, action: AssistantAction) {
    if (action.type === 'ADD_REMINDER') {
      const key = `${messageId}-${index}`;
      if (done[key]) return;
      try {
        await createTask(token!, {
          title: action.title,
          description: null,
          templateKey: null,
          applianceId: action.applianceId,
          intervalDays: action.intervalDays,
          nextDueAt: action.firstDate,
        });
        setDone((d) => ({ ...d, [key]: true }));
      } catch {
        setError(t('assistant.errors.action'));
      }
      return;
    }
    const href = actionHref(action);
    if (href) router.push(href);
  }

  const newChatButton =
    messages.length > 0 ? (
      <Pressable onPress={newChat} style={styles.newChat} accessibilityRole="button" accessibilityLabel={t('assistant.newChat')}>
        <Text style={styles.newChatText} numberOfLines={1}>
          ＋ {t('assistant.newChatShort')}
        </Text>
      </Pressable>
    ) : null;

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.column}>
        <ScreenHeader title={t('assistant.title')} right={newChatButton} />

        {enabled === null &&
          (error ? (
            <Text style={styles.error}>{error}</Text>
          ) : (
            <ActivityIndicator size="large" color="#1E40AF" style={styles.loader} />
          ))}

        {enabled === false && (
          <View style={styles.off}>
            <Text style={styles.offIcon}>🤖</Text>
            <Text style={styles.offTitle}>{t('assistant.off.title')}</Text>
            <Text style={styles.offText}>{t('assistant.off.text')}</Text>
          </View>
        )}

        {enabled && (
          <>
            <ScrollView ref={scroll} style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
              {messages.length === 0 && (
                <View style={styles.welcome}>
                  <Text style={styles.welcomeIcon}>🤖</Text>
                  <Text style={styles.welcomeTitle}>{t('assistant.welcome.title')}</Text>
                  <Text style={styles.welcomeText}>{t('assistant.welcome.text')}</Text>
                  <View style={styles.starters}>
                    {STARTERS.map((key) => (
                      <Pressable
                        key={key}
                        style={styles.starter}
                        onPress={() => send(t(`assistant.starters.${key}`))}
                        accessibilityRole="button"
                      >
                        <Text style={styles.starterText}>{t(`assistant.starters.${key}`)}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.privacy}>🔒 {t('assistant.welcome.privacy')}</Text>
                </View>
              )}

              {messages.map((m) => (
                <Bubble key={m.id} message={m} done={done} onAction={runAction} />
              ))}

              {sending && (
                <View style={[styles.bubble, styles.bubbleBot, styles.typing]}>
                  <ActivityIndicator size="small" color="#1E40AF" />
                  <Text style={styles.typingText}>{t('assistant.thinking')}</Text>
                </View>
              )}
            </ScrollView>

            {error && <Text style={styles.error}>{error}</Text>}

            {photo && (
              <View style={styles.preview}>
                <Image source={{ uri: photo.uri }} style={styles.previewImage} />
                <Text style={styles.previewText}>{t('assistant.photoReady')}</Text>
                <Pressable onPress={() => setPhoto(null)} accessibilityRole="button" accessibilityLabel={t('assistant.removePhoto')}>
                  <Text style={styles.previewRemove}>✕</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.inputRow}>
              {Platform.OS !== 'web' && (
                <Pressable
                  onPress={() => pickPhoto(true)}
                  style={styles.iconButton}
                  accessibilityRole="button"
                  accessibilityLabel={t('assistant.takePhoto')}
                >
                  <Text style={styles.iconText}>📷</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => pickPhoto(false)}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel={t('assistant.choosePhoto')}
              >
                <Text style={styles.iconText}>🖼️</Text>
              </Pressable>
              {canSpeak && (
                <Pressable
                  onPress={toggleMic}
                  style={[styles.iconButton, listening && styles.micOn]}
                  accessibilityRole="button"
                  accessibilityLabel={listening ? t('assistant.stopListening') : t('assistant.speak')}
                  accessibilityState={{ selected: listening }}
                >
                  <Text style={styles.iconText}>{listening ? '⏹️' : '🎤'}</Text>
                </Pressable>
              )}
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={listening ? t('assistant.listening') : t('assistant.placeholder')}
                placeholderTextColor="#94A3B8"
                style={styles.input}
                multiline
                maxLength={2000}
                accessibilityLabel={t('assistant.placeholder')}
                onKeyPress={(e) => {
                  // On the website, Enter sends and Shift+Enter makes a new line.
                  const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean };
                  if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) {
                    (e as unknown as { preventDefault: () => void }).preventDefault();
                    send();
                  }
                }}
              />
              <Pressable
                onPress={() => send()}
                disabled={sending || (!text.trim() && !photo)}
                style={[styles.send, (sending || (!text.trim() && !photo)) && styles.sendDisabled]}
                accessibilityRole="button"
                accessibilityLabel={t('assistant.send')}
              >
                <Text style={styles.sendText}>{isRTL(i18n.language) ? '◀' : '▶'}</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** One message: the user's on one side, the assistant's on the other with its verdict and buttons. */
function Bubble({
  message: m,
  done,
  onAction,
}: {
  message: ChatMessage;
  done: Record<string, boolean>;
  onAction: (messageId: string, index: number, action: AssistantAction) => void;
}) {
  const { t } = useTranslation();
  const mine = m.role === 'USER';
  const image = fullImageUrl(m);
  const level = m.level ? LEVEL_STYLE[m.level] : null;

  return (
    <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleBot]}>
      {image && <Image source={{ uri: image }} style={styles.photo} resizeMode="cover" accessibilityLabel={t('assistant.photo')} />}

      {level && m.level && (
        <View style={[styles.level, { backgroundColor: level.background }]}>
          <Text style={[styles.levelText, { color: level.color }]}>
            {level.icon} {t(`assistant.levels.${m.level}`)}
          </Text>
        </View>
      )}

      {m.text ? <Text style={[styles.text, mine && styles.textMine]}>{m.text}</Text> : null}

      {m.level === 'EMERGENCY' && (
        <View style={styles.actions}>
          {EMERGENCY_NUMBERS.map((e) => (
            <Pressable
              key={e.key}
              style={styles.callButton}
              onPress={() => Linking.openURL(`tel:${e.number}`)}
              accessibilityRole="button"
            >
              <Text style={styles.callText}>
                📞 {t(`assistant.emergency.${e.key}`)} {e.number}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {m.actions.length > 0 && (
        <View style={styles.actions}>
          {m.actions.map((a, i) => {
            const added = a.type === 'ADD_REMINDER' && done[`${m.id}-${i}`];
            return (
              <Pressable
                key={i}
                style={[styles.action, added && styles.actionDone]}
                onPress={() => onAction(m.id, i, a)}
                accessibilityRole="button"
              >
                <Text style={[styles.actionText, added && styles.actionTextDone]}>{actionLabel(a, Boolean(added), t)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function actionLabel(a: AssistantAction, added: boolean, t: TFunction): string {
  switch (a.type) {
    case 'REPORT_FAULT':
      return `🛠️ ${t('assistant.actions.report', { title: a.title })}`;
    case 'ADD_REMINDER':
      return added
        ? `✓ ${t('assistant.actions.reminderAdded')}`
        : `🔔 ${t('assistant.actions.reminder', { title: a.title, days: a.intervalDays })}`;
    case 'OPEN':
      return `↗ ${t(`assistant.actions.open.${a.page}`)}`;
  }
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  column: { flex: 1, padding: 16, paddingBottom: 12, maxWidth: 680, width: '100%', alignSelf: 'center' },
  loader: { marginTop: 40 },
  newChat: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: '#1E40AF' },
  newChatText: { color: '#1E40AF', fontWeight: '600', fontSize: 13 },
  off: { alignItems: 'center', gap: 10, padding: 24, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  offIcon: { fontSize: 44 },
  offTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  offText: { fontSize: 14, color: '#64748B', textAlign: 'center' },
  list: { flex: 1 },
  listContent: { gap: 10, paddingBottom: 8 },
  welcome: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  welcomeIcon: { fontSize: 48 },
  welcomeTitle: { fontSize: 20, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  welcomeText: { fontSize: 14, color: '#475569', textAlign: 'center', maxWidth: 420 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 },
  starter: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  starterText: { color: '#1E40AF', fontSize: 14 },
  privacy: { fontSize: 12, color: '#94A3B8', textAlign: 'center', marginTop: 12, maxWidth: 420 },
  bubble: { maxWidth: '88%', borderRadius: 16, padding: 12, gap: 8 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: '#1E40AF', borderBottomEndRadius: 4 },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderBottomStartRadius: 4 },
  text: { fontSize: 15, lineHeight: 22, color: '#0F172A', textAlign: 'auto' },
  textMine: { color: '#FFFFFF' },
  photo: { width: 220, height: 165, borderRadius: 10, backgroundColor: '#CBD5E1' },
  level: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  levelText: { fontSize: 13, fontWeight: '700' },
  actions: { gap: 6 },
  action: { borderWidth: 1, borderColor: '#1E40AF', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 },
  actionDone: { borderColor: '#16A34A', backgroundColor: '#F0FDF4' },
  actionText: { color: '#1E40AF', fontWeight: '600', fontSize: 14, textAlign: 'auto' },
  actionTextDone: { color: '#166534' },
  callButton: { backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
  callText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15, textAlign: 'center' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typingText: { color: '#64748B', fontSize: 14 },
  error: { color: '#B91C1C', fontSize: 13, textAlign: 'center', marginVertical: 6 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EFF6FF', borderRadius: 10, padding: 8, marginBottom: 6 },
  previewImage: { width: 44, height: 44, borderRadius: 6 },
  previewText: { flex: 1, color: '#1E3A8A', fontSize: 13, textAlign: 'auto' },
  previewRemove: { fontSize: 16, color: '#64748B', paddingHorizontal: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 6 },
  iconButton: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  micOn: { backgroundColor: '#FEE2E2' },
  iconText: { fontSize: 22 },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 11,
    fontSize: 15,
    color: '#0F172A',
    textAlign: 'auto',
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1E40AF', alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { backgroundColor: '#94A3B8' },
  sendText: { color: '#FFFFFF', fontSize: 16 },
});
