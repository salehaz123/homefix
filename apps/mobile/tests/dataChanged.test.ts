import { describe, expect, it } from 'vitest';

import { changed, onDataChanged } from '../src/lib/dataChanged';

describe('changed', () => {
  it('signals only after a save succeeded', async () => {
    let count = 0;
    const stop = onDataChanged(() => count++);
    expect(await changed(Promise.resolve('ok'))).toBe('ok');
    await expect(changed(Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    expect(count).toBe(1);
    stop();
    await changed(Promise.resolve(1));
    expect(count).toBe(1);
  });
});
