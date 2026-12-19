import type { TFunction } from 'i18next';

import { api } from './api';
import type { Category } from './appliances';

// The admin dashboard: talks to /api/admin (the server refuses anyone who isn't an admin).

export type DayCount = { date: string; count: number };

export type Overview = {
  users: { total: number; admins: number; disabled: number; new7: number; new30: number; active1: number; active7: number };
  homes: number;
  appliances: { total: number; byCategory: { category: Category; count: number }[] };
  tasks: { total: number; overdue: number };
  repairs: { open: number; inProgress: number; fixed: number; totalCost: number };
  documents: { total: number; bytes: number };
  ai: {
    configured: boolean;
    model: string;
    requestsToday: number;
    requests30: number;
    requestsTotal: number;
    inputTokens30: number;
    outputTokens30: number;
    estimatedCost30: number;
  };
  feedback: { new: number; total: number };
  charts: { signups: DayCount[]; aiRequests: DayCount[]; repairs: DayCount[] };
  recentUsers: AdminUser[];
  recentLog: LogEntry[];
};

export type SystemStatus = {
  server: 'ok';
  dbMs: number;
  uptimeSeconds: number;
  node: string;
  aiConfigured: boolean;
  aiModel: string;
  serverTime: string;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  language: string;
  disabledAt: string | null;
  lastActiveAt: string | null;
  createdAt: string;
  counts?: { appliances: number; repairs: number; aiRequests: number };
};

export type LogEntry = {
  id: string;
  action: string;
  targetUserId?: string | null;
  targetEmail?: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  admin: string | null;
};

export type FeedbackKind = 'BUG' | 'IDEA' | 'OTHER';
export type FeedbackStatus = 'NEW' | 'IN_PROGRESS' | 'DONE';

export type FeedbackItem = {
  id: string;
  kind: FeedbackKind;
  message: string;
  page: string | null;
  platform: string | null;
  status: FeedbackStatus;
  adminNote: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
};

export type UserDetails = AdminUser & {
  isYou: boolean;
  counts: {
    homes: number;
    appliances: number;
    rooms: number;
    tasks: number;
    overdue: number;
    repairs: number;
    openRepairs: number;
    documents: number;
    documentBytes: number;
    aiRequests: number;
    aiRequests30: number;
    chatMessages: number;
    nightChecks: number;
  };
  feedback: Pick<FeedbackItem, 'id' | 'kind' | 'message' | 'status' | 'createdAt'>[];
  log: LogEntry[];
};

export type UserFilter = 'all' | 'admins' | 'disabled' | 'inactive' | 'new';

export const getOverview = (token: string) => api<Overview>('/admin/overview', { token });
export const getSystem = (token: string) => api<SystemStatus>('/admin/system', { token });

export const listUsers = (token: string, q: string, filter: UserFilter, page = 1) =>
  api<{ users: AdminUser[]; total: number; page: number; pageSize: number }>(
    `/admin/users?${new URLSearchParams({ q, filter, page: String(page) })}`,
    { token },
  );

export const getUser = (token: string, id: string) => api<{ user: UserDetails }>(`/admin/users/${id}`, { token }).then((r) => r.user);

export const changeUser = (token: string, id: string, change: { role?: 'USER' | 'ADMIN'; disabled?: boolean }) =>
  api<{ user: AdminUser }>(`/admin/users/${id}`, { method: 'PATCH', body: change, token }).then((r) => r.user);

export const deleteUser = (token: string, id: string) => api<void>(`/admin/users/${id}`, { method: 'DELETE', token });

export const listFeedback = (token: string, status: FeedbackStatus | 'ALL') =>
  api<{ feedback: FeedbackItem[]; counts: Record<FeedbackStatus, number> }>(`/admin/feedback?status=${status}`, { token });

export const changeFeedback = (token: string, id: string, change: { status?: FeedbackStatus; adminNote?: string | null }) =>
  api<{ feedback: FeedbackItem }>(`/admin/feedback/${id}`, { method: 'PATCH', body: change, token }).then((r) => r.feedback);

export const getLog = (token: string, limit = 100) => api<{ log: LogEntry[] }>(`/admin/log?limit=${limit}`, { token }).then((r) => r.log);

/** "just now", "5 minutes ago", "3 days ago", or the date for older things. */
export function timeAgo(iso: string | null, t: TFunction, now = Date.now()): string {
  if (!iso) return t('admin.never');
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t('admin.ago.now');
  if (minutes < 60) return t('admin.ago.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('admin.ago.hours', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t('admin.ago.days', { count: days });
  return iso.slice(0, 10);
}

/** 1536 → "1.5 KB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 12345 → "12.3K". */
export function compact(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** "3 h 5 min" / "2 days". */
export function uptime(seconds: number, t: TFunction): string {
  const days = Math.floor(seconds / 86_400);
  if (days >= 1) return t('admin.ago.daysShort', { count: days });
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h ? t('admin.uptimeHm', { h, m }) : t('admin.uptimeM', { m });
}
