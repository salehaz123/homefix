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
