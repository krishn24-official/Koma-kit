import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POST, sharedPageUrl } from '../api/share';

const form = (entries: Record<string, string | File>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.append(k, v);
  return f;
};

describe('share to Koma Kit', () => {
  it('passes a shared link on to the page as before', () => {
    expect(
      sharedPageUrl(form({ share_text: 'Look https://x.com/a/status/1', share_title: '' })),
    ).toBe('/?share_text=Look+https%3A%2F%2Fx.com%2Fa%2Fstatus%2F1');
  });

  it('asks again for a picture that came before the service worker was ready', () => {
    const picture = new File([new Uint8Array([1, 2, 3])], 'page.png', { type: 'image/png' });
    expect(sharedPageUrl(form({ share_files: picture }))).toBe('/?shared=again');
    expect(sharedPageUrl(null)).toBe('/');
  });

  it('answers with a redirect the browser follows', async () => {
    const response = await POST(
      new Request('https://komakit.site/api/share', {
        method: 'POST',
        body: form({ share_url: 'https://x.com/a/status/2' }),
      }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe(
      '/?share_url=https%3A%2F%2Fx.com%2Fa%2Fstatus%2F2',
    );
  });

  it('is in the manifest as a POST that takes pictures', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    const target = manifest.share_target;
    expect(target.action).toBe('/api/share');
    expect(target.method).toBe('POST');
    expect(target.enctype).toBe('multipart/form-data');
    expect(target.params.files[0].name).toBe('share_files');
    // The service worker answers the same address.
    expect(readFileSync('sw/sw.js', 'utf8')).toContain("const SHARE_PATH = '/api/share'");
  });
});
