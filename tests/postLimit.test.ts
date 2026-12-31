import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowLookup, GET, resetLookupLimit } from '../api/post';

describe('the limit on post lookups', () => {
  beforeEach(resetLookupLimit);
  afterEach(() => vi.unstubAllGlobals());

  it('allows 30 a minute per address, then again a minute later', () => {
    for (let i = 0; i < 30; i++) expect(allowLookup('1.1.1.1', 1000)).toBe(true);
    expect(allowLookup('1.1.1.1', 1000)).toBe(false);
    expect(allowLookup('2.2.2.2', 1000)).toBe(true);
    expect(allowLookup('1.1.1.1', 61_000)).toBe(true);
  });

  it('answers 429 without asking X', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    for (let i = 0; i < 30; i++) allowLookup('3.3.3.3');
    const response = await GET(
      new Request('https://komakit.site/api/post?url=1234567890', {
        headers: { 'x-forwarded-for': '3.3.3.3' },
      }),
    );
    expect(response.status).toBe(429);
    expect(fetched).not.toHaveBeenCalled();
  });
});
