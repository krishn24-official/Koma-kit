import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { readTableFile, readXlsx } from '@/utils/tableImport';
import { makeWorkbook, makeZip } from './zip';

// Node's own Blob and streams (jsdom's Blob can't stream), with a page's XML reader.
beforeAll(() => {
  globalThis.DOMParser = new JSDOM().window.DOMParser;
});

describe('readXlsx', () => {
  it('reads numbers, shared text, inline text and true/false cells', async () => {
    const file = makeWorkbook(
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="inlineStr"><is><t>Naruto</t></is></c><c r="B2"><v>9.5</v></c>' +
        '<c r="C2" t="b"><v>1</v></c></row>',
      ['Anime', 'Score'],
    );
    expect(await readXlsx(file)).toEqual([
      ['Anime', 'Score'],
      ['Naruto', '9.5', 'TRUE'],
    ]);
  });

  it('keeps gaps where rows and cells are skipped', async () => {
    const file = makeWorkbook(
      '<row r="1"><c r="B1"><v>1</v></c></row><row r="3"><c r="A3"><v>2</v></c></row>',
    );
    expect(await readXlsx(file)).toEqual([['', '1'], [], ['2']]);
  });

  it('skips cells and rows far beyond what a chart can use', async () => {
    const file = makeWorkbook(
      '<row r="1"><c r="A1"><v>1</v></c><c r="XFD1"><v>9</v></c></row>' +
        '<row r="999999999"><c r="A999999999"><v>1</v></c></row>',
    );
    expect(await readXlsx(file)).toEqual([['1']]);
  });

  it('stops a file that unpacks to too much', async () => {
    const bomb = makeZip({
      'xl/workbook.xml': '<workbook/>',
      'xl/worksheets/sheet1.xml': new Uint8Array(110 * 1024 * 1024),
    });
    await expect(readXlsx(bomb)).rejects.toThrow('too big');
  });

  it("refuses files that aren't workbooks", async () => {
    await expect(readXlsx(new Blob(['hello']))).rejects.toThrow("isn't an Excel workbook");
    await expect(readXlsx(makeZip({ 'other.txt': 'x' }))).rejects.toThrow(
      "isn't an Excel workbook",
    );
  });
});

describe('readTableFile', () => {
  it('reads CSV files as pasting text', async () => {
    const file = new File(['name,views\n"A, B",100'], 'data.csv', { type: 'text/csv' });
    expect(await readTableFile(file)).toBe('name\tviews\nA, B\t100');
  });

  it('refuses old .xls files', async () => {
    await expect(readTableFile(new File(['x'], 'old.xls'))).rejects.toThrow('.xls');
  });
});
