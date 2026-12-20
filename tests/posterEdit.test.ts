// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createText } from '@/constants/elements';
import { makeCountdownPoster } from '@/store/countdownPoster';
import { makeNewsBanner } from '@/store/newsBanner';
import { pieceOf, posterInfo, replacePieces, tagPoster } from '@/store/posterPieces';
import { makeTodayPoster } from '@/store/todayPoster';
import { useEditorStore } from '@/store/useEditorStore';
import type { CanvasElement, CellMedia } from '@/types';
import type { NewsArticle } from '@/utils/animeNews';
import type { TodayItem } from '@/utils/animeToday';

// No network in tests: every download fails.
vi.stubGlobal(
  'fetch',
  vi.fn(async () => new Response(null, { status: 404 })),
);

const image = (id: string, fileName: string): CellMedia =>
  ({
    id,
    kind: 'image',
    src: `blob:${id}`,
    file: null,
    fileName,
    naturalWidth: 800,
    naturalHeight: 1000,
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

const texts = () =>
  useEditorStore.getState().elements.flatMap((e) => (e.type === 'text' ? [e.text] : []));
const mine = () => createText({ text: 'MY CAPTION' });

beforeEach(() => useEditorStore.setState({ elements: [], cells: {} }));

describe('replacePieces', () => {
  const t = (text: string, tool?: 'countdown' | 'today') => {
    const el = createText({ text });
    return tool ? tagPoster([el], { tool, title: '', label: '', when: '' } as never)[0]! : el;
  };

  it('puts the new pieces where the old ones started, and keeps the rest in order', () => {
    const list: CanvasElement[] = [t('bg'), t('a', 'countdown'), t('mine'), t('b', 'countdown')];
    const fresh = [t('x'), t('y')];
    const out = replacePieces(list, fresh, pieceOf('countdown'));
    expect(out.map((e) => (e.type === 'text' ? e.text : ''))).toEqual(['bg', 'x', 'y', 'mine']);
  });

  it("only takes away the named tool's pieces", () => {
    const list: CanvasElement[] = [t('a', 'today'), t('b', 'countdown')];
    const out = replacePieces(list, [], pieceOf('countdown'));
    expect(out.map((e) => (e.type === 'text' ? e.text : ''))).toEqual(['a']);
  });
});

describe('editing a countdown poster', () => {
  // Noon, `days` dates from today: countdowns count calendar days, so "now + 3 days"
  // late at night would land on the 4th date and the test would fail before midnight.
  const inDays = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(12, 0, 0, 0);
    return d;
  };

  it('remembers what it was made from, and an update keeps what was added', async () => {
    await makeCountdownPoster({
      title: 'One Piece',
      label: 'Episode 12',
      when: inDays(3),
      image: null,
    });
    const info = posterInfo(useEditorStore.getState().elements, 'countdown')!;
    expect(info).toMatchObject({ title: 'One Piece', label: 'Episode 12' });
    expect(texts()).toContain('3');

    const added = mine();
    useEditorStore.setState((s) => ({ elements: [...s.elements, added] }));
    await makeCountdownPoster(
      { title: 'Frieren', label: 'Season 2', when: inDays(10), image: null },
      { update: true },
    );
    expect(texts()).toEqual(expect.arrayContaining(['Frieren', 'SEASON 2', '10', 'MY CAPTION']));
    expect(texts()).not.toContain('One Piece');
    expect(useEditorStore.getState().elements.at(-1)?.id).toBe(added.id);
    expect(posterInfo(useEditorStore.getState().elements, 'countdown')?.title).toBe('Frieren');
  });

  it('a new countdown (not an update) starts over', async () => {
    useEditorStore.setState({ elements: [mine()] });
    await makeCountdownPoster({ title: 'A', label: '', when: inDays(2), image: null });
    expect(texts()).not.toContain('MY CAPTION');
  });
});

describe('editing a Today in anime poster', () => {
  const pick = (name: string): TodayItem => ({
    key: name,
    kind: 'character',
    tab: 'birthdays',
    date: '2026-12-17',
    name,
    image: `https://example.com/${name}.jpg`,
    thumb: `https://example.com/${name}-small.jpg`,
  });
  const gojo = pick('Gojo');
  const luffy = pick('Luffy');

  const start = () => {
    const poster = tagPoster([createText({ text: 'BIRTHDAYS' })], {
      tool: 'today',
      picks: [gojo, luffy],
    });
    useEditorStore.setState({
      cells: { 0: [image('g', 'Gojo')], 1: [image('l', 'Luffy')] },
      elements: [...poster, mine()],
    });
  };

  it('keeps the pictures it already shows, without downloading them again', async () => {
    start();
    const fetched = vi.mocked(fetch).mock.calls.length;
    const result = await makeTodayPoster([luffy], { update: true });
    expect(result.failed).toEqual([]);
    expect(vi.mocked(fetch).mock.calls.length).toBe(fetched);
    const s = useEditorStore.getState();
    expect(
      Object.values(s.cells)
        .flat()
        .map((m) => m!.id),
    ).toEqual(['l']);
    expect(texts()).toContain('MY CAPTION');
    expect(texts()).not.toContain('BIRTHDAYS');
    expect(posterInfo(s.elements, 'today')?.picks.map((p) => p.name)).toEqual(['Luffy']);
  });

  it('downloads only the new picks', async () => {
    start();
    const result = await makeTodayPoster([gojo, pick('Naruto')], { update: true });
    // The download fails here (no network): the new pick is reported, the rest stays.
    expect(result.failed.map((p) => p.name)).toEqual(['Naruto']);
    const s = useEditorStore.getState();
    expect(
      Object.values(s.cells)
        .flat()
        .map((m) => m!.id),
    ).toEqual(['g']);
    expect(texts()).toContain('MY CAPTION');
  });
});

describe('editing a news banner', () => {
  const article: NewsArticle = {
    id: 'n1',
    title: 'Studio announces a new season for the summer',
    summary: 'The second season starts in July with the same team and cast as before.',
    url: 'https://example.com/news',
    source: 'animenewsnetwork',
    category: 'Anime',
    image: null,
    published: '2026-12-16T10:00:00Z',
  };

  it('changes the size and summary, keeping the picture and what was added', async () => {
    await makeNewsBanner(article, 'post', true);
    const summary = (s = useEditorStore.getState()) =>
      s.elements.some((e) => e.type === 'text' && e.text.includes('second season'));
    expect(summary()).toBe(true);
    const added = mine();
    const cover = image('cover', 'cover');
    useEditorStore.setState((s) => ({ elements: [...s.elements, added], cells: { 0: [cover] } }));

    await makeNewsBanner(article, 'wide', false, { update: true });
    const s = useEditorStore.getState();
    expect(s.canvasSize.presetId).toBe('16:9');
    expect(summary(s)).toBe(false);
    expect(s.cells[0]![0]!.id).toBe('cover');
    expect(s.elements.at(-1)?.id).toBe(added.id);
    expect(posterInfo(s.elements, 'news')).toMatchObject({ shape: 'wide', summary: false });
  });
});
