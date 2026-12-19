// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { releaseReplacedPreview } from '@/components/tools/VersusDialog';
import { createText } from '@/constants/elements';
import { useEditorStore } from '@/store/useEditorStore';
import {
  currentVersus,
  cutAt,
  leftCut,
  makeVersusPoster,
  MAX_STATS,
  rightCut,
  versusElements,
} from '@/store/versusPoster';
import type { CanvasElement, CellMedia } from '@/types';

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
    const els = versusElements(
      'Gojo',
      'Sukuna',
      [{ label: 'Power', left: 1, right: 2 }],
      1350,
      'Yuji',
    );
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
    releaseReplacedPreview(side, {
      name: 'A',
      picture: 'https://cdn/a.jpg',
      preview: 'https://cdn/a.jpg',
    });
    expect(revoke).toHaveBeenCalledWith('blob:old');
    revoke.mockRestore();
  });
});

const image = (id: string): CellMedia =>
  ({
    id,
    kind: 'image',
    src: `blob:${id}`,
    file: null,
    fileName: `${id}.png`,
    naturalWidth: 10,
    naturalHeight: 10,
    duration: 0,
    trimStart: 0,
    trimEnd: 0,
    start: 0,
    delay: 0,
    muted: false,
    loop: false,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    transform: { scale: 1, x: 0, y: 0, rotation: 0, flipX: false, flipY: false },
  }) as unknown as CellMedia;

const keep = (name: string) => ({ name, picture: null });
const textsNow = () => texts(useEditorStore.getState().elements).map((t) => t.text);

describe('editing a versus poster', () => {
  const start = async () => {
    useEditorStore.setState({ cells: { 0: [image('kratos')], 1: [image('luffy')] }, elements: [] });
    await makeVersusPoster(keep('God of War'), keep('Luffy Monkey'), [
      { label: 'Power', left: 80, right: 70 },
    ]);
  };

  it('remembers what the poster was made from', async () => {
    await start();
    const found = currentVersus(useEditorStore.getState())!;
    expect(found.info).toEqual({
      left: 'God of War',
      right: 'Luffy Monkey',
      middle: null,
      stats: [{ label: 'Power', left: 80, right: 70 }],
      animate: false,
    });
    expect(found.pictures).toEqual(['blob:kratos', 'blob:luffy']);
    expect(useEditorStore.getState().elements.every((e) => e.versus)).toBe(true);
  });

  it('is not a versus poster without its pieces', () => {
    useEditorStore.setState({ elements: [createText({ text: 'Hi' })] });
    expect(currentVersus(useEditorStore.getState())).toBeNull();
  });

  it('remakes only its own pieces, keeping what was added and the box colours', async () => {
    await start();
    const mine = createText({ text: 'MY CAPTION' });
    const effects = { 0: { ...useEditorStore.getState().boxEffects[0] } } as never;
    useEditorStore.setState((s) => ({ elements: [...s.elements, mine], boxEffects: effects }));
    await makeVersusPoster(
      keep('Kratos'),
      keep('Luffy'),
      [
        { label: 'Power', left: 95, right: 60 },
        { label: 'Speed', left: 40, right: 99 },
      ],
      { update: true },
    );
    const s = useEditorStore.getState();
    expect(textsNow()).toEqual(
      expect.arrayContaining(['KRATOS', 'LUFFY', 'POWER', 'SPEED', '95', '99', 'MY CAPTION']),
    );
    expect(textsNow()).not.toContain('GOD OF WAR');
    expect(textsNow()).not.toContain('80');
    // What the user added stays on top, and only once.
    expect(s.elements.at(-1)?.id).toBe(mine.id);
    expect(s.elements.filter((e) => e.id === mine.id)).toHaveLength(1);
    expect(s.boxEffects).toBe(effects);
    expect(s.cells[0]![0]!.id).toBe('kratos');
    expect(currentVersus(s)!.info.stats).toHaveLength(2);
  });

  it('can take the stats away', async () => {
    await start();
    await makeVersusPoster(keep('A'), keep('B'), [], { update: true });
    const s = useEditorStore.getState();
    expect(s.elements.some((e) => e.type === 'shape')).toBe(false);
    expect(currentVersus(s)!.info.stats).toEqual([]);
  });

  it("moves the right side's picture to the last box when a third fighter joins", async () => {
    await start();
    await makeVersusPoster(keep('A'), keep('B'), [], { middle: keep('C'), update: true });
    let s = useEditorStore.getState();
    expect(s.presetId).toBe('slash-3');
    expect(s.cells[0]![0]!.id).toBe('kratos');
    expect(s.cells[1]).toBeUndefined();
    expect(s.cells[2]![0]!.id).toBe('luffy');
    expect(currentVersus(s)!.pictures).toEqual(['blob:kratos', null, 'blob:luffy']);
    // And back to two.
    await makeVersusPoster(keep('A'), keep('B'), [], { update: true });
    s = useEditorStore.getState();
    expect(s.presetId).toBe('slash-2');
    expect(s.cells[1]![0]!.id).toBe('luffy');
    expect(s.cells[2]).toBeUndefined();
  });

  it("doesn't count a copied piece as part of the poster", async () => {
    await start();
    const vs = useEditorStore
      .getState()
      .elements.find((e) => e.type === 'text' && e.text === 'VS')!;
    useEditorStore.getState().duplicateElement(vs.id);
    const copy = useEditorStore.getState().elements.at(-1)!;
    expect(copy.versus).toBeUndefined();
    await makeVersusPoster(keep('A'), keep('B'), [], { update: true });
    expect(useEditorStore.getState().elements.some((e) => e.id === copy.id)).toBe(true);
  });
});
