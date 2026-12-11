import { describe, expect, it } from 'vitest';
import { droppedKind } from '@/store/fileOpening';

const file = (name: string, type = '') => new File(['x'], name, { type });

describe('droppedKind', () => {
  it('knows template and chart files by their names', () => {
    expect(droppedKind(file('Poster.komakit'))).toBe('template');
    expect(droppedKind(file('views.chart.json', 'application/json'))).toBe('chart');
    expect(droppedKind(file('views.chart (1).json'))).toBe('chart');
  });

  it('takes pictures and clips as media', () => {
    expect(droppedKind(file('a.jpg', 'image/jpeg'))).toBe('media');
    expect(droppedKind(file('b.mp4', 'video/mp4'))).toBe('media');
  });

  it('ignores anything else', () => {
    expect(droppedKind(file('notes.txt', 'text/plain'))).toBeNull();
    expect(droppedKind(file('table.csv', 'text/csv'))).toBeNull();
  });
});
