/**
 * Post cards in the style of Instagram and TikTok. Lengths are in design units; the font
 * size of the text (F) sets every other size, as for posts on X (see post.ts).
 */
import type { PostElement } from '@/types';
import type { StyledLayout } from './post';
import {
  cssFont,
  type Ctx,
  drawAvatar,
  drawBadge,
  drawIcon,
  drawPicture,
  fit,
  type IconName,
  measurer,
  type PostColors,
  type Run,
  VERIFIED_COLORS,
  wrapText,
} from './postKit';

const LIGHT: PostColors = {
  bg: '#ffffff',
  text: '#0f1419',
  muted: '#737373',
  line: '#dbdbdb',
  link: '#00376b',
};
const DARK: PostColors = {
  bg: '#000000',
  text: '#f5f5f5',
  muted: '#a8a8a8',
  line: '#262626',
  link: '#e0f1ff',
};

/** The account's name as these apps show it: the handle, or the name without one. */
const accountOf = (post: PostElement) =>
  post.handle.trim().replace(/^@+/, '') || post.name.trim() || 'name';

function drawLines(
  ctx: Ctx,
  lines: Run[][],
  x: number,
  top: number,
  lineHeight: number,
  color: string,
  link: string,
) {
  lines.forEach((line, i) => {
    for (const run of line) {
      ctx.fillStyle = run.link ? link : color;
      ctx.fillText(run.text, x + run.x, top + (i + 0.5) * lineHeight);
    }
  });
}

