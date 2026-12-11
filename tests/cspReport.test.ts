import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST, violationsOf, withoutQuery } from '../api/csp-report';

afterEach(() => vi.restoreAllMocks());

describe('violationsOf', () => {
  it('reads the older report format', () => {
    expect(
      violationsOf({
        'csp-report': {
          'document-uri': 'https://komakit.site/?post=123#x',
          'blocked-uri': 'https://evil.example/a.js?token=secret',
          'effective-directive': 'script-src-elem',
          'source-file': 'https://komakit.site/assets/index.js',
          'line-number': 12,
        },
      }),
    ).toEqual([
      {
        page: 'https://komakit.site/',
        blocked: 'https://evil.example/a.js',
        directive: 'script-src-elem',
        source: 'https://komakit.site/assets/index.js:12',
      },
    ]);
  });

  it('reads the Reporting API format and skips other report types', () => {
    const list = violationsOf([
      {
        type: 'csp-violation',
        body: {
          documentURL: 'https://komakit.site/',
          blockedURL: 'eval',
          effectiveDirective: 'script-src',
        },
      },
      { type: 'deprecation', body: { id: 'x' } },
    ]);
    expect(list).toEqual([
      { page: 'https://komakit.site/', blocked: 'eval', directive: 'script-src', source: '' },
    ]);
  });

  it('ignores anything else', () => {
    expect(violationsOf(null)).toEqual([]);
    expect(violationsOf({ hello: 1 })).toEqual([]);
    expect(violationsOf('x')).toEqual([]);
  });
});

describe('withoutQuery', () => {
  it('drops queries and fragments, which may hold what a visitor typed', () => {
    expect(withoutQuery('https://komakit.site/chart?data=private#here')).toBe(
      'https://komakit.site/chart',
    );
    expect(withoutQuery('inline')).toBe('inline');
    expect(withoutQuery(5)).toBe('');
  });
});

describe('POST /api/csp-report', () => {
  it('logs each violation and answers 204', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = JSON.stringify({
      'csp-report': {
        'document-uri': 'https://komakit.site/',
        'blocked-uri': 'inline',
        'violated-directive': 'script-src',
      },
    });
    const response = await POST(
      new Request('https://komakit.site/api/csp-report', { method: 'POST', body }),
    );
    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]![0]).toContain('script-src blocked inline on https://komakit.site/');
  });

  it('ignores junk and very large bodies without failing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const junk = await POST(new Request('https://x/api', { method: 'POST', body: 'not json' }));
    const huge = await POST(
      new Request('https://x/api', { method: 'POST', body: 'x'.repeat(20_000) }),
    );
    expect(junk.status).toBe(204);
    expect(huge.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });
});
