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
import { Icon, type IconName } from '../components/Icon';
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
import { makeStyles, useColors } from '../theme';
import { IconLabel } from '../components/ui';

/**
 * The AI home assistant: describe a problem (or send a photo) and it says whether
 * you can fix it yourself or need a technician, using what HomeFix knows about your home.
 * /assistant?about=Living%20room%20AC starts the question with an appliance name;
 * /assistant?q=... sends a ready question right away (from the home page).
 */
export default function AssistantPage() {
  const styles = useStyles();
  const colors = useColors();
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
            <ActivityIndicator size="large" color={colors.accent} style={styles.loader} />
          ))}

        {enabled === false && (
          <View style={styles.off}>
            <View style={styles.botCircle}>
              <Icon name="sparkles" size={34} color={colors.accent} />
            </View>
            <Text style={styles.offTitle}>{t('assistant.off.title')}</Text>
            <Text style={styles.offText}>{t('assistant.off.text')}</Text>
          </View>
        )}

        {enabled && (
          <>
            <ScrollView ref={scroll} style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
              {messages.length === 0 && (
                <View style={styles.welcome}>
                  <View style={styles.botCircle}>
                    <Icon name="sparkles" size={34} color={colors.accent} />
                  </View>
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
                  <IconLabel icon="lock-closed-outline" style={styles.privacy} text={t('assistant.welcome.privacy')} />
                </View>
              )}

              {messages.map((m) => (
                <Bubble key={m.id} message={m} done={done} onAction={runAction} />
              ))}

              {sending && (
                <View style={[styles.bubble, styles.bubbleBot, styles.typing]}>
                  <ActivityIndicator size="small" color={colors.accent} />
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
                  <Icon name="close-circle" size={22} color={colors.text3} />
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
                  <Icon name="camera-outline" size={22} color={colors.text} />
                </Pressable>
              )}
              <Pressable
                onPress={() => pickPhoto(false)}
                style={styles.iconButton}
                accessibilityRole="button"
                accessibilityLabel={t('assistant.choosePhoto')}
              >
                <Icon name="image-outline" size={22} color={colors.text} />
              </Pressable>
              {canSpeak && (
                <Pressable
                  onPress={toggleMic}
                  style={[styles.iconButton, listening && styles.micOn]}
                  accessibilityRole="button"
                  accessibilityLabel={listening ? t('assistant.stopListening') : t('assistant.speak')}
                  accessibilityState={{ selected: listening }}
                >
                  <Icon name={listening ? 'stop' : 'mic-outline'} size={22} color={listening ? colors.danger : colors.text} />
                </Pressable>
              )}
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={listening ? t('assistant.listening') : t('assistant.placeholder')}
                placeholderTextColor={colors.text3}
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
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation();
  const mine = m.role === 'USER';
  const image = fullImageUrl(m);
  const level = m.level ? LEVEL_STYLE[m.level] : null;

  return (
    <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleBot]}>
      {image && <Image source={{ uri: image }} style={styles.photo} resizeMode="cover" accessibilityLabel={t('assistant.photo')} />}

      {level && m.level && (
        <View style={[styles.level, { backgroundColor: colors[level.background] }]}>
          <Icon name={level.icon as IconName} size={15} color={colors[level.color]} />
          <Text style={[styles.levelText, { color: colors[level.color] }]}>
            {t(`assistant.levels.${m.level}`)}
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
              <IconLabel icon="call" style={styles.callText} text={`${t(`assistant.emergency.${e.key}`)} ${e.number}`} />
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
                <IconLabel
                  icon={actionIcon(a, Boolean(added))}
                  style={[styles.actionText, added && styles.actionTextDone]}
                  text={actionLabel(a, Boolean(added), t)}
                />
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
      return t('assistant.actions.report', { title: a.title });
    case 'ADD_REMINDER':
      return added ? t('assistant.actions.reminderAdded') : t('assistant.actions.reminder', { title: a.title, days: a.intervalDays });
    case 'OPEN':
      return t(`assistant.actions.open.${a.page}`);
  }
}

function actionIcon(a: AssistantAction, added: boolean): IconName {
  if (a.type === 'REPORT_FAULT') return 'construct-outline';
  if (a.type === 'ADD_REMINDER') return added ? 'checkmark-circle' : 'alarm-outline';
  return 'open-outline';
}

const useStyles = makeStyles((c) => ({
  page: { flex: 1 },
  column: { flex: 1, padding: 16, paddingBottom: 12, maxWidth: 680, width: '100%', alignSelf: 'center' },
  loader: { marginTop: 40 },
  newChat: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: c.primary },
  newChatText: { color: c.accent, fontWeight: '600', fontSize: 13 },
  off: { alignItems: 'center', gap: 10, padding: 24, backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.line },
  offTitle: { fontSize: 18, fontWeight: '700', color: c.text, textAlign: 'center' },
  offText: { fontSize: 14, color: c.text2, textAlign: 'center' },
  list: { flex: 1 },
  listContent: { gap: 10, paddingBottom: 8 },
  welcome: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  botCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  welcomeTitle: { fontSize: 20, fontWeight: '700', color: c.text, textAlign: 'center' },
  welcomeText: { fontSize: 14, color: c.text2, textAlign: 'center', maxWidth: 420 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 },
  starter: { backgroundColor: c.card, borderWidth: 1, borderColor: c.accentLine, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  starterText: { color: c.accent, fontSize: 14 },
  privacy: { fontSize: 12, color: c.text3, textAlign: 'center', marginTop: 12, maxWidth: 420 },
  bubble: { maxWidth: '88%', borderRadius: 16, padding: 12, gap: 8 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: c.primary, borderBottomEndRadius: 4 },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, borderBottomStartRadius: 4 },
  text: { fontSize: 15, lineHeight: 22, color: c.text, textAlign: 'auto' },
  textMine: { color: c.onPrimary },
  photo: { width: 220, height: 165, borderRadius: 10, backgroundColor: c.line2 },
  level: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  levelText: { fontSize: 13, fontWeight: '700' },
  actions: { gap: 6 },
  action: { borderWidth: 1, borderColor: c.primary, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12 },
  actionDone: { borderColor: c.ok, backgroundColor: c.okSoft },
  actionText: { color: c.accent, fontWeight: '600', fontSize: 14, textAlign: 'auto' },
  actionTextDone: { color: c.okText },
  callButton: { backgroundColor: c.dangerSolid, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
  callText: { color: c.onPrimary, fontWeight: '700', fontSize: 15, textAlign: 'center' },
  typing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typingText: { color: c.text2, fontSize: 14 },
  error: { color: c.danger, fontSize: 13, textAlign: 'center', marginVertical: 6 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.accentSoft, borderRadius: 10, padding: 8, marginBottom: 6 },
  previewImage: { width: 44, height: 44, borderRadius: 6 },
  previewText: { flex: 1, color: c.accent, fontSize: 13, textAlign: 'auto' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 6 },
  iconButton: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  micOn: { backgroundColor: c.dangerSoft },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line2,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 11,
    fontSize: 15,
    color: c.text,
    textAlign: 'auto',
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { backgroundColor: c.text3 },
  sendText: { color: c.onPrimary, fontSize: 16 },
}));
