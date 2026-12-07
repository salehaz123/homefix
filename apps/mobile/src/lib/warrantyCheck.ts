import type { Category } from './appliances';

// What to check before a warranty ends: general checks plus one for the kind of appliance.

const GENERAL = ['FULL_RUN', 'LEAKS', 'CONTROLS', 'PHOTOS', 'PAPERS'] as const;

const BY_CATEGORY: Partial<Record<Category, string>> = {
  AIR_CONDITIONER: 'AC_COOLING',
  REFRIGERATOR: 'FRIDGE_COLD',
  WASHING_MACHINE: 'WASHER_SPIN',
  DRYER: 'DRYER_HEAT',
  DISHWASHER: 'DISHWASHER_CLEAN',
  OVEN: 'OVEN_HEAT',
  WATER_HEATER: 'HEATER_HOT',
};

/** The list for one appliance (the special check comes first). */
export function warrantyChecklist(category: Category): string[] {
  const special = BY_CATEGORY[category];
  return special ? [special, ...GENERAL] : [...GENERAL];
}
