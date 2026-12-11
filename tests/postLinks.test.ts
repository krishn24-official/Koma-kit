import { describe, expect, it } from 'vitest';
import { parsePostId } from '../api/post';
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
