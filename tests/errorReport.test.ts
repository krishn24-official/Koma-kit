import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowReport, errorOf, POST, resetReportLimit } from '../api/error-report';
import { noteFor, scrub, stackPlaces } from '@/utils/errorReport';

const ORIGIN = 'https://komakit.site';

afterEach(() => {
  vi.restoreAllMocks();
  resetReportLimit();
});

describe('crash notes leave out anything personal', () => {
  it('takes out quoted text, link queries, blob links, emails and long numbers', () => {
    expect(scrub('Could not open "my holiday photo.jpg"')).toBe('Could not open "…"');
    expect(scrub("Bad caption 'NANI?! 😱'")).toBe("Bad caption '…'");
    expect(scrub('Failed https://komakit.site/?post=12345&x=1 now')).toBe(
      'Failed https://komakit.site/ now',
    );
    expect(scrub('Load blob:https://komakit.site/0f3a-11 failed')).toBe('Load blob:… failed');
    expect(scrub('user someone@example.com got 9876543210')).toBe('user …@… got …');
    expect(scrub('x'.repeat(500))).toHaveLength(300);
  });

  it("keeps only the app's own places in the stack", () => {
    const stack = `TypeError: x is undefined
    at draw (https://komakit.site/assets/index-ab12.js:3:1450)
    at chrome-extension://abc/content.js:1:2
    at https://evil.example/a.js?q=1:9:9
    at run (https://komakit.site/assets/StickerMakerDialog-x9.js?v=1:12:30)`;
    expect(stackPlaces(stack, ORIGIN)).toEqual([
      '/assets/index-ab12.js:3:1450',
      '/assets/StickerMakerDialog-x9.js:12:30',
    ]);
  });

  it('skips noise and crashes from other scripts', () => {
    expect(noteFor(new Error('ResizeObserver loop limit exceeded'), 'editor', ORIGIN)).toBeNull();
    expect(noteFor(new DOMException('Canceled', 'AbortError'), 'gif', ORIGIN)).toBeNull();
    const foreign = new Error('boom');
    foreign.stack = 'Error: boom\n    at chrome-extension://abc/x.js:1:1';
    expect(noteFor(foreign, 'editor', ORIGIN)).toBeNull();
    const ours = new TypeError('Cannot read "name"');
    ours.stack = `TypeError\n    at f (${ORIGIN}/assets/index-1.js:1:2)`;
    expect(noteFor(ours, 'sticker', ORIGIN)).toEqual({
      message: 'TypeError: Cannot read "…"',
      stack: ['/assets/index-1.js:1:2'],
      screen: 'sticker',
    });
  });
});

describe('the error report endpoint', () => {
  it('logs only the expected fields, cut short', () => {
    expect(
      errorOf({
        message: 'TypeError: oops\nsecond line',
        stack: ['/assets/a.js:1:2', 'https://evil.example/x.js:1:1', '/assets/b.js:3:4'],
        screen: 'editor',
        extra: 'ignored',
      }),
    ).toEqual({
      message: 'TypeError: oops second line',
      stack: '/assets/a.js:1:2 < /assets/b.js:3:4',
      screen: 'editor',
    });
    expect(errorOf({ stack: [] })).toBeNull();
    expect(errorOf([1, 2])).toBeNull();
  });

  it('answers 204 and writes one line', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = await POST(
      new Request('https://komakit.site/api/error-report', {
        method: 'POST',
        body: JSON.stringify({ message: 'Error: x', stack: ['/assets/a.js:1:2'], screen: 'gif' }),
      }),
    );
    expect(response.status).toBe(204);
    expect(log).toHaveBeenCalledWith('ERROR [gif] Error: x @ /assets/a.js:1:2');
    const junk = await POST(
      new Request('https://komakit.site/api/error-report', { method: 'POST', body: 'nope' }),
    );
    expect(junk.status).toBe(204);
  });

  it('stops logging once an address sends too many notes', async () => {
    expect(allowReport('a', 0)).toBe(true);
    for (let i = 0; i < 7; i++) expect(allowReport('a', 1_000)).toBe(true);
    expect(allowReport('a', 1_000)).toBe(false);
    // A minute later the window has moved on.
    expect(allowReport('a', 61_000)).toBe(true);

    resetReportLimit();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = () =>
      POST(
        new Request('https://komakit.site/api/error-report', {
          method: 'POST',
          headers: { 'x-forwarded-for': '203.0.113.5' },
          body: JSON.stringify({ message: 'Error: x', screen: 'gif' }),
        }),
      );
    for (let i = 0; i < 8; i++) expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(429);
    expect(log).toHaveBeenCalledTimes(8);
  });
});
