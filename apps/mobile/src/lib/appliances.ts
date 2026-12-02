import { api } from './api';

export const CATEGORIES = [
  'AIR_CONDITIONER',
  'WATER_HEATER',
  'OVEN',
  'REFRIGERATOR',
  'WASHING_MACHINE',
  'DRYER',
  'DISHWASHER',
  'SMOKE_DETECTOR',
  'KETTLE',
  'PLUMBING',
  'ELECTRICAL',
  'OTHER',
] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_ICONS: Record<Category, string> = {
  AIR_CONDITIONER: '❄️',
  WATER_HEATER: '🔥',
  OVEN: '🍳',
  REFRIGERATOR: '🧊',
  WASHING_MACHINE: '🧺',
  DRYER: '🌀',
  DISHWASHER: '🍽️',
  SMOKE_DETECTOR: '🚨',
  KETTLE: '☕',
  PLUMBING: '🚰',
  ELECTRICAL: '⚡',
  OTHER: '🔧',
};

export type Appliance = {
  id: string;
  category: Category;
  name: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  room: string | null;
  purchaseDate: string | null; // ISO date from the server
  warrantyUntil: string | null;
  notes: string | null;
};

/** What the form sends. Dates are "YYYY-MM-DD" or null. */
export type ApplianceInput = Omit<Appliance, 'id'>;

export const listAppliances = (token: string) =>
  api<{ appliances: Appliance[] }>('/appliances', { token }).then((r) => r.appliances);

export const getAppliance = (token: string, id: string) =>
  api<{ appliance: Appliance }>(`/appliances/${id}`, { token }).then((r) => r.appliance);

export const createAppliance = (token: string, data: ApplianceInput) =>
  api<{ appliance: Appliance }>('/appliances', { method: 'POST', body: data, token }).then((r) => r.appliance);

export const updateAppliance = (token: string, id: string, data: ApplianceInput) =>
  api<{ appliance: Appliance }>(`/appliances/${id}`, { method: 'PUT', body: data, token }).then((r) => r.appliance);

export const deleteAppliance = (token: string, id: string) =>
  api<void>(`/appliances/${id}`, { method: 'DELETE', token });
