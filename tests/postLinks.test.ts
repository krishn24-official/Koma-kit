import { describe, expect, it } from 'vitest';
import { parsePostId, postFromFx } from '../api/post';
import { findPostLink, isPostLink } from '@/utils/postImport';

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
