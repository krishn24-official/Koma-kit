// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { CATEGORIES, TOOLS, toolsIn } from '@/constants/tools';
import { findTools } from '@/utils/findTools';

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

  it('shows every tool when nothing is typed', () => {
    expect(findTools('  ')).toHaveLength(TOOLS.length);
  });
});
