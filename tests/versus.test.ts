// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { releaseReplacedPreview } from '@/components/tools/VersusDialog';
import { cutAt, leftCut, MAX_STATS, rightCut, versusElements } from '@/store/versusPoster';
import type { CanvasElement } from '@/types';

const texts = (els: CanvasElement[]) => els.flatMap((e) => (e.type === 'text' ? [e] : []));
const shapes = (els: CanvasElement[]) => els.flatMap((e) => (e.type === 'shape' ? [e] : []));

describe('versusElements', () => {
  it('puts VS on the cut and the names on their own sides', () => {
    const els = versusElements('Gojo', 'Sukuna', [], 1350);
    const vs = texts(els).find((t) => t.text === 'VS')!;
    expect(vs.y).toBeCloseTo(0.5);
    expect(vs.x).toBeCloseTo(cutAt(0.5));
    const left = texts(els).find((t) => t.text === 'GOJO')!;
    const right = texts(els).find((t) => t.text === 'SUKUNA')!;
    expect(left.align).toBe('left');
    expect(left.y).toBeGreaterThan(0.8);
    expect(right.align).toBe('right');
    expect(right.y).toBeLessThan(0.2);
    expect(shapes(els)).toHaveLength(0);
  });

  it('adds a panel with a bar each side per stat, with VS above it', () => {
    const stats = [
      { label: 'Power', left: 80, right: 70 },
      { label: 'Speed', left: 0, right: 100 },
      { label: '  ', left: 50, right: 50 }, // No name: left out.
    ];
    const els = versusElements('A', 'B', stats, 1350);
    const panel = shapes(els)[0]!;
    // Panel, then per stat: two tracks and up to two bars (none for 0).
    expect(shapes(els)).toHaveLength(1 + 2 + 2 + 2 + 1);
    expect(texts(els).map((t) => t.text)).toEqual(
      expect.arrayContaining(['POWER', 'SPEED', '80', '70', '0', '100']),
    );
    const vs = texts(els).find((t) => t.text === 'VS')!;
    expect(vs.y).toBeLessThan(panel.y - panel.height / 2 / 1350);
    // The left name sits above the panel.
    const name = texts(els).find((t) => t.text === 'A')!;
    expect(name.y).toBeLessThan(panel.y - panel.height / 2 / 1350);
    // Full bar on the right reaches the end of its track.
    const blue = shapes(els).filter((s) => s.fill === '#3b82f6');
    expect(Math.max(...blue.map((b) => b.width))).toBe(270);
  });

  it(`keeps everything inside the canvas, up to ${MAX_STATS} stats`, () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ label: `S${i}`, left: 50, right: 60 }));
    for (const height of [1920, 1350, 1080, 608]) {
      const els = versusElements('A long name here', 'Another long name', many, height);
      expect(texts(els).filter((t) => /^S\d$/.test(t.text))).toHaveLength(MAX_STATS);
      for (const s of shapes(els)) {
        expect(s.y * height - s.height / 2).toBeGreaterThanOrEqual(0);
        expect(s.y * height + s.height / 2).toBeLessThanOrEqual(height);
        expect(s.x * 1080 - s.width / 2).toBeGreaterThanOrEqual(0);
        expect(s.x * 1080 + s.width / 2).toBeLessThanOrEqual(1080);
      }
      for (const t of texts(els)) {
        expect(t.y * height - (t.fontSize * 1.15) / 2).toBeGreaterThanOrEqual(0);
        expect(t.y * height + (t.fontSize * 1.15) / 2).toBeLessThanOrEqual(height);
      }
    }
  });

  it('puts two VS marks on a three-way poster and no stat bars', () => {
    const els = versusElements('Gojo', 'Sukuna', [{ label: 'Power', left: 1, right: 2 }], 1350, 'Yuji');
    const vs = texts(els).filter((t) => t.text === 'VS');
    expect(vs).toHaveLength(2);
    expect(vs[0]!.x).toBeCloseTo(leftCut(0.46));
    expect(vs[1]!.x).toBeCloseTo(rightCut(0.46));
    expect(texts(els).map((t) => t.text)).toEqual(
      expect.arrayContaining(['GOJO', 'YUJI', 'SUKUNA']),
    );
    expect(shapes(els)).toHaveLength(0);
  });
});

describe('device previews', () => {
  it('keeps the preview until that picture is replaced', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const side = { name: 'A', picture: file, preview: 'blob:old' };
    releaseReplacedPreview(side, { ...side, name: 'Renamed' });
    expect(revoke).not.toHaveBeenCalled();
    releaseReplacedPreview(side, { name: 'A', picture: 'https://cdn/a.jpg', preview: 'https://cdn/a.jpg' });
    expect(revoke).toHaveBeenCalledWith('blob:old');
    revoke.mockRestore();
  });
});
