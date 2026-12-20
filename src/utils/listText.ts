/**
 * Post text and alt text for the tier list and the season chart: both are lists of
 * names, so the whole picture can be put into words.
 */
import type { TierItem, TierLook, TierRow } from '@/store/useTierStore';
import { airingTime, showTitle } from './animeSeason';
import { fitAltText } from './designText';
import type { ChartModel } from './seasonChart';

/** "S: A, B and C." for each row with pictures; unnamed pictures are counted. */
function tierLines(rows: TierRow[], items: Record<string, TierItem>): string[] {
  return rows.flatMap((row) => {
    if (!row.items.length) return [];
    const names = row.items.map((id) => items[id]?.name.trim() ?? '').filter(Boolean);
    const unnamed = row.items.length - names.length;
    const all = unnamed
      ? [
          ...names,
          `${unnamed}${names.length ? ' more' : ''} ${unnamed === 1 ? 'picture' : 'pictures'}`,
        ]
      : names;
    return [`${row.label.trim() || 'Row'}: ${all.join(', ')}.`];
  });
}

export function tierAltText(rows: TierRow[], items: Record<string, TierItem>, look: TierLook) {
  const title = look.title.trim();
  const lines = tierLines(rows, items);
  return fitAltText(
    [`Tier list${title ? `: ${title}` : ''}, from the top row down.`, ...lines].join(' '),
  );
}

export function tierPostText(rows: TierRow[], items: Record<string, TierItem>, look: TierLook) {
  const title = look.title.trim() || 'My tier list';
  const top = rows.find((r) => r.items.length);
  const names = top?.items.map((id) => items[id]?.name.trim()).filter(Boolean) ?? [];
  const lines = [title];
  if (top && names.length) {
    lines.push(`${top.label.trim() || 'Top'} tier: ${names.slice(0, 5).join(', ')}`);
  }
  lines.push('Where would you put them?');
  return lines.join('\n');
}

export function seasonAltText(model: ChartModel): string {
  const { options } = model;
  const parts = [
    `Anime chart: ${model.heading}.${model.subheading ? ` ${model.subheading}.` : ''}`,
  ];
  for (const section of model.sections) {
    const shows = section.shows.map((show) => {
      const time = options.view === 'weekday' ? airingTime(show, options.zone) : null;
      return `${showTitle(show, options.language)}${time ? ` ${time}` : ''}`;
    });
    if (!shows.length) continue;
    parts.push(section.label ? `${section.label}: ${shows.join(', ')}.` : `${shows.join(', ')}.`);
  }
  return fitAltText(parts.join(' '));
}

export function seasonPostText(model: ChartModel): string {
  const count = model.sections.reduce((n, s) => n + s.shows.length, 0);
  const lines = [model.heading];
  lines.push(
    model.options.view === 'weekday'
      ? `${count} shows and when they air each week`
      : `${count} shows this season`,
  );
  lines.push('What are you watching?');
  return lines.join('\n');
}