export function instagramLayout(post: PostElement): StyledLayout {
  const ctx = measurer();
  const c = post.theme === 'light' ? LIGHT : DARK;
  const F = post.fontSize;
  const W = post.width;
  const pad = 0.8 * F;
  const size = 0.9 * F;
  const face = 1.9 * F;
  const headY = pad + face / 2;
  const nameX = pad + face + 0.55 * F;
  const badge = post.verified === 'none' ? 0 : 0.95 * F;

  ctx.font = cssFont(700, size);
  const account = fit(
    ctx,
    accountOf(post),
    W - nameX - pad - 1.8 * F - (badge ? badge + 0.3 * F : 0),
  );
  const accountWidth = ctx.measureText(account).width;

  // The picture goes from edge to edge; an empty one shows as a gray square.
  const picture = post.clip ?? post.media;
  const aspect = picture ? picture.height / Math.max(1, picture.width) : 1;
  const media = {
    x: 0,
    y: pad * 2 + face,
    w: W,
    h: W * Math.min(1.78, Math.max(0.52, aspect)),
    r: 0,
  };
  let y = media.y + media.h;

  // Several photos: dots under the first.
  const photos = post.clip || !post.media ? 0 : 1 + (post.photos?.length ?? 0);
  const dotsY = photos > 1 ? y + 0.65 * F : null;
  if (dotsY !== null) y += 0.7 * F;

  const actionsY = post.showStats ? y + 1.25 * F : null;
  if (actionsY !== null) y = actionsY + 0.75 * F;

  // The caption starts with the account's name, on the same line.
  const lineHeight = 1.4 * size;
  const caption = post.text.trim();
  const bold = accountWidth + 0.35 * F;
  ctx.font = cssFont(400, size);
  const lines = caption ? wrapText(ctx, caption, W - pad * 2, bold) : [];
  const captionTop = y + 0.45 * F;
  if (lines.length) y = captionTop + lines.length * lineHeight;

  const date = post.date.trim();
  const dateY = date ? y + 0.85 * F : null;
  if (dateY !== null) y = dateY + 0.4 * F;

  return {
    width: W,
    height: y + pad,
    media,
    bg: c.bg,
    edge: post.theme === 'light' ? null : c.line,
    paint(ctx, images) {
      drawAvatar(ctx, post.avatar ? images.avatar : null, account, pad, pad, face, c);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = cssFont(700, size);
      ctx.fillStyle = c.text;
      ctx.fillText(account, nameX, headY);
      if (post.verified !== 'none') {
        const x = nameX + accountWidth + 0.3 * F + badge / 2;
        drawBadge(ctx, x, headY, badge, VERIFIED_COLORS[post.verified]);
      }
      drawIcon(ctx, 'more', W - pad - 1.2 * F, headY, 1.2 * F, c.text);

      drawPicture(ctx, picture ? images.media : null, media, c);

      if (dotsY !== null) {
        for (let i = 0; i < photos; i++) {
          ctx.beginPath();
          ctx.arc(W / 2 + (i - (photos - 1) / 2) * 0.5 * F, dotsY, 0.14 * F, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 ? '#0095f6' : c.line;
          ctx.fill();
        }
      }

      if (actionsY !== null) {
        const icon = 1.35 * F;
        let x = pad;
        const row: Array<[IconName, string]> = [
          ['like', post.likes],
          ['comment', post.replies],
          ['send', post.reposts],
        ];
        ctx.font = cssFont(700, 0.8 * F);
        for (const [name, typed] of row) {
          drawIcon(ctx, name, x, actionsY, icon, c.text);
          x += icon + 0.3 * F;
          const count = typed.trim();
          if (count) {
            ctx.fillStyle = c.text;
            ctx.fillText(count, x, actionsY);
            x += ctx.measureText(count).width;
          }
          x += 0.55 * F;
        }
        drawIcon(ctx, 'save', W - pad - icon, actionsY, icon, c.text);
      }

      if (lines.length) {
        ctx.font = cssFont(700, size);
        ctx.fillStyle = c.text;
        ctx.fillText(account, pad, captionTop + lineHeight / 2);
        ctx.font = cssFont(400, size);
        drawLines(ctx, lines, pad, captionTop, lineHeight, c.text, c.link);
      }
      if (dateY !== null) {
        ctx.font = cssFont(400, 0.75 * F);
        ctx.fillStyle = c.muted;
        ctx.fillText(date, pad, dateY);
      }
    },
  };
}

/** Caption lines shown at most over the video (the last ends in "…"). */
const TIKTOK_LINES = 4;

export function tiktokLayout(post: PostElement): StyledLayout {
  const ctx = measurer();
  const F = post.fontSize;
  const W = post.width;
  const pad = 0.9 * F;
  const picture = post.clip ?? post.media;
  const aspect = picture ? picture.height / Math.max(1, picture.width) : 16 / 9;
  // The card is always tall. A tall video fills it; a wide or square one is shown whole,
  // in the middle, on black.
  const height = W * Math.min(16 / 9, Math.max(1.5, aspect));
  const whole = aspect < 1.25;
  const media = whole
    ? { x: 0, y: (height - W * aspect) / 2, w: W, h: W * aspect, r: 0 }
    : { x: 0, y: 0, w: W, h: height, r: post.radius };

  const column = post.showStats ? 2.6 * F : 0;
  const room = W - pad * 2 - column;
  const size = 0.9 * F;
  const lineHeight = 1.35 * size;
  ctx.font = cssFont(400, size);
  let lines = post.text.trim() ? wrapText(ctx, post.text.trim(), room) : [];
  if (lines.length > TIKTOK_LINES) {
    lines = lines.slice(0, TIKTOK_LINES);
    const last = lines[TIKTOK_LINES - 1]!.map((run) => run.text).join(' ');
    lines[TIKTOK_LINES - 1] = [{ text: fit(ctx, last + '…', room), x: 0, link: false }];
  }
  const linesTop = height - pad - lines.length * lineHeight;
  const nameY = linesTop - 0.8 * F;
  const date = post.date.trim();
  const badge = post.verified === 'none' ? 0 : 0.95 * F;
  ctx.font = cssFont(400, 0.8 * F);
  const dateWidth = date ? ctx.measureText(` · ${date}`).width : 0;
  ctx.font = cssFont(700, F);
  const account = fit(
    ctx,
    accountOf(post),
    Math.max(3 * F, room - dateWidth - (badge ? badge + 0.3 * F : 0)),
  );
  const accountWidth = ctx.measureText(account).width;

  return {
    width: W,
    height,
    media,
    bg: '#000000',
    edge: null,
    paint(ctx, images) {
      drawPicture(ctx, picture ? images.media : null, media, { ...DARK, line: '#2a2a2a' });
    },
    paintOver(ctx, images) {
      // Darker at the bottom, so white text reads on any video.
      const shade = ctx.createLinearGradient(0, height * 0.55, 0, height);
      shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
      shade.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, height * 0.55, W, height * 0.45);

      const white = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = cssFont(700, F);
      ctx.fillStyle = white;
      ctx.fillText(account, pad, nameY);
      let x = pad + accountWidth;
      if (post.verified !== 'none') {
        drawBadge(ctx, x + 0.3 * F + badge / 2, nameY, badge, VERIFIED_COLORS[post.verified]);
        x += 0.3 * F + badge;
      }
      if (date) {
        ctx.font = cssFont(400, 0.8 * F);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.fillText(` · ${date}`, x, nameY);
      }
      ctx.font = cssFont(400, size);
      drawLines(ctx, lines, pad, linesTop, lineHeight, white, white);

      if (!column) return;
      // The buttons, from the bottom up: each with its count under it.
      const middle = W - pad - 0.95 * F;
      const icon = 1.75 * F;
      const buttons: Array<[IconName, string]> = [
        ['share', post.reposts],
        ['save', post.saves ?? ''],
        ['comment', post.replies],
        ['like', post.likes],
      ];
      let y = height - pad - 0.4 * F;
      ctx.textAlign = 'center';
      ctx.font = cssFont(700, 0.7 * F);
      for (const [name, count] of buttons) {
        ctx.fillStyle = white;
        ctx.fillText(count.trim(), middle, y);
        drawIcon(ctx, name, middle - icon / 2, y - 1.5 * F, icon, white, name !== 'share');
        y -= 3.15 * F;
      }
      const face = 2.3 * F;
      const faceTop = y - face + 0.1 * F;
      ctx.beginPath();
      ctx.arc(middle, faceTop + face / 2, face / 2 + 0.08 * F, 0, Math.PI * 2);
      ctx.fillStyle = white;
      ctx.fill();
      drawAvatar(
        ctx,
        post.avatar ? images.avatar : null,
        account,
        middle - face / 2,
        faceTop,
        face,
        DARK,
      );
      ctx.beginPath();
      ctx.arc(middle, faceTop + face, 0.5 * F, 0, Math.PI * 2);
      ctx.fillStyle = '#fe2c55';
      ctx.fill();
      drawIcon(ctx, 'plus', middle - 0.4 * F, faceTop + face, 0.8 * F, white);
    },
  };
}
