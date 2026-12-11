import { describe, expect, it } from 'vitest';
import { A4, makePdf, placePicture } from '@/utils/pdfWrite';
import { blackAndWhite, evenOut, pageShading } from '@/utils/scanFilter';

/** A tiny stand-in for JPEG bytes: the writer copies them as they are. */
const fakeJpeg = (n: number) => new Uint8Array(n).fill(0xab);

describe('PDF writer', () => {
  it('puts a portrait picture on A4 inside the margin, centred', () => {
    const at = placePicture({ width: 1000, height: 2000 }, 'a4');
    expect(at.page).toEqual(A4);
    expect(at.height).toBeCloseTo(A4.height - 56, 1);
    expect(at.width).toBeCloseTo(at.height / 2, 1);
    expect(at.x).toBeCloseTo((A4.width - at.width) / 2, 3);
  });

  it('turns the A4 page for a landscape picture, and sizes "fit" pages to the picture', () => {
    expect(placePicture({ width: 3000, height: 2000 }, 'a4').page).toEqual({
      width: A4.height,
      height: A4.width,
    });
    const fit = placePicture({ width: 3000, height: 1500 }, 'fit');
    expect(fit.page.width).toBeCloseTo(841.89, 2);
    expect(fit.page.height).toBeCloseTo(420.95, 1);
    expect(fit.x).toBe(0);
  });

  it('writes a PDF whose cross-reference table points at every object', () => {
    const bytes = makePdf(
      [
        { jpeg: fakeJpeg(300), width: 100, height: 140 },
        { jpeg: fakeJpeg(500), width: 200, height: 100 },
      ],
      'a4',
    );
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text.match(/\/Subtype \/Image/g)).toHaveLength(2);
    expect(text).toContain('/Filter /DCTDecode');

    const startxref = Number(/startxref\s+(\d+)/.exec(text)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const table = text.slice(startxref).split('\n');
    const [, count] = table[1]!.split(' ').map(Number);
    for (let id = 1; id < count!; id++) {
      const offset = Number(table[2 + id]!.slice(0, 10));
      expect(text.slice(offset, offset + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
    }
    // Every image stream is as long as its /Length says.
    for (const m of text.matchAll(/\/Length (\d+)[^]*?stream\n/g)) {
      const start = m.index! + m[0].length;
      expect(text.slice(start + Number(m[1]), start + Number(m[1]) + 10)).toBe('\nendstream');
    }
  });

  it('refuses an empty PDF', () => {
    expect(() => makePdf([], 'a4')).toThrow();
  });
});

describe('scan look', () => {
  it('turns shaded paper white and keeps ink dark', () => {
    // Paper in shadow (120) and in light (220); ink at a third of the paper.
    const gray = new Uint8ClampedArray([120, 40, 220, 73]);
    const background = new Uint8ClampedArray([120, 120, 220, 220]);
    const out = evenOut(gray, background);
    expect(out[0]).toBe(255);
    expect(out[2]).toBe(255);
    expect(out[1]).toBeLessThan(30);
    expect(out[3]).toBeLessThan(30);
  });

  it('finds the paper level under ink, following a shadow across the page', () => {
    const width = 96;
    const height = 96;
    const gray = new Uint8ClampedArray(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const paper = 120 + x; // darker on the left
        gray[y * width + x] = (x + y) % 7 === 0 ? 30 : paper; // sprinkled ink
      }
    }
    const shade = pageShading(gray, width, height);
    expect(Math.abs(shade[48 * width + 10]! - 130)).toBeLessThan(12);
    expect(Math.abs(shade[48 * width + 85]! - 205)).toBeLessThan(12);
  });

  it('makes black & white pages of only black and white', () => {
    const out = blackAndWhite(new Uint8ClampedArray([0, 100, 169, 170, 255]));
    expect(Array.from(out)).toEqual([0, 0, 0, 255, 255]);
  });
});
