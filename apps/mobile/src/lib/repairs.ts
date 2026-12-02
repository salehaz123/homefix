import { api } from './api';
import type { Category } from './appliances';

export const REPAIR_STATUSES = ['OPEN', 'IN_PROGRESS', 'FIXED'] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const STATUS_ICONS: Record<RepairStatus, string> = { OPEN: '🔴', IN_PROGRESS: '🟡', FIXED: '🟢' };

export type Repair = {
  id: string;
  title: string;
  description: string | null;
  status: RepairStatus;
  reportedAt: string;
  fixedAt: string | null;
  cost: string | null; // the server sends money as text, e.g. "349.9"
  technicianName: string | null;
  technicianPhone: string | null;
  company: string | null;
  appliance: { id: string; name: string; category: Category };
};

export type RepairInput = {
  applianceId: string;
  title: string;
  description: string | null;
  status: RepairStatus;
  reportedAt: string; // "YYYY-MM-DD"
  fixedAt: string | null;
  cost: number | null;
  technicianName: string | null;
  technicianPhone: string | null;
  company: string | null;
};

export const listRepairs = (token: string, applianceId?: string) =>
  api<{ repairs: Repair[] }>(`/repairs${applianceId ? `?applianceId=${applianceId}` : ''}`, { token }).then(
    (r) => r.repairs,
  );

export const getRepair = (token: string, id: string) =>
  api<{ repair: Repair }>(`/repairs/${id}`, { token }).then((r) => r.repair);

export const createRepair = (token: string, data: RepairInput) =>
  api<{ repair: Repair }>('/repairs', { method: 'POST', body: data, token }).then((r) => r.repair);

export const updateRepair = (token: string, id: string, data: RepairInput) =>
  api<{ repair: Repair }>(`/repairs/${id}`, { method: 'PUT', body: data, token }).then((r) => r.repair);

export const deleteRepair = (token: string, id: string) => api<void>(`/repairs/${id}`, { method: 'DELETE', token });

/** The repair as form data (used to change just one thing, like marking it fixed). */
export function toInput(r: Repair): RepairInput {
  return {
    applianceId: r.appliance.id,
    title: r.title,
    description: r.description,
    status: r.status,
    reportedAt: r.reportedAt.slice(0, 10),
    fixedAt: r.fixedAt ? r.fixedAt.slice(0, 10) : null,
    cost: r.cost === null ? null : Number(r.cost),
    technicianName: r.technicianName,
    technicianPhone: r.technicianPhone,
    company: r.company,
  };
}

// ---- Money helpers (plain functions, easy to test) ----

/** Sum of repair costs, counted in agorot so 0.1 + 0.2 adds up exactly. */
export function totalCost(repairs: Pick<Repair, 'cost'>[]): number {
  const agorot = repairs.reduce((sum, r) => sum + Math.round(Number(r.cost ?? 0) * 100), 0);
  return agorot / 100;
}

export function costInYear(repairs: Pick<Repair, 'cost' | 'reportedAt'>[], year: number): number {
  return totalCost(repairs.filter((r) => r.reportedAt.startsWith(String(year))));
}

/** 1234.5 -> "₪1,234.50" */
export function formatShekel(amount: number): string {
  const [whole, cents] = amount.toFixed(2).split('.');
  return `₪${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${cents}`;
}
