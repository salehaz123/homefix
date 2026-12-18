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
