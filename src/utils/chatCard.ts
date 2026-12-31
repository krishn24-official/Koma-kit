/**
 * Made-up chats, drawn as the chat screen of WhatsApp, Instagram, X or a phone's messages.
 * Lengths are in design units; the font size (F) sets every other size, as for posts.
 */
import type { ChatApp, PostChat, PostElement } from '@/types';
import { messageTimes, POP_SECONDS, shownMessages, typingFrom } from './chatTiming';
import { clamp } from './math';
import type { StyledLayout } from './post';
import {
  cssFont,
  type Ctx,
  drawAvatar,
  drawBadge,
  drawIcon,
  fit,
  type IconName,
  measurer,
  type PostColors,
  roundRectPath,
  type Run,
  VERIFIED_COLORS,
  wrapText,
} from './postKit';

interface ChatColors extends PostColors {
  /** The bar with the name, and the one to type in. */
  bar: string;
  field: string;
  /** Message bubbles; two colors run from the top of the chat to the bottom. */
  mine: string | [string, string];
  mineText: string;
  theirs: string;
}

const LIGHT = { text: '#0f1419', muted: '#737373', line: '#e4e4e4', link: '#1d9bf0' };
const DARK = { text: '#f1f3f4', muted: '#8f979c', line: '#2a2d30', link: '#6ab7ff' };
const WHITE = '#ffffff';

const COLORS: Record<ChatApp, { light: ChatColors; dark: ChatColors }> = {
  whatsapp: {
    light: {
      ...LIGHT,
      bg: '#efeae2',
      bar: WHITE,
      field: WHITE,
      mine: '#d9fdd3',
      mineText: LIGHT.text,
      theirs: WHITE,
      muted: '#667781',
    },
    dark: {
      ...DARK,
      bg: '#0b141a',
      bar: '#111b21',
      field: '#202c33',
      mine: '#005c4b',
      mineText: '#e9edef',
      theirs: '#202c33',
    },
  },
  instagram: {
    light: {
      ...LIGHT,
      bg: WHITE,
      bar: WHITE,
      field: '#efefef',
      mine: ['#a033d4', '#4f5bf0'],
      mineText: WHITE,
      theirs: '#efefef',
    },
    dark: {
      ...DARK,
      bg: '#000000',
      bar: '#000000',
      field: '#262626',
      mine: ['#a033d4', '#4f5bf0'],
      mineText: WHITE,
      theirs: '#262626',
    },
  },
  x: {
    light: {
      ...LIGHT,
      bg: WHITE,
      bar: WHITE,
      field: '#eff3f4',
      mine: '#1d9bf0',
      mineText: WHITE,
      theirs: '#eff3f4',
    },
    dark: {
      ...DARK,
      bg: '#000000',
      bar: '#000000',
      field: '#202327',
      mine: '#1d9bf0',
      mineText: WHITE,
      theirs: '#2f3336',
    },
  },
  messages: {
    light: {
      ...LIGHT,
      bg: WHITE,
      bar: '#f6f6f6',
      field: WHITE,
      mine: '#0b84fe',
      mineText: WHITE,
      theirs: '#e9e9eb',
    },
    dark: {
      ...DARK,
      bg: '#000000',
      bar: '#161617',
      field: '#1c1c1e',
      mine: '#0b84fe',
      mineText: WHITE,
      theirs: '#26262a',
    },
  },
};

const HEADER_ICONS: Record<ChatApp, IconName[]> = {
  whatsapp: ['video', 'phone'],
  instagram: ['phone', 'video'],
  x: ['info'],
  messages: ['video'],
};

const FIELD_TEXT: Record<ChatApp, string> = {
  whatsapp: 'Message',
  instagram: 'Message...',
  x: 'Start a new message',
  messages: 'Message',
};

/** All the text a chat shows, besides the name. */
export function chatText(post: PostElement): string {
  const chat = post.chat;
  if (!chat) return '';
  return [
    chat.status,
    chat.day,
    FIELD_TEXT[chat.app],
    'Seen Read',
    ...chat.messages.flatMap((m) => [m.text, m.time]),
  ].join(' ');
}

interface Bubble {
  mine: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: Run[][];
  /** WhatsApp: the time, in the bubble's bottom right corner. */
  time: string;
}

const lineWidth = (ctx: Ctx, line: Run[]) => {
  const end = line[line.length - 1];
  return end ? end.x + ctx.measureText(end.text).width : 0;
};

