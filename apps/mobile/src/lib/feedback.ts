import { Platform } from 'react-native';

import { api } from './api';
import type { FeedbackKind } from './admin';

/** "Report a problem with the app": goes to the admins' inbox. */
export const sendFeedback = (token: string, kind: FeedbackKind, message: string, page?: string) =>
  api<{ feedback: { id: string } }>('/feedback', {
    method: 'POST',
    token,
    body: { kind, message, page: page || undefined, platform: Platform.OS === 'web' ? 'web' : Platform.OS === 'ios' ? 'ios' : 'android' },
  });
