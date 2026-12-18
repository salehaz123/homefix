import type { Href } from 'expo-router';
import type { Palette } from '../theme';
import type { ImagePickerAsset } from 'expo-image-picker';

import { api, API_URL } from './api';
import { todayYmd } from './schedule';

export type Level = 'DIY' | 'CAREFUL' | 'PRO' | 'EMERGENCY';

export type AssistantAction =
  | { type: 'REPORT_FAULT'; applianceId: string | null; title: string; details: string | null }
  | { type: 'ADD_REMINDER'; applianceId: string | null; title: string; intervalDays: number; firstDate: string }
  | {
      type: 'OPEN';
      page: 'APPLIANCE' | 'REPAIR' | 'TASK' | 'NIGHT_CHECK' | 'TROUBLESHOOTING' | 'NOTIFICATIONS';
      id: string | null;
    };

export type ChatMessage = {
  id: string;
  role: 'USER' | 'ASSISTANT';
  text: string;
  imageUrl: string | null;
  level: Level | null;
  actions: AssistantAction[];
  createdAt: string;
};

type ThemeColor = Exclude<keyof Palette, 'scheme'>;

/** Icon and theme colors (names from theme.ts) for each verdict. */
export const LEVEL_STYLE: Record<Level, { icon: string; color: ThemeColor; background: ThemeColor }> = {
  DIY: { icon: 'checkmark-circle', color: 'okText', background: 'okSoft' },
  CAREFUL: { icon: 'alert-circle', color: 'warnText', background: 'warnSoft' },
  PRO: { icon: 'construct', color: 'dangerText', background: 'dangerSoft' },
  EMERGENCY: { icon: 'warning', color: 'onPrimary', background: 'dangerSolid' },
};

/** Emergency numbers in Israel, shown with an EMERGENCY answer. */
export const EMERGENCY_NUMBERS = [
  { key: 'fire', number: '102' },
  { key: 'ambulance', number: '101' },
  { key: 'electric', number: '103' },
] as const;

export const getChat = (token: string) => api<{ enabled: boolean; messages: ChatMessage[] }>('/assistant', { token });

/** Sends a question with an optional photo. Gets back the question and the answer as saved. */
export function sendMessage(token: string, question: { text: string; language: string; photo?: ImagePickerAsset | null }) {
  const form = new FormData();
  form.append('text', question.text);
  form.append('language', question.language);
  form.append('today', todayYmd());
  const photo = question.photo;
  if (photo) {
    // The website gives a real File; phones give a file path (uri).
    if (photo.file) form.append('image', photo.file, photo.file.name);
    else
      form.append('image', {
        uri: photo.uri,
        name: photo.fileName ?? 'photo.jpg',
        type: photo.mimeType ?? 'image/jpeg',
      } as never);
  }
  return api<{ messages: ChatMessage[] }>('/assistant/messages', { method: 'POST', body: form, token }).then(
    (r) => r.messages,
  );
}

export const clearChat = (token: string) => api<void>('/assistant/messages', { method: 'DELETE', token });

export const fullImageUrl = (m: ChatMessage) => (m.imageUrl ? `${API_URL}${m.imageUrl}` : null);

/** The page a button opens. */
export function actionHref(action: AssistantAction): Href | null {
  switch (action.type) {
    case 'REPORT_FAULT':
      return {
        pathname: '/repairs/new',
        params: {
          title: action.title,
          ...(action.applianceId ? { applianceId: action.applianceId } : {}),
          ...(action.details ? { details: action.details } : {}),
        },
      };
    case 'OPEN':
      switch (action.page) {
        case 'APPLIANCE':
          return action.id ? { pathname: '/appliances/[id]', params: { id: action.id } } : '/appliances';
        case 'REPAIR':
          return action.id ? { pathname: '/repairs/[id]', params: { id: action.id } } : '/repairs';
        case 'TASK':
          return action.id ? { pathname: '/maintenance/[id]', params: { id: action.id } } : '/maintenance';
        case 'NIGHT_CHECK':
          return '/night-check';
        case 'TROUBLESHOOTING':
          return '/knowledge';
        case 'NOTIFICATIONS':
          return '/notifications';
      }
      return null;
    case 'ADD_REMINDER':
      return null; // handled in place (it saves a task)
  }
}

/** Ready-made questions shown in an empty chat. */
export const STARTERS = ['acDripping', 'washerDrain', 'breaker', 'spent', 'warranty'] as const;
