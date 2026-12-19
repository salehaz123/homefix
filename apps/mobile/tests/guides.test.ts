import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';

import ar from '../src/i18n/locales/ar.json';
import en from '../src/i18n/locales/en.json';
import he from '../src/i18n/locales/he.json';
import { CATEGORIES } from '../src/lib/appliances';
import { GUIDE_CATEGORIES, PROBLEMS, problemsFor, searchProblems, STEPS_PER_PROBLEM } from '../src/lib/guides';
import { manualSearchUrl } from '../src/lib/knowledge';

/** A tiny translator over the English file, so search works on real words. */
const lookup = (dict: Record<string, unknown>) =>
  ((key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict) ??
    key) as unknown as TFunction;

describe('troubleshooting guides', () => {
  it('every guide has a title, its steps and "call a technician if" in all three languages', () => {
    for (const [lang, dict] of Object.entries({ en, ar, he })) {
      const guides = (dict as { guides: Record<string, Record<string, string>> }).guides;
      for (const p of PROBLEMS) {
        const g = guides[p.key];
        expect(g, `${lang}: ${p.key}`).toBeDefined();
        const fields = ['title', 'short', 'callIf', ...Array.from({ length: STEPS_PER_PROBLEM }, (_, i) => `s${i + 1}`)];
        for (const f of fields) expect(g[f]?.trim(), `${lang}: ${p.key}.${f}`).toBeTruthy();
      }
      expect(Object.keys(guides).sort()).toEqual(PROBLEMS.map((p) => p.key).sort()); // nothing extra or forgotten
    }
  });

  it('every kind of appliance has at least one guide', () => {
    for (const c of CATEGORIES) expect(problemsFor(c).length, c).toBeGreaterThan(0);
    expect(problemsFor('AIR_CONDITIONER').map((p) => p.key)).toEqual([
      'AC_NOT_COOLING',
      'AC_DRIPPING',
      'AC_BAD_SMELL',
      'GENERIC_NOT_WORKING',
    ]);
    expect(GUIDE_CATEGORIES).toContain('OTHER');
  });

  it('search matches every typed word, in titles and steps, in the current language', () => {
    const tEn = lookup(en);
    expect(searchProblems('dripping', tEn).map((p) => p.key)).toEqual(['AC_DRIPPING', 'TAP_DRIPPING']);
    expect(searchProblems('DRIPPING ac', tEn).map((p) => p.key)).toEqual(['AC_DRIPPING']);
    expect(searchProblems('filter', tEn, 'WASHING_MACHINE').map((p) => p.key)).toEqual(['WASHER_NOT_DRAINING']);
    expect(searchProblems('', tEn)).toHaveLength(PROBLEMS.length);
    expect(searchProblems('spaceship', tEn)).toHaveLength(0);
    expect(searchProblems('drip', tEn).map((p) => p.key)).toContain('AC_DRIPPING'); // start of a word is enough
    expect(searchProblems('بنقط', lookup(ar)).map((p) => p.key)).toContain('AC_DRIPPING'); // with or without shadda
    expect(searchProblems('المكيف', lookup(ar)).map((p) => p.key)).toContain('AC_NOT_COOLING'); // with or without "ال"
    expect(searchProblems('דוד', lookup(he)).map((p) => p.key)).toContain('HEATER_LEAK');
  });
});

describe('manual search link', () => {
  it('searches the web for brand + model, or gives nothing without them', () => {
    expect(manualSearchUrl('Tadiran', 'Alpha Pro')).toBe(
      'https://www.google.com/search?q=Tadiran%20Alpha%20Pro%20user%20manual%20pdf',
    );
    expect(manualSearchUrl(null, ' WM-200 ')).toContain('WM-200%20user%20manual');
    expect(manualSearchUrl(null, '  ')).toBeNull();
  });
});
