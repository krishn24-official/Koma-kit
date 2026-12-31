import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookUpPost } from '@/utils/postImport';
import { responseBlobCapped } from '@/utils/readCapped';
import { fetchPost } from '../api/post';

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fx = {
  code: 200,
  tweet: { id: '12345', text: 'hi', author: { name: 'A', screen_name: 'a' } },
};
const embed = { id_str: '12345', text: 'hi', user: { name: 'A', screen_name: 'a' } };

describe('where a post is read from', () => {
  it('asks only FxTwitter when it answers', async () => {
    const fetched = vi.fn<(url: string) => Promise<Response>>(async () => json(fx));
    vi.stubGlobal('fetch', fetched);
    expect((await fetchPost('12345'))?.handle).toBe('a');
    expect(fetched.mock.calls.map(([url]) => new URL(url).host)).toEqual(['api.fxtwitter.com']);
  });

  it('falls back to X when FxTwitter fails', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('fxtwitter') ? json({}, 500) : json(embed),
    );
    expect((await fetchPost('12345'))?.handle).toBe('a');
  });
});

describe('lookUpPost', () => {
  it('asks once for a link, and again after a failure', async () => {
    const link = 'https://x.com/a/status/12345';
    const fetched = vi.fn(async () => json({ error: 'busy' }, 502));
    vi.stubGlobal('fetch', fetched);
    await expect(lookUpPost(link)).rejects.toThrow('busy');
    fetched.mockImplementation(async () => json({ handle: 'a' }));
    await Promise.all([lookUpPost(link), lookUpPost(` ${link} `)]);
    await lookUpPost(link);
    expect(fetched).toHaveBeenCalledTimes(2);
  });
});

it('tells how much of a download has come', async () => {
  const seen: number[] = [];
  await responseBlobCapped(new Response('12345'), 100, (bytes) => seen.push(bytes));
  expect(seen.at(-1)).toBe(5);
});
