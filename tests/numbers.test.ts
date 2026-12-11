import { describe, expect, it } from 'vitest';
import { formatNumber, parsePasted, parseValue } from '@/utils/graph';

describe('parseValue', () => {
  it('reads typed numbers with separators, money signs and units', () => {
    expect(parseValue('1,234')).toBe(1234);
    expect(parseValue('1.2M')).toBe(1_200_000);
    expect(parseValue('₹500 Cr')).toBe(5_000_000_000);
    expect(parseValue('80 L')).toBe(8_000_000);
    expect(parseValue('45%')).toBe(45);
    expect(parseValue('−3.5')).toBe(-3.5);
  });

  it('counts in the chart unit when given one', () => {
    expect(parseValue('500 Cr', 1e7)).toBe(500);
  });

  it('is null for empty text, words and unknown units', () => {
    expect(parseValue('')).toBeNull();
    expect(parseValue('abc')).toBeNull();
    expect(parseValue('12 apples')).toBeNull();
  });
});

describe('formatNumber', () => {
  it('writes short, Indian and full numbers', () => {
    expect(formatNumber(1_250_000, 'short')).toBe('1.25M');
    expect(formatNumber(50_000_000, 'indian')).toBe('5 Cr');
    expect(formatNumber(1234567, 'full')).toBe('1,234,567');
  });
});

describe('parsePasted', () => {
  it('reads spreadsheet rows, with a first row naming the columns', () => {
    expect(parsePasted('Film\tDay 1\tDay 2\nA\t10\t20\nB\t5\t')).toEqual({
      series: ['Day 1', 'Day 2'],
      rows: [
        { label: 'A', values: ['10', '20'] },
        { label: 'B', values: ['5', ''] },
      ],
    });
  });

  it('reads typed "Name 1.2M" and "Name: 500" lines', () => {
    expect(parsePasted('Episode 1 1.2M\nEpisode 2: 500').rows).toEqual([
      { label: 'Episode 1', values: ['1.2M'] },
      { label: 'Episode 2', values: ['500'] },
    ]);
  });
});
