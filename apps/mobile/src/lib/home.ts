import { api, API_URL } from './api';
import { notifyDataChanged } from './dataChanged';

// Sharing the home with family: who is in it, invite codes, roles.

export type HomeRole = 'OWNER' | 'MEMBER' | 'VIEWER';
export const HOME_ROLES: HomeRole[] = ['OWNER', 'MEMBER', 'VIEWER'];

export type Member = {
  id: string;
  name: string;
  email: string;
  role: HomeRole;
  joinedAt: string;
  lastActivityAt: string | null;
};

export type Invite = { code: string; role: HomeRole; expiresAt: string };

export type Activity = {
  kind: 'TASK_DONE' | 'REPAIR_REPORTED';
  at: string;
  /** False for older records that only know the day, not the time. */
  exact: boolean;
  by: { id: string; name: string } | null;
  title: string;
  templateKey: string | null;
  link: string;
};

export type HomeInfo = {
  home: { id: string; name: string };
  myRole: HomeRole;
  members: Member[];
  invites: Invite[];
  homes: { id: string; name: string; role: HomeRole; members: number; active: boolean }[];
  activity: Activity[];
};

export const getHome = (token: string) => api<HomeInfo>('/home', { token });

export const renameHome = (token: string, name: string) => api('/home', { method: 'PATCH', body: { name }, token });

export const createInvite = (token: string, role: HomeRole) =>
  api<{ invite: Invite }>('/home/invites', { method: 'POST', body: { role }, token }).then((r) => r.invite);

export const cancelInvite = (token: string, code: string) =>
  api<void>(`/home/invites/${encodeURIComponent(code)}`, { method: 'DELETE', token });

/** Joining or switching shows a different home: everything on screen must reload. */
export const joinHome = (token: string, code: string) =>
  api<{ home: { id: string; name: string } }>('/home/join', { method: 'POST', body: { code }, token }).then((r) => {
    notifyDataChanged();
    return r.home;
  });

export const switchHome = (token: string, homeId: string) =>
  api<void>('/home/switch', { method: 'POST', body: { homeId }, token }).then(notifyDataChanged);

export const changeRole = (token: string, userId: string, role: HomeRole) =>
  api<void>(`/home/members/${userId}`, { method: 'PATCH', body: { role }, token });

export const removeMember = (token: string, userId: string) =>
  api<void>(`/home/members/${userId}`, { method: 'DELETE', token }).then(notifyDataChanged);

/** The message sent on WhatsApp with the code. */
export function inviteMessage(text: string, code: string): string {
  return `${text}\n${code}`;
}

/** A link that opens WhatsApp with the message ready to send. */
export function whatsappLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

// ---------- Report, CSV and backup ----------

export type ExportKind = 'report' | 'csv' | 'backup';

/** A short-lived link (10 minutes) that opens in the browser without logging in. */
export const exportLink = (token: string, kind: ExportKind, language: string) =>
  api<{ url: string }>('/export/link', { method: 'POST', body: { kind, language }, token }).then((r) => `${API_URL}${r.url}`);

export type RestoreCounts = { appliances: number; tasks: number; logs: number; repairs: number };

export const restoreBackup = (token: string, backup: unknown) =>
  api<{ restored: RestoreCounts }>('/export/restore', { method: 'POST', body: backup, token }).then((r) => {
    notifyDataChanged();
    return r.restored;
  });
