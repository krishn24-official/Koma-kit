import { describe, expect, it } from 'vitest';
import { parsePostId, postFromFx } from '../api/post';
import { findPostLink, isPostLink, shortPostDate } from '@/utils/postImport';

describe('parsePostId', () => {
  it('reads the number from links on x.com, twitter.com and mirrors', () => {
    expect(parsePostId('https://x.com/user/status/1234567890123')).toBe('1234567890123');
    expect(parsePostId('https://twitter.com/user/statuses/98765')).toBe('98765');
    expect(parsePostId('fxtwitter.com/a/status/55555?s=46')).toBe('55555');
  });

  it('takes a bare post number', () => {
    expect(parsePostId('  1234567890  ')).toBe('1234567890');
  });

  it('refuses anything else', () => {
    expect(parsePostId('')).toBeNull();
    expect(parsePostId('1234')).toBeNull(); // too short
    expect(parsePostId('https://x.com/user')).toBeNull();
    expect(parsePostId('https://x.com/user/status/abc')).toBeNull();
    expect(parsePostId('12345678901234567890123456')).toBeNull(); // too long
  });

  it('only ever returns digits (nothing else reaches the request to X)', () => {
    for (const input of ['https://x.com/a/status/123456/../../evil', '/status/12345?x=<script>']) {
      expect(parsePostId(input)).toMatch(/^\d+$/);
    }
  });
});

describe('isPostLink', () => {
  it('accepts post links and numbers', () => {
    expect(isPostLink('https://x.com/user/status/1234567890')).toBe(true);
    expect(isPostLink('www.twitter.com/user/status/1234567890')).toBe(true);
    expect(isPostLink('1234567890')).toBe(true);
  });

  it('refuses other sites and pages', () => {
    expect(isPostLink('https://example.com/user/status/1234567890')).toBe(false);
    expect(isPostLink('https://x.com/user')).toBe(false);
    expect(isPostLink('hello')).toBe(false);
  });
});

describe('findPostLink', () => {
  it('finds the link inside shared text', () => {
    expect(findPostLink('Look at this https://x.com/user/status/123456?s=46 wow')).toBe(
      'https://x.com/user/status/123456',
    );
  });

  it('is null when there is none', () => {
    expect(findPostLink('no link here')).toBeNull();
  });
});

