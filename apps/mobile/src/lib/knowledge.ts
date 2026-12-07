import { api } from './api';
import type { Category } from './appliances';
import type { HomeDocument } from './documents';

export type Manual = HomeDocument & {
  appliance: { id: string; name: string; brand: string | null; model: string | null; category: Category };
};

export type PastFix = {
  id: string;
  title: string;
  description: string | null;
  fixedAt: string | null;
  reportedAt: string;
  cost: string | null;
  technicianName: string | null;
  company: string | null;
  appliance: { id: string; name: string };
};

export function listManuals(token: string, options: { q?: string; applianceId?: string } = {}) {
  const params = new URLSearchParams();
  if (options.q?.trim()) params.set('q', options.q.trim());
  if (options.applianceId) params.set('applianceId', options.applianceId);
  const query = params.toString();
  return api<{ manuals: Manual[] }>(`/knowledge/manuals${query ? `?${query}` : ''}`, { token }).then((r) => r.manuals);
}

export const listPastFixes = (token: string, applianceId: string) =>
  api<{ fixes: PastFix[] }>(`/knowledge/fixes?applianceId=${encodeURIComponent(applianceId)}`, { token }).then(
    (r) => r.fixes,
  );

/** A web search for the appliance's PDF manual, or null when brand and model are both missing. */
export function manualSearchUrl(brand: string | null, model: string | null): string | null {
  const words = [brand, model].map((w) => w?.trim()).filter(Boolean);
  if (words.length === 0) return null;
  return `https://www.google.com/search?q=${encodeURIComponent(`${words.join(' ')} user manual pdf`)}`;
}
