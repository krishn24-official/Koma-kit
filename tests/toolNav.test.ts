// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { CATEGORIES, TOOLS, toolsIn } from '@/constants/tools';
import { findTools } from '@/utils/findTools';
import { MAX_RECENT, useToolNavStore } from '@/store/useToolNavStore';

describe('tool list', () => {
  it('has unique ids and every tool in a category', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    const counted = CATEGORIES.reduce((n, c) => n + toolsIn(c.id).length, 0);
    expect(counted).toBe(TOOLS.length);
    for (const category of CATEGORIES) expect(toolsIn(category.id).length).toBeGreaterThan(0);
  });
});

describe('search', () => {
  const ids = (query: string) => findTools(query).map((tool) => tool.id);

  it('finds tools by name, by what they do and by category', () => {
    expect(ids('gif')[0]).toBe('gif');
    expect(ids('passport')).toEqual(['passport']);
    expect(ids('kb')).toEqual(expect.arrayContaining(['compress', 'form-photo']));
    expect(ids('charts')).toEqual(expect.arrayContaining(['tier-list', 'chart', 'season-chart']));
  });

  it('needs every word', () => {
    expect(ids('photo pdf')).toEqual(['photo-pdf']);
    expect(ids('zzzz')).toEqual([]);
  });

  it('shows recent tools first when nothing is typed', () => {
    const all = findTools('', ['mosaic', 'gif']).map((tool) => tool.id);
    expect(all.slice(0, 2)).toEqual(['mosaic', 'gif']);
    expect(all).toHaveLength(TOOLS.length);
  });
});

describe('recent and favorites', () => {
  beforeEach(() => {
    localStorage.clear();
    useToolNavStore.setState({ recent: [], favorites: [] });
  });

  it('keeps the last used first, without repeats, up to a limit', () => {
    const { markUsed } = useToolNavStore.getState();
    markUsed('gif');
    markUsed('mosaic');
    markUsed('gif');
    expect(useToolNavStore.getState().recent).toEqual(['gif', 'mosaic']);
    for (const tool of TOOLS) markUsed(tool.id);
    expect(useToolNavStore.getState().recent).toHaveLength(MAX_RECENT);
    expect(JSON.parse(localStorage.getItem('koma-recent-tools') ?? '[]')).toHaveLength(MAX_RECENT);
  });

  it('stars and unstars', () => {
    const { toggleFavorite } = useToolNavStore.getState();
    toggleFavorite('passport');
    toggleFavorite('gif');
    expect(useToolNavStore.getState().favorites).toEqual(['passport', 'gif']);
    toggleFavorite('passport');
    expect(useToolNavStore.getState().favorites).toEqual(['gif']);
    expect(localStorage.getItem('koma-favorite-tools')).toBe('["gif"]');
  });
});
