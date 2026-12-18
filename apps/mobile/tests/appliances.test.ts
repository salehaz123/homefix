import { describe, expect, it } from 'vitest';

import { guessCategory } from '../src/lib/appliances';

describe('guessCategory', () => {
  it('knows common names in Arabic, Hebrew and English', () => {
    expect(guessCategory('ثلاجة')).toBe('REFRIGERATOR');
    expect(guessCategory('ثلاجة المطبخ')).toBe('REFRIGERATOR');
    expect(guessCategory('مكيف الصالون')).toBe('AIR_CONDITIONER');
    expect(guessCategory('غسالة')).toBe('WASHING_MACHINE');
    expect(guessCategory('غسالة صحون')).toBe('DISHWASHER');
    expect(guessCategory('בוילר')).toBe('WATER_HEATER');
    expect(guessCategory('מזגן בסלון')).toBe('AIR_CONDITIONER');
    expect(guessCategory('Bedroom AC')).toBe('AIR_CONDITIONER');
    expect(guessCategory('Samsung Fridge')).toBe('REFRIGERATOR');
    expect(guessCategory('Dishwasher')).toBe('DISHWASHER');
  });

  it('does not guess from unrelated words', () => {
    expect(guessCategory('Living room light')).toBeNull();
    expect(guessCategory('Accent chair')).toBeNull();
    expect(guessCategory('')).toBeNull();
  });
});