/** One or two check marks, `w` wide, starting at x. */
function drawTicks(ctx: Ctx, x: number, cy: number, w: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w * 0.1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const dx of [0, w * 0.32]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, cy + w * 0.04);
    ctx.lineTo(x + dx + w * 0.2, cy + w * 0.24);
    ctx.lineTo(x + dx + w * 0.62, cy - w * 0.26);
    ctx.stroke();
  }
}

export function chatLayout(post: PostElement, chat: PostChat): StyledLayout {
  const ctx = measurer();
  const { app } = chat;
  const whatsapp = app === 'whatsapp';
  const c = COLORS[app][post.theme === 'light' ? 'light' : 'dark'];
  const F = post.fontSize;
  const W = post.width;
  const pad = 0.7 * F;

  // ── The bar with the name ──
  const headerH = 3.6 * F;
  const face = 2.2 * F;
  const faceX = pad + 1.5 * F;
  const nameX = faceX + face + 0.55 * F;
  const icons = HEADER_ICONS[app];
  const icon = 1.35 * F;
  const iconsW = icons.length * (icon + 0.7 * F);
  const badge = post.verified === 'none' ? 0 : 0.95 * F;
  const nameRoom = W - nameX - pad - iconsW;
  ctx.font = cssFont(700, F);
  const name = fit(ctx, post.name.trim() || 'Name', nameRoom - (badge ? badge + 0.3 * F : 0));
  const nameWidth = ctx.measureText(name).width;
  ctx.font = cssFont(400, 0.75 * F);
  const status = chat.status.trim() ? fit(ctx, chat.status.trim(), nameRoom) : '';

  // ── Messages ──
  // Instagram and X show the other person's picture next to their last message.
  const small = app === 'instagram' || app === 'x' ? 1.5 * F : 0;
  const left = pad + (small ? small + 0.4 * F : 0);
  const bubblePadX = 0.75 * F;
  const bubblePadY = 0.42 * F;
  const lineHeight = 1.32 * F;
  const maxText = W * 0.74 - bubblePadX * 2;
  const labelSize = 0.72 * F;
  const labels: Array<{ text: string; y: number; chip: boolean; message: number }> = [];
  const bubbles: Bubble[] = [];

  let y = headerH + 0.6 * F;
  const day = chat.day.trim();
  if (day) {
    labels.push({ text: day, y: y + 0.6 * F, chip: whatsapp, message: -1 });
    y += 1.6 * F;
  }
  const shown = shownMessages(chat);
  const times = messageTimes(chat);
  shown.forEach((m, i) => {
    const time = m.time.trim();
    const before = shown[i - 1];
    // Other apps write a time in the middle, when it isn't the one already shown.
    if (!whatsapp && time && time !== before?.time.trim()) {
      labels.push({ text: time, y: y + 0.6 * F, chip: false, message: i });
      y += 1.5 * F;
    } else if (before) {
      y += (before.mine === m.mine ? 0.18 : 0.55) * F;
    }
    ctx.font = cssFont(400, F);
    const lines = wrapText(ctx, m.text.trim(), maxText);
    let textWidth = Math.max(...lines.map((line) => lineWidth(ctx, line)));
    let textHeight = lines.length * lineHeight;
    if (whatsapp && (time || m.mine)) {
      // The time and ticks go after the last line, or under it when there's no room.
      const last = lineWidth(ctx, lines[lines.length - 1] ?? []);
      ctx.font = cssFont(400, 0.65 * F);
      const extra = 0.5 * F + ctx.measureText(time).width + (m.mine ? 1.15 * F : 0);
      if (last + extra <= maxText) textWidth = Math.max(textWidth, last + extra);
      else {
        textWidth = Math.max(textWidth, extra);
        textHeight += 0.75 * F;
      }
    }
    const w = textWidth + bubblePadX * 2;
    const h = textHeight + bubblePadY * 2;
    bubbles.push({
      mine: m.mine,
      x: m.mine ? W - pad - w : left,
      y,
      w,
      h,
      lines,
      time,
    });
    y += h;
  });

  const end = shown[shown.length - 1];
  let seenY: number | null = null;
  if (!whatsapp && chat.seen && end?.mine) {
    seenY = y + 0.65 * F;
    y += 1.1 * F;
  }
  const bottom = y + 0.8 * F;
  const fieldH = 2.1 * F;
  const height = bottom + fieldH + pad * 1.6;
  const seenText = app === 'messages' ? 'Read' : 'Seen';

  return {
    width: W,
    height,
    media: null,
    bg: c.bg,
    edge: post.theme === 'light' ? null : c.line,
    paint(ctx, images, now) {
      /** How far message `i` has popped up, 0 to 1. */
      const popped = (i: number) =>
        times && now !== null && i >= 0 ? clamp((now - times[i]!) / POP_SECONDS, 0, 1) : 1;
      /** True while the other person is seen typing message `i`. */
      const typing = (i: number) =>
        times !== null &&
        now !== null &&
        !!bubbles[i] &&
        !bubbles[i]!.mine &&
        now < times[i]! &&
        now >= typingFrom(times[i]!, chat.popUp!);
      const picture = post.avatar ? images.avatar : null;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      // The bar with the name.
      ctx.fillStyle = c.bar;
      ctx.fillRect(0, 0, W, headerH);
      if (!whatsapp) {
        ctx.fillStyle = c.line;
        ctx.fillRect(0, headerH - 0.04 * F, W, 0.04 * F);
      }
      const mid = headerH / 2;
      const accent = app === 'messages' ? '#0b84fe' : c.text;
      drawIcon(ctx, 'back', pad - 0.3 * F, mid, 1.6 * F, accent);
      drawAvatar(ctx, picture, name, faceX, mid - face / 2, face, c);
      const nameY = status ? mid - 0.5 * F : mid;
      ctx.textAlign = 'left';
      ctx.font = cssFont(700, F);
      ctx.fillStyle = c.text;
      ctx.fillText(name, nameX, nameY);
      if (post.verified !== 'none') {
        const x = nameX + nameWidth + 0.3 * F + badge / 2;
        drawBadge(ctx, x, nameY, badge, VERIFIED_COLORS[post.verified]);
      }
      if (status) {
        ctx.font = cssFont(400, 0.75 * F);
        ctx.fillStyle = c.muted;
        ctx.fillText(status, nameX, mid + 0.65 * F);
      }
      icons.forEach((which, i) => {
        const x = W - pad - iconsW + i * (icon + 0.7 * F) + 0.7 * F;
        drawIcon(ctx, which, x, mid, icon, accent);
      });

      // Day and times.
      ctx.font = cssFont(400, labelSize);
      ctx.textAlign = 'center';
      for (const label of labels) {
        if (popped(label.message) <= 0) continue;
        if (label.chip) {
          const w = ctx.measureText(label.text).width + F;
          roundRectPath(ctx, W / 2 - w / 2, label.y - 0.6 * F, w, 1.2 * F, 0.35 * F);
          ctx.fillStyle = c.theirs;
          ctx.fill();
        }
        ctx.fillStyle = c.muted;
        ctx.fillText(label.text, W / 2, label.y);
      }
      ctx.textAlign = 'left';

      /** The three dots, where the message will be. */
      const drawTyping = (b: Bubble, t: number) => {
        const h = lineHeight + bubblePadY * 2;
        roundRectPath(ctx, b.x, b.y, 3.1 * F, h, whatsapp ? 0.45 * F : h / 2);
        ctx.fillStyle = c.theirs;
        ctx.fill();
        for (let i = 0; i < 3; i++) {
          const up = Math.max(0, Math.sin(t * 7 - i * 0.9));
          ctx.beginPath();
          ctx.arc(b.x + (0.95 + i * 0.6) * F, b.y + h / 2 - up * 0.2 * F, 0.19 * F, 0, Math.PI * 2);
          ctx.fillStyle = c.muted;
          ctx.fill();
        }
        if (small) {
          drawAvatar(ctx, picture, name, pad, b.y + h - small, small, c);
          ctx.textAlign = 'left';
        }
      };

      let mineFill: string | CanvasGradient;
      if (typeof c.mine === 'string') mineFill = c.mine;
      else {
        mineFill = ctx.createLinearGradient(0, headerH, 0, bottom);
        mineFill.addColorStop(0, c.mine[0]);
        mineFill.addColorStop(1, c.mine[1]);
      }
      bubbles.forEach((b, i) => {
        const pop = popped(i);
        if (pop <= 0) {
          if (typing(i)) drawTyping(b, now! - times![i]!);
          return;
        }
        // Last in a row (so far): it has the tail, or the profile picture.
        const next = bubbles[i + 1];
        const last = !next || next.mine !== b.mine || (popped(i + 1) <= 0 && !typing(i + 1));
        ctx.save();
        if (pop < 1) {
          // Grows out of its sender's bottom corner, a little too far, then settles.
          const back = pop - 1;
          const scale = 1 + 2.7 * back ** 3 + 1.7 * back ** 2;
          const cx = b.mine ? b.x + b.w : b.x;
          ctx.globalAlpha *= Math.min(1, pop * 2);
          ctx.translate(cx, b.y + b.h);
          ctx.scale(scale, scale);
          ctx.translate(-cx, -(b.y + b.h));
        }
        const r = whatsapp ? 0.45 * F : 1.05 * F;
        ctx.fillStyle = b.mine ? mineFill : c.theirs;
        roundRectPath(ctx, b.x, b.y, b.w, b.h, r);
        ctx.fill();
        // The corner by its sender is sharper on the last message in a row.
        if (last && app !== 'instagram') {
          const k = Math.min(r, b.h / 2);
          const x = b.mine ? b.x + b.w : b.x;
          const inner = b.mine ? x - k : x + k;
          const y = b.y + b.h;
          ctx.beginPath();
          ctx.moveTo(inner, y);
          ctx.arcTo(x, y, x, y - k, 0.15 * F);
          ctx.lineTo(x, y - k);
          ctx.lineTo(inner, y - k);
          ctx.closePath();
          ctx.fill();
        }
        if (last && !b.mine && small) {
          drawAvatar(ctx, picture, name, pad, b.y + b.h - small, small, c);
          ctx.textAlign = 'left';
        }

        ctx.font = cssFont(400, F);
        const color = b.mine ? c.mineText : c.text;
        b.lines.forEach((line, i) => {
          for (const run of line) {
            // Blue on a blue bubble can't be read: links keep the text's color there.
            ctx.fillStyle = run.link && (whatsapp || !b.mine) ? c.link : color;
            ctx.fillText(
              run.text,
              b.x + bubblePadX + run.x,
              b.y + bubblePadY + (i + 0.5) * lineHeight,
            );
          }
        });
        if (whatsapp) {
          const right = b.x + b.w - 0.5 * F;
          const cy = b.y + b.h - 0.55 * F;
          if (b.mine) {
            const muted = post.theme === 'light' ? c.muted : '#9fc4bb';
            drawTicks(ctx, right - 0.95 * F, cy, F, chat.seen ? '#53bdeb' : muted);
          }
          if (b.time) {
            ctx.font = cssFont(400, 0.65 * F);
            ctx.fillStyle = b.mine && post.theme !== 'light' ? '#9fc4bb' : c.muted;
            ctx.textAlign = 'right';
            ctx.fillText(b.time, right - (b.mine ? 1.15 * F : 0), cy);
            ctx.textAlign = 'left';
          }
        }
        ctx.restore();
      });
      if (seenY !== null && popped(bubbles.length - 1) >= 1) {
        ctx.font = cssFont(400, labelSize);
        ctx.fillStyle = c.muted;
        ctx.textAlign = 'right';
        ctx.fillText(seenText, W - pad, seenY);
        ctx.textAlign = 'left';
      }

      // The box to type in.
      const round = whatsapp ? fieldH + 0.35 * F : 0;
      const fieldW = W - pad * 2 - round;
      const fieldMid = bottom + pad * 0.6 + fieldH / 2;
      roundRectPath(ctx, pad, fieldMid - fieldH / 2, fieldW, fieldH, fieldH / 2);
      ctx.fillStyle = c.field;
      ctx.fill();
      if (app === 'messages') {
        ctx.strokeStyle = c.line;
        ctx.lineWidth = 0.06 * F;
        ctx.stroke();
      }
      ctx.font = cssFont(400, 0.9 * F);
      ctx.fillStyle = c.muted;
      ctx.fillText(FIELD_TEXT[app], pad + 0.9 * F, fieldMid);
      if (whatsapp) {
        ctx.beginPath();
        ctx.arc(W - pad - fieldH / 2, fieldMid, fieldH / 2, 0, Math.PI * 2);
        ctx.fillStyle = '#1daa61';
        ctx.fill();
        drawIcon(ctx, 'mic', W - pad - fieldH / 2 - 0.55 * F, fieldMid, 1.1 * F, WHITE);
      } else {
        const which: IconName = app === 'x' ? 'send' : 'mic';
        drawIcon(ctx, which, W - pad - 1.8 * F, fieldMid, 1.1 * F, c.muted);
      }
    },
  };
}
