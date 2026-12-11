// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { wikiTablesIn } from '@/utils/tableImport';

describe('wikiTablesIn', () => {
  it('reads wikitables, repeating cells that span rows or columns', () => {
    const html = `
      <table class="wikitable"><caption>Box office</caption>
        <tr><th>Film</th><th colspan="2">Gross</th></tr>
        <tr><td rowspan="2">Film A</td><td>1</td><td>2</td></tr>
        <tr><td>3</td><td>4</td></tr>
      </table>`;
    expect(wikiTablesIn(html)).toEqual([
      {
        name: 'Box office',
        cells: [
          ['Film', 'Gross', 'Gross'],
          ['Film A', '1', '2'],
          ['Film A', '3', '4'],
        ],
      },
    ]);
  });

  it('drops footnotes, hidden parts, sort keys and daggers', () => {
    const html = `
      <table class="wikitable">
        <tr><th>Name</th><th>Total<sup class="reference">[1]</sup></th></tr>
        <tr><td>Film B†</td><td><span class="sortkey">000</span>₹500 Cr[a]<span style="display:none">x</span></td></tr>
      </table>`;
    expect(wikiTablesIn(html)[0]!.cells).toEqual([
      ['Name', 'Total'],
      ['Film B', '₹500 Cr'],
    ]);
  });

  it('names a table without a caption by its first column names', () => {
    const html = `<table class="wikitable"><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>`;
    expect(wikiTablesIn(html)[0]!.name).toBe('A · B');
  });

  it('skips other tables and ones too small to chart', () => {
    const html = `
      <table class="infobox"><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table>
      <table class="wikitable"><tr><td>only one row</td><td>x</td></tr></table>`;
    expect(wikiTablesIn(html)).toEqual([]);
  });

  it('never runs scripts in the page', () => {
    const html = `<table class="wikitable"><tr><th>A</th><th>B</th></tr>
      <tr><td><img src="x" onerror="globalThis.ran = true">1</td><td><script>globalThis.ran = true</script>2</td></tr></table>`;
    const cells = wikiTablesIn(html)[0]!.cells;
    expect((globalThis as { ran?: boolean }).ran).toBeUndefined();
    expect(cells[1]).toEqual(['1', '2']);
  });
});
