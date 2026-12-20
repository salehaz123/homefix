import type { ImagePickerAsset } from 'expo-image-picker';

import { api } from './api';
import { changed } from './dataChanged';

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
  archivedAt?: string | null; // set when it was deleted but kept for its repair history
};

/** What the form sends. Dates are "YYYY-MM-DD" or null. */
export type ApplianceInput = Omit<Appliance, 'id' | 'archivedAt'>;

export const listAppliances = (token: string) =>
  api<{ appliances: Appliance[] }>('/appliances', { token }).then((r) => r.appliances);

export const getAppliance = (token: string, id: string) =>
  api<{ appliance: Appliance }>(`/appliances/${id}`, { token }).then((r) => r.appliance);

export const createAppliance = (token: string, data: ApplianceInput) =>
  changed(api<{ appliance: Appliance }>('/appliances', { method: 'POST', body: data, token }).then((r) => r.appliance));

export const updateAppliance = (token: string, id: string, data: ApplianceInput) =>
  changed(api<{ appliance: Appliance }>(`/appliances/${id}`, { method: 'PUT', body: data, token }).then((r) => r.appliance));

export const deleteAppliance = (token: string, id: string) =>
  changed(api<void>(`/appliances/${id}`, { method: 'DELETE', token }));

/** Words that give away the appliance type, in English, Arabic and Hebrew. Checked in this order. */
const CATEGORY_WORDS: [Category, RegExp][] = [
  ['DISHWASHER', /dish ?washer|جلاي|جلّاي|غسالة صحون|غسّالة صحون|מדיח/],
  ['WASHING_MACHINE', /washing machine|washer|غسالة|غسّالة|مكينة غسيل|מכונת כביסה|כביסה/],
  ['DRYER', /dryer|نشاف|نشّاف|مجفف|مجفّف|מייבש/],
  ['AIR_CONDITIONER', /\bac\b|a\/c|air ?con|conditioner|مكيف|مكيّف|مزجان|מזגן/],
  ['REFRIGERATOR', /fridge|refrigerator|freezer|ثلاج|براد|برّاد|فريزر|מקרר|מקפיא/],
  ['WATER_HEATER', /boiler|water heater|بويلر|سخان|سخّان|دود|בוילר|דוד/],
  ['OVEN', /oven|stove|cooker|فرن|بوتجاز|غاز|תנור|כיריים/],
  ['SMOKE_DETECTOR', /smoke|كاشف دخان|حساس دخان|גלאי עשן/],
  ['KETTLE', /kettle|غلاي|كاتل|קומקום/],
  ['PLUMBING', /pipe|faucet|\btap\b|sink|toilet|حنفي|مواسير|ماسورة|مغسلة|مرحاض|ברז|צנרת|כיור|אסלה/],
  ['ELECTRICAL', /electric|breaker|fuse|كهربا|قاطع|فيوز|חשמל|פקק/],
];

/** Guess the type from the name the user typed ("ثلاجة المطبخ" → REFRIGERATOR), or null if unsure. */
export function guessCategory(name: string): Category | null {
  const n = name.toLocaleLowerCase();
  return CATEGORY_WORDS.find(([, re]) => re.test(n))?.[0] ?? null;
}

/** Brands people in Israel buy most, offered as quick picks (any other brand can still be typed). */
export const COMMON_BRANDS = [
  'Samsung',
  'LG',
  'Bosch',
  'Electra',
  'Tadiran',
  'Tornado',
  'Beko',
  'Siemens',
  'Whirlpool',
  'Haier',
  'Sauter',
  'Electrolux',
] as const;

/** The rooms already used in the home, once each ("Kitchen" and " kitchen " are the same room). */
export function roomsOf(appliances: Pick<Appliance, 'room'>[]): string[] {
  const seen = new Map<string, string>();
  for (const a of appliances) {
    const name = a.room?.trim().replace(/\s+/g, ' ');
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()];
}

/** "2026-12-01" + 2 years → "2028-12-01" (29 Feb becomes 28 Feb when needed). */
export function addYears(ymd: string, years: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const target = new Date(Date.UTC(y + years, m - 1, 1));
  const lastDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export type LabelScan = {
  found: boolean;
  category: Category;
  brand: string;
  model: string;
  serialNumber: string;
  name: string;
};

/** Sends a photo of the appliance's label; the AI reads brand, model, serial number and type. */
export function scanLabel(token: string, photo: ImagePickerAsset, language: string) {
  const form = new FormData();
  form.append('language', language);
  // The website gives a real File; phones give a file path (uri).
  if (photo.file) form.append('image', photo.file, photo.file.name);
  else form.append('image', { uri: photo.uri, name: photo.fileName ?? 'label.jpg', type: photo.mimeType ?? 'image/jpeg' } as never);
  return api<{ label: LabelScan }>('/appliances/scan-label', { method: 'POST', body: form, token }).then((r) => r.label);
}
