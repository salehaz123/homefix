import { describe, expect, it } from 'vitest';

import { addYears, guessCategory, roomsOf } from '../src/lib/appliances';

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

describe('form helpers', () => {
  it('lists each room once, whatever the spaces or capitals', () => {
    expect(roomsOf([{ room: 'Kitchen' }, { room: ' kitchen ' }, { room: null }, { room: 'Living  room' }, { room: '' }])).toEqual([
      'Kitchen',
      'Living room',
    ]);
  });

  it('works out the warranty end date', () => {
    expect(addYears('2026-12-01', 2)).toBe('2028-12-01');
    expect(addYears('2028-02-29', 1)).toBe('2029-02-28');
    expect(addYears('2025-01-31', 3)).toBe('2028-01-31');
  });
});
