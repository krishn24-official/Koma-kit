import { describe, expect, it } from 'vitest';
import { googleSheetOf, parseCsv, toCsv, toPastedText, wikipediaPageOf } from '@/utils/tableImport';

describe('parseCsv', () => {
  it('splits plain comma-separated lines', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('keeps quoted cells whole, with commas, line breaks and doubled quotes', () => {
    expect(parseCsv('name,note\n"Smith, J","said ""hi""\nthen left"')).toEqual([
      ['name', 'note'],
      ['Smith, J', 'said "hi"\nthen left'],
    ]);
  });

  it('handles Windows line ends and a byte order mark', () => {
    expect(parseCsv('﻿a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('picks semicolons or tabs when the first line uses them', () => {
    expect(parseCsv('a;b\n1,5;2')).toEqual([
      ['a', 'b'],
      ['1,5', '2'],
    ]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('keeps empty cells', () => {
    expect(parseCsv('a,,c')).toEqual([['a', '', 'c']]);
  });
});

describe('toPastedText', () => {
  it('joins cells with tabs and drops empty rows and trailing empty cells', () => {
    expect(
      toPastedText([
        ['a', 'b', '', ''],
        ['', '', ''],
        ['1', '2'],
      ]),
    ).toBe('a\tb\n1\t2');
  });

  it('turns tabs and line breaks inside cells into spaces', () => {
    expect(toPastedText([['two\nlines', 'tab\there']])).toBe('two lines\ttab here');
  });
});

describe('googleSheetOf', () => {
  it('reads the sheet and tab from a link', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
    expect(googleSheetOf(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=42`)).toEqual({
      id,
      gid: '42',
    });
    expect(googleSheetOf(`https://docs.google.com/spreadsheets/d/${id}/edit`)?.gid).toBe('0');
  });

  it('refuses other links', () => {
    expect(googleSheetOf('https://evil.example/spreadsheets/d/123')).toBeNull();
    expect(googleSheetOf('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUv')).toBeNull();
  });
});

describe('wikipediaPageOf', () => {
  it('reads the language and title, on desktop and phone links', () => {
    expect(wikipediaPageOf('https://en.wikipedia.org/wiki/List_of_films')).toEqual({
      lang: 'en',
      title: 'List_of_films',
    });
    expect(wikipediaPageOf('https://ja.m.wikipedia.org/wiki/%E3%82%A2%E3%83%8B%E3%83%A1')).toEqual({
      lang: 'ja',
      title: 'アニメ',
    });
  });

  it('refuses other sites', () => {
    expect(wikipediaPageOf('https://en.wikipedia.org.evil.com/wiki/X')).toBeNull();
    expect(wikipediaPageOf('https://example.com/wiki/X')).toBeNull();
  });
});

describe('toCsv', () => {
  it('reads back the same cells through parseCsv', () => {
    const cells = [
      ['Name', 'Day 1', 'Day 2'],
      ['Film, the sequel', '₹500 Cr', '-3.5'],
      ['Say "hi"', '1,234', ''],
      ['Two\nlines', '+12%', '45%'],
    ];
    expect(parseCsv(toCsv(cells))).toEqual(cells);
  });

  it('starts with a byte order mark and ends lines the Windows way', () => {
    const csv = toCsv([['a', 'b']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('keeps spreadsheets from running text as a formula', () => {
    const csv = toCsv([['=HYPERLINK("http://evil")', '@SUM(A1)', '+cmd', '-x']]);
    expect(parseCsv(csv)[0]).toEqual([`'=HYPERLINK("http://evil")`, "'@SUM(A1)", "'+cmd", "'-x"]);
  });
});
