/**
 * Flipbook: the pages of a little book bound at the left, turned one after another so
 * the pictures on them move. Each turning page is drawn in 3D as thin vertical strips:
 * it peels up from its right edge (the edge leads, so the page curls), passes the spine,
 * shows its blank back and lands on the pile at the left. Several pages can be in the
 * air at once, like thumbing a real flipbook. The same drawing is used for the preview,
 * the MP4 and the GIF.
 */

export type FlipShape = 'fit' | '9:16' | '4:5' | '1:1' | '16:9';
export type FlipPaper = 'white' | 'cream';

export interface FlipLook {
  /** Pages turned per second. */
  speed: number;
  paper: FlipPaper;
  /** Color of the table under the book. */
  desk: string;
  /** A small page number in the corner of each page. */
  numbers: boolean;
}

/** Seconds on the first page before the flipping starts. */
export const LEAD = 0.6;
/** Seconds on the last page at the end. */
const TAIL = 1;
/** Share of a page's width of the pile at the left that is in view. */
const LEFT_SHOWN = 0.32;
/** Thin strips a turning page is drawn as. */
const STRIPS = 72;
/** How much the right edge leads the rest of the page while turning (radians). */
const CURL = 1.15;
/** Camera distance, in page widths: closer makes a turning page look more 3D. */
const CAMERA = 6;
/** Paper border around the picture, as a share of the picture's shorter side. */
const BORDER = 0.06;

const PAPER: Record<FlipPaper, { face: string; edge: string; line: string }> = {
  white: { face: '#fbfbf8', edge: '#e4e3dd', line: '#c9c7bf' },
  cream: { face: '#f5edd9', edge: '#e2d6b9', line: '#c6b791' },
};

