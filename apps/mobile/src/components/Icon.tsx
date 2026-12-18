import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import type { Category } from '../lib/appliances';

export type IconName = ComponentProps<typeof Ionicons>['name'];
type ThingName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Interface icons (home, bell, plus…). */
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

/** Icons for things in the home (appliances, rooms). */
export function ThingIcon({ name, size = 22, color }: { name: string; size?: number; color: string }) {
  return <MaterialCommunityIcons name={name as ThingName} size={size} color={color} />;
}

export const CATEGORY_ICON: Record<Category, string> = {
  AIR_CONDITIONER: 'air-conditioner',
  WATER_HEATER: 'water-boiler',
  OVEN: 'stove',
  REFRIGERATOR: 'fridge-outline',
  WASHING_MACHINE: 'washing-machine',
  DRYER: 'tumble-dryer',
  DISHWASHER: 'dishwasher',
  SMOKE_DETECTOR: 'smoke-detector-variant',
  KETTLE: 'kettle-outline',
  PLUMBING: 'pipe-wrench',
  ELECTRICAL: 'flash-outline',
  OTHER: 'tools',
};

export function CategoryIcon({ category, size = 22, color }: { category: Category; size?: number; color: string }) {
  return <ThingIcon name={CATEGORY_ICON[category]} size={size} color={color} />;
}

/** Icons for the recommended maintenance tasks (by template key). */
const TASK_ICON: Record<string, string> = {
  AC_FILTER: 'air-filter',
  AC_PRE_SUMMER: 'white-balance-sunny',
  BOILER_TIMER: 'timer-outline',
  BOILER_INSPECTION: 'magnify-scan',
  OVEN_CLEAN: 'spray-bottle',
  FRIDGE_COILS: 'fan',
  FRIDGE_SEAL: 'door-closed',
  WASHER_DRUM: 'rotate-3d-variant',
  WASHER_FILTER: 'filter-outline',
  DRYER_LINT: 'broom',
  DISHWASHER_FILTER: 'silverware-clean',
  SMOKE_TEST: 'alarm-light-outline',
  SMOKE_BATTERY: 'battery-charging-outline',
  KETTLE_DESCALE: 'kettle-steam-outline',
  PLUMBING_LEAKS: 'water-alert-outline',
  ELECTRICAL_RCD: 'electric-switch',
  HOME_RAIN_PREP: 'weather-pouring',
  HOME_SEALING: 'home-roof',
  MAMAD_CHECK: 'shield-home-outline',
};

/** A maintenance task's icon: its own for recommended tasks, otherwise its appliance's, otherwise a calendar. */
export function taskThing(task: { templateKey: string | null; appliance: { category: Category } | null }): string {
  return (task.templateKey && TASK_ICON[task.templateKey]) || (task.appliance ? CATEGORY_ICON[task.appliance.category] : 'calendar-check-outline');
}

/** Things checked at night (night check). */
export const NIGHT_ICON: Record<string, string> = {
  FRIDGE_DOOR: 'fridge-outline',
  STOVE_GAS: 'stove',
  WATER_HEATER: 'water-boiler',
  IRON_HEATER: 'power-plug-outline',
  WASHING_MACHINE: 'washing-machine',
  FRONT_DOOR: 'door-closed-lock',
  WINDOWS: 'window-closed-variant',
};

/** Document types (warranty, receipt…). */
export const DOCUMENT_ICON: Record<string, IconName> = {
  WARRANTY: 'shield-checkmark-outline',
  RECEIPT: 'receipt-outline',
  INVOICE: 'document-text-outline',
  MANUAL: 'book-outline',
  PHOTO: 'image-outline',
  OTHER: 'document-outline',
};

/** Repair status icons. */
export const REPAIR_STATUS_ICON: Record<string, IconName> = {
  OPEN: 'alert-circle',
  IN_PROGRESS: 'time',
  FIXED: 'checkmark-circle',
};