describe('postFromFx', () => {
  it('turns an FxTwitter video post into card data', () => {
    const post = postFromFx(
      {
        id: '2134159404102799366',
        text: 'If Doom wasn&#39;t Tony&#39;s variant\n#AvengersDoomsday ',
        created_at: 'Sat Dec 19 05:30:27 +0000 2026',
        likes: 12,
        replies: 3,
        retweets: 4,
        views: 325,
        author: {
          name: 'Aniverse',
          screen_name: 'Aniverse_007',
          avatar_url: 'https://pbs.twimg.com/profile_images/1/a_200x200.jpg',
          verification: { verified: true, type: 'business' },
        },
        media: {
          all: [
            {
              type: 'video',
              url: 'https://video.twimg.com/v/vid/avc1/1280x720/hd.mp4',
              thumbnail_url: 'https://pbs.twimg.com/thumb.jpg',
              width: 1280,
              height: 720,
              variants: [
                { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/pl.m3u8' },
                {
                  content_type: 'video/mp4',
                  bitrate: 256000,
                  url: 'https://video.twimg.com/v/vid/avc1/480x270/lo.mp4',
                },
                {
                  content_type: 'video/mp4',
                  bitrate: 2176000,
                  url: 'https://video.twimg.com/v/vid/avc1/1280x720/hd.mp4',
                },
                {
                  content_type: 'video/mp4',
                  bitrate: 9000000,
                  url: 'https://video.twimg.com/v/vid/avc1/1920x1080/fhd.mp4',
                },
              ],
            },
          ],
        },
      },
      '2134159404102799366',
    );
    expect(post).toMatchObject({
      url: 'https://x.com/Aniverse_007/status/2134159404102799366',
      name: 'Aniverse',
      handle: 'Aniverse_007',
      verified: 'gold',
      avatar: 'https://pbs.twimg.com/profile_images/1/a_400x400.jpg',
      text: "If Doom wasn't Tony's variant\n#AvengersDoomsday",
      likes: 12,
      replies: 3,
      reposts: 4,
      views: 325,
      media: {
        url: 'https://pbs.twimg.com/thumb.jpg',
        video: true,
        gif: false,
        videoUrl: 'https://video.twimg.com/v/vid/avc1/1280x720/hd.mp4',
      },
    });
  });

  it('keeps a photo as the picture and needs an author', () => {
    const photo = postFromFx(
      {
        author: { screen_name: 'a' },
        media: { all: [{ type: 'photo', url: 'https://pbs.twimg.com/media/p.jpg' }] },
      },
      '5',
    );
    expect(photo?.media).toMatchObject({
      url: 'https://pbs.twimg.com/media/p.jpg',
      video: false,
      videoUrl: null,
    });
    expect(photo?.verified).toBe('none');
    expect(photo?.views).toBeNull();
    expect(photo?.reposts).toBeNull();
    expect(postFromFx({}, '5')).toBeNull();
  });
});

describe('postFromFx with several photos and a quote', () => {
  const photo = (n: number) => ({
    type: 'photo',
    url: `https://pbs.twimg.com/media/p${n}.jpg`,
    width: 1200,
    height: 800,
  });

  it('keeps the 2nd to 4th photos, and reads the quoted post', () => {
    const post = postFromFx(
      {
        author: { name: 'A', screen_name: 'a' },
        media: { all: [photo(1), photo(2), photo(3), photo(4), photo(5)] },
        quote: {
          text: 'Season 2 &amp; a movie',
          created_at: 'Sat Dec 19 05:30:27 +0000 2026',
          author: {
            name: 'Studio',
            screen_name: 'studio',
            avatar_url: 'https://pbs.twimg.com/profile_images/2/s_normal.jpg',
            verification: { verified: true, type: 'business' },
          },
          media: {
            all: [
              {
                type: 'video',
                url: 'https://video.twimg.com/v.mp4',
                thumbnail_url: 'https://pbs.twimg.com/cover.jpg',
                width: 1280,
                height: 720,
              },
            ],
          },
        },
      },
      '1',
    )!;
    expect(post.media?.url).toBe('https://pbs.twimg.com/media/p1.jpg');
    expect(post.photos.map((p) => p.url)).toEqual([
      'https://pbs.twimg.com/media/p2.jpg',
      'https://pbs.twimg.com/media/p3.jpg',
      'https://pbs.twimg.com/media/p4.jpg',
    ]);
    expect(post.quote).toEqual({
      name: 'Studio',
      handle: 'studio',
      verified: 'gold',
      avatar: 'https://pbs.twimg.com/profile_images/2/s_400x400.jpg',
      text: 'Season 2 & a movie',
      createdAt: 'Sat Dec 19 05:30:27 +0000 2026',
      // A quoted video shows its cover.
      media: { url: 'https://pbs.twimg.com/cover.jpg', width: 1280, height: 720 },
    });
  });

  it('has no grid for a video post, and no quote when there is none', () => {
    const post = postFromFx(
      {
        author: { screen_name: 'a' },
        media: {
          all: [
            { type: 'video', thumbnail_url: 'https://pbs.twimg.com/c.jpg', variants: [] },
            photo(2),
          ],
        },
      },
      '1',
    )!;
    expect(post.photos).toEqual([]);
    expect(post.quote).toBeNull();
  });
});

describe('shortPostDate', () => {
  it('leaves the year out this year', () => {
    const now = new Date(2026, 11, 19);
    expect(shortPostDate(new Date(2026, 2, 22), now)).toBe('Mar 22');
    expect(shortPostDate(new Date(2025, 2, 22), now)).toBe('Mar 22, 2025');
    expect(shortPostDate(new Date('nope'), now)).toBe('');
  });
});