export const SHAPE_RATIO: Record<Exclude<FlipShape, 'fit'>, number> = {
  '9:16': 9 / 16,
  '4:5': 4 / 5,
  '1:1': 1,
  '16:9': 16 / 9,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOut = (p: number) => 0.5 - Math.cos(Math.PI * p) / 2;

/** How long one page takes to turn: faster flipping keeps more pages in the air. */
export const turnSeconds = (speed: number) => clamp(2.4 / speed, 0.2, 0.65);

/** Length of the flipbook video, in seconds. */
export function flipDuration(pages: number, speed: number): number {
  if (pages <= 1) return LEAD + TAIL;
  return LEAD + (pages - 2) / speed + turnSeconds(speed) + TAIL;
}

/** Where every page is at time `t`. */
export interface FlipState {
  /** The page on top of the pile at the right (flat, not turning). */
  top: number;
  /** Pages in the air, with how far each has turned (0 to 1). */
  turning: { page: number; p: number }[];
  /** The last page that landed on the left, or -1. */
  landed: number;
}

export function flipStateAt(pages: number, speed: number, t: number): FlipState {
  const d = turnSeconds(speed);
  const turning: FlipState['turning'] = [];
  let top = pages - 1;
  let landed = -1;
  // The last page never turns: it is the end of the animation.
  for (let i = 0; i < pages - 1; i++) {
    const p = (t - (LEAD + i / speed)) / d;
    if (p >= 1) landed = i;
    else if (p > 0) turning.push({ page: i, p });
    else {
      top = i;
      break;
    }
  }
  return { top, turning, landed };
}

/** Pages a frame needs (top of each pile and the ones in the air). */
export const pagesInFrame = (s: FlipState): number[] => [
  s.top,
  ...s.turning.map((x) => x.page),
  ...(s.landed >= 0 ? [s.landed] : []),
];

/** Size of the paper (picture plus border), with its width as 1. */
export function paperShape(pictureRatio: number) {
  const border = BORDER * Math.min(1, 1 / pictureRatio);
  const w = 1 + border * 2;
  const h = 1 / pictureRatio + border * 2;
  return { ratio: w / h, border: border / w };
}

/** Width / height of the whole picture for a shape ('fit' hugs the book). */
export function frameRatio(shape: FlipShape, pictureRatio: number): number {
  if (shape !== 'fit') return SHAPE_RATIO[shape];
  const paper = paperShape(pictureRatio);
  // The book (page plus the pile in view) with room around it.
  return ((1 + LEFT_SHOWN) * paper.ratio + 0.16) / 1.16;
}

/** Output size (even numbers) with the short side `resolution`. */
export function flipVideoSize(ratio: number, resolution: number) {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return ratio < 1
    ? { width: even(resolution), height: even(resolution / ratio) }
    : { width: even(resolution * ratio), height: even(resolution) };
}

/** Where the book sits in a frame of `width` × `height`. */
export interface FlipLayout {
  width: number;
  height: number;
  /** The spine (left edge of the pile at the right). */
  spine: number;
  top: number;
  pageW: number;
  pageH: number;
  /** Paper border, in pixels. */
  border: number;
}

export function flipLayout(width: number, height: number, pictureRatio: number): FlipLayout {
  const paper = paperShape(pictureRatio);
  // Fit the book (the page and the shown part of the pile) with a margin.
  const room = 0.86;
  const bookRatio = (1 + LEFT_SHOWN) * paper.ratio;
  const bookW = Math.min(width * room, height * room * bookRatio);
  const pageW = bookW / (1 + LEFT_SHOWN);
  const pageH = pageW / paper.ratio;
  const left = (width - bookW) / 2;
  return {
    width,
    height,
    spine: left + pageW * LEFT_SHOWN,
    top: (height - pageH) / 2,
    pageW,
    pageH,
    border: paper.border * pageW,
  };
}

/**
 * A page drawn on paper: its printed side, and its back (blank, the print showing
 * through), stored mirrored: as it looks once the page has turned over to the left.
 */
export interface PageFaces {
  front: HTMLCanvasElement;
  back: HTMLCanvasElement;
}

/** Prints picture number `index` on a page of the layout's size. */
export function printPage(
  picture: CanvasImageSource & { width: number; height: number },
  index: number,
  layout: FlipLayout,
  look: FlipLook,
): PageFaces {
  const w = Math.max(2, Math.round(layout.pageW));
  const h = Math.max(2, Math.round(layout.pageH));
  const b = layout.border * (w / layout.pageW);
  const paper = PAPER[look.paper];

  const front = document.createElement('canvas');
  front.width = w;
  front.height = h;
  const f = front.getContext('2d')!;
  f.fillStyle = paper.face;
  f.fillRect(0, 0, w, h);
  // The picture fills its area (cropped in the middle if its shape differs).
  const areaW = w - b * 2;
  const areaH = h - b * 2;
  const k = Math.max(areaW / picture.width, areaH / picture.height);
  const sw = areaW / k;
  const sh = areaH / k;
  f.imageSmoothingQuality = 'high';
  f.drawImage(
    picture,
    (picture.width - sw) / 2,
    (picture.height - sh) / 2,
    sw,
    sh,
    b,
    b,
    areaW,
    areaH,
  );
  // Printed on paper: a touch less contrast than the screen.
  f.fillStyle = 'rgba(250,248,240,0.05)';
  f.fillRect(b, b, areaW, areaH);
  if (look.numbers) {
    f.fillStyle = 'rgba(0,0,0,0.38)';
    f.font = `600 ${Math.max(8, b * 0.55)}px system-ui, sans-serif`;
    f.textAlign = 'right';
    f.textBaseline = 'middle';
    f.fillText(String(index + 1), w - b, h - b / 2);
  }

  const back = document.createElement('canvas');
  back.width = w;
  back.height = h;
  const g = back.getContext('2d')!;
  g.fillStyle = paper.face;
  g.fillRect(0, 0, w, h);
  // Seen from behind, the print shows through mirrored. The back is kept mirrored too, so
  // it can be drawn as it is (left to right on screen once the page has turned).
  g.globalAlpha = 0.07;
  g.translate(w, 0);
  g.scale(-1, 1);
  g.drawImage(front, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  return { front, back };
}

/** Draws a pile of `count` pages as stacked paper edges under the page at `x`. */
function drawPile(
  ctx: CanvasRenderingContext2D,
  x: number,
  layout: FlipLayout,
  count: number,
  total: number,
  look: FlipLook,
  side: 1 | -1,
) {
  if (count <= 0) return;
  const paper = PAPER[look.paper];
  const most = layout.pageW * 0.03;
  const depth = Math.max(1.5, most * Math.min(1, count / Math.max(8, total)));
  const { top, pageW, pageH } = layout;
  // The book's shadow on the desk.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = layout.pageW * 0.06;
  ctx.shadowOffsetY = layout.pageW * 0.02;
  ctx.fillStyle = paper.edge;
  ctx.fillRect(x + (side > 0 ? 0 : -depth), top, pageW + depth, pageH + depth);
  ctx.restore();
  // Edges of the sheets, a few lines across the thickness.
  ctx.fillStyle = paper.edge;
  ctx.fillRect(x + (side > 0 ? depth : -depth), top + depth, pageW, pageH);
  ctx.strokeStyle = paper.line;
  ctx.lineWidth = Math.max(0.5, layout.pageW * 0.0015);
  const lines = Math.min(5, Math.ceil(depth / 2));
  for (let i = 1; i <= lines; i++) {
    const o = (depth * i) / (lines + 1);
    ctx.beginPath();
    if (side > 0) {
      ctx.moveTo(x + pageW + o, top + o);
      ctx.lineTo(x + pageW + o, top + pageH + o);
      ctx.lineTo(x + o, top + pageH + o);
    } else {
      ctx.moveTo(x - o, top + o);
      ctx.lineTo(x - o, top + pageH + o);
      ctx.lineTo(x + pageW - o, top + pageH + o);
    }
    ctx.stroke();
  }
}

/** Darkens a page near the spine, where the paper bends into the binding. */
function gutter(ctx: CanvasRenderingContext2D, layout: FlipLayout, side: 1 | -1) {
  const w = layout.pageW * 0.07;
  const g = ctx.createLinearGradient(layout.spine, 0, layout.spine + side * w, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(Math.min(layout.spine, layout.spine + side * w), layout.top, w, layout.pageH);
}

/** A turning page, as strips projected with perspective. */
function drawTurningPage(
  ctx: CanvasRenderingContext2D,
  faces: PageFaces | null,
  layout: FlipLayout,
  p: number,
  look: FlipLook,
) {
  const { spine, top, pageW, pageH, width, height } = layout;
  const e = easeInOut(clamp(p, 0, 1));
  const base = Math.PI * e;
  const curl = CURL * Math.sin(Math.PI * e);
  const cx = width / 2;
  const cy = height / 2;
  const camera = CAMERA * pageW;
  const du = 1 / STRIPS;

  // Walk from the spine to the free edge, each strip a little more turned (the edge leads).
  const xs: number[] = [0];
  const zs: number[] = [0];
  const angles: number[] = [];
  for (let j = 0; j < STRIPS; j++) {
    const u = (j + 0.5) * du;
    const angle = clamp(base + curl * u ** 1.6, 0, Math.PI);
    angles.push(angle);
    xs.push(xs[j]! + Math.cos(angle) * pageW * du);
    zs.push(zs[j]! + Math.sin(angle) * pageW * du);
  }
  // Each strip edge on screen: x, and the top and bottom of the page there.
  const edges = xs.map((x, j) => {
    const s = camera / (camera - zs[j]!);
    return {
      x: cx + (spine + x - cx) * s,
      top: cy + (top - cy) * s,
      bottom: cy + (top + pageH - cy) * s,
    };
  });

  // Runs of strips that face the same way: the printed side (moving right on screen) or the
  // back. Each run is clipped to its exact outline, so there are no seams or steps.
  let start = 0;
  while (start < STRIPS) {
    const front = edges[start + 1]!.x >= edges[start]!.x;
    let end = start + 1;
    while (end < STRIPS && edges[end + 1]!.x >= edges[end]!.x === front) end++;
    drawRun(ctx, faces, edges, angles, start, end, front, look);
    start = end;
  }
}

/** Strips `from` to `to` (exclusive) of a turning page, all showing the same side. */
function drawRun(
  ctx: CanvasRenderingContext2D,
  faces: PageFaces | null,
  edges: { x: number; top: number; bottom: number }[],
  angles: number[],
  from: number,
  to: number,
  front: boolean,
  look: FlipLook,
) {
  const first = edges[from]!;
  const last = edges[to]!;
  if (Math.abs(last.x - first.x) < 0.5) return; // edge-on
  ctx.save();
  ctx.beginPath();
  for (let j = from; j <= to; j++) ctx.lineTo(edges[j]!.x, edges[j]!.top);
  for (let j = to; j >= from; j--) ctx.lineTo(edges[j]!.x, edges[j]!.bottom);
  ctx.closePath();
  ctx.clip();

  const du = 1 / STRIPS;
  const texture = faces ? (front ? faces.front : faces.back) : null;
  const texW = texture?.width ?? 1;
  const texH = texture?.height ?? 1;
  for (let j = from; j < to; j++) {
    const a = edges[j]!;
    const b = edges[j + 1]!;
    // A little wider than the strip so neighbours meet; the clip keeps the outline exact.
    const x = Math.min(a.x, b.x) - 0.5;
    const w = Math.abs(b.x - a.x) + 1;
    const y = Math.min(a.top, b.top);
    const h = Math.max(a.bottom, b.bottom) - y;
    // The back is stored mirrored, so its strip comes from the other end.
    const sx = front ? j * du * texW : (1 - (j + 1) * du) * texW;
    if (texture) ctx.drawImage(texture, sx, 0, du * texW, texH, x, y, w, h);
    else {
      ctx.fillStyle = PAPER[look.paper].face;
      ctx.fillRect(x, y, w, h);
    }
  }

  // Light from the front and a little to the left, one smooth gradient across the run.
  const shade = ctx.createLinearGradient(first.x, 0, last.x, 0);
  const span = last.x - first.x;
  for (let j = from; j < to; j++) {
    const angle = angles[j]!;
    const nx = front ? -Math.sin(angle) : Math.sin(angle);
    const nz = front ? Math.cos(angle) : -Math.cos(angle);
    const light = Math.max(0, nx * -0.28 + nz * 0.96);
    const dark = (1 - (0.45 + 0.55 * light)) * 0.75;
    const mid = (edges[j]!.x + edges[j + 1]!.x) / 2;
    shade.addColorStop(clamp((mid - first.x) / span, 0, 1), `rgba(0,0,0,${dark.toFixed(3)})`);
  }
  ctx.fillStyle = shade;
  ctx.fillRect(Math.min(first.x, last.x) - 1, 0, Math.abs(span) + 2, ctx.canvas.height);
  ctx.restore();
}

/** A soft shadow cast by a turning page on the pile under it. */
function castShadow(
  ctx: CanvasRenderingContext2D,
  layout: FlipLayout,
  reach: number,
  strength: number,
  side: 1 | -1,
) {
  if (strength <= 0.01) return;
  const { spine, top, pageW, pageH } = layout;
  const soft = pageW * 0.2;
  const end = reach + side * soft;
  const g = ctx.createLinearGradient(spine, 0, end, 0);
  const at = clamp(Math.abs(reach - spine) / Math.max(1, Math.abs(end - spine)), 0, 1);
  g.addColorStop(0, `rgba(0,0,0,${(strength * 0.5).toFixed(3)})`);
  g.addColorStop(at, `rgba(0,0,0,${strength.toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.beginPath();
  ctx.rect(side > 0 ? spine : spine - pageW, top, pageW, pageH);
  ctx.clip();
  ctx.fillStyle = g;
  ctx.fillRect(Math.min(spine, end), top, Math.abs(end - spine), pageH);
  ctx.restore();
}

/**
 * Draws the frame at time `t`. `faces(i)` gives page i printed, or null while it is
 * still loading (it is then drawn as blank paper).
 */
export function drawFlipFrame(
  ctx: CanvasRenderingContext2D,
  layout: FlipLayout,
  pages: number,
  t: number,
  look: FlipLook,
  faces: (index: number) => PageFaces | null,
) {
  const { width, height, spine, top, pageW, pageH } = layout;
  const paper = PAPER[look.paper];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;

  // The desk, lit in the middle.
  ctx.fillStyle = look.desk;
  ctx.fillRect(0, 0, width, height);
  const light = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    0,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75,
  );
  light.addColorStop(0, 'rgba(255,255,255,0.08)');
  light.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
  if (pages === 0) return;

  const state = flipStateAt(pages, look.speed, t);
  const rightCount = pages - state.top;
  const leftCount = state.landed + 1;

  // The pile at the right, with the next picture on top.
  drawPile(ctx, spine, layout, rightCount, pages, look, 1);
  const topFaces = faces(state.top);
  if (topFaces) ctx.drawImage(topFaces.front, spine, top, pageW, pageH);
  else {
    ctx.fillStyle = paper.face;
    ctx.fillRect(spine, top, pageW, pageH);
  }
  gutter(ctx, layout, 1);

  // The pile at the left: the backs of the pages already turned.
  if (leftCount > 0) {
    drawPile(ctx, spine - pageW, layout, leftCount, pages, look, -1);
    const landedFaces = faces(state.landed);
    if (landedFaces) ctx.drawImage(landedFaces.back, spine - pageW, top, pageW, pageH);
    else {
      ctx.fillStyle = paper.face;
      ctx.fillRect(spine - pageW, top, pageW, pageH);
    }
    gutter(ctx, layout, -1);
  }

  // Pages in the air. Those still over the right pile: the further turned one is on top.
  // Those over the left: the one that will land last is on top.
  const right = state.turning.filter((x) => easeInOut(x.p) < 0.5).sort((a, b) => b.page - a.page);
  const left = state.turning.filter((x) => easeInOut(x.p) >= 0.5).sort((a, b) => a.page - b.page);
  for (const x of left) drawWithShadow(ctx, layout, x, look, faces, -1);
  for (const x of right) drawWithShadow(ctx, layout, x, look, faces, 1);

  // The binding.
  const bind = ctx.createLinearGradient(spine - pageW * 0.012, 0, spine + pageW * 0.012, 0);
  bind.addColorStop(0, 'rgba(0,0,0,0)');
  bind.addColorStop(0.5, 'rgba(0,0,0,0.35)');
  bind.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bind;
  ctx.fillRect(spine - pageW * 0.012, top - pageH * 0.005, pageW * 0.024, pageH * 1.01);
}

/** The shadow a turning page throws on the pile below it, then the page itself. */
function drawWithShadow(
  ctx: CanvasRenderingContext2D,
  layout: FlipLayout,
  x: { page: number; p: number },
  look: FlipLook,
  faces: (index: number) => PageFaces | null,
  side: 1 | -1,
) {
  const e = easeInOut(clamp(x.p, 0, 1));
  // How far over the pile the page still reaches (all of it when nearly flat).
  const reach = layout.spine + side * layout.pageW * Math.abs(Math.cos(Math.PI * e));
  castShadow(ctx, layout, reach, 0.26 * Math.sin(Math.PI * e), side);
  drawTurningPage(ctx, faces(x.page), layout, x.p, look);
}

/** A page's picture, as kept by the flipbook. */
export interface PagePicture {
  blob: Blob;
  width: number;
  height: number;
}

/** Printed pages for one size of book, a few at a time (phones have little memory). */
export class PrintedPages {
  private cache = new Map<number, { promise: Promise<PageFaces>; value: PageFaces | null }>();
  constructor(
    private pages: PagePicture[],
    private layout: FlipLayout,
    private look: FlipLook,
    private keep = 10,
  ) {}

  get(index: number): Promise<PageFaces> {
    const known = this.cache.get(index);
    if (known) {
      this.cache.delete(index);
      this.cache.set(index, known);
      return known.promise;
    }
    const page = this.pages[index]!;
    const entry = { promise: this.print(page, index), value: null as PageFaces | null };
    entry.promise.then((f) => (entry.value = f)).catch(() => undefined);
    this.cache.set(index, entry);
    while (this.cache.size > this.keep) {
      const [oldest, old] = this.cache.entries().next().value!;
      this.cache.delete(oldest);
      void old.promise.then(release).catch(() => undefined);
    }
    return entry.promise;
  }

  /** The page if it's ready (and starts printing it if not). */
  peek(index: number): PageFaces | null {
    if (index < 0 || index >= this.pages.length) return null;
    void this.get(index).catch(() => undefined);
    return this.cache.get(index)?.value ?? null;
  }

  private async print(page: PagePicture, index: number): Promise<PageFaces> {
    // Decoded no bigger than the page is drawn.
    const scale = Math.min(1, (this.layout.pageW * 1.1) / page.width);
    const picture = await createImageBitmap(page.blob, {
      resizeWidth: Math.max(1, Math.round(page.width * scale)),
      resizeQuality: 'high',
    });
    try {
      return printPage(picture, index, this.layout, this.look);
    } finally {
      picture.close();
    }
  }

  close() {
    this.cache.forEach((e) => void e.promise.then(release).catch(() => undefined));
    this.cache.clear();
  }
}

const release = (f: PageFaces) => {
  f.front.width = f.front.height = 0;
  f.back.width = f.back.height = 0;
};
