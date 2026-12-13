/** Finding tools by what's typed ("Search everything" and All tools). */
import { CATEGORIES, TOOLS, toolById, type Tool } from '@/constants/tools';
import { t as tNow } from '@/i18n';

/** Everything a tool can be found by, in English and in the chosen language. */
function searchText(tool: Tool): string {
  const category = CATEGORIES.find((c) => c.id === tool.category);
  return [tool.title, tool.text, category?.title ?? '']
    .flatMap((text) => [text, tNow(text)])
    .join(' ')
    .toLowerCase();
}

/** Tools matching every word typed; titles that start with it come first. */
export function findTools(query: string, recent: readonly string[] = []): Tool[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    const used = recent.map(toolById).filter((tool): tool is Tool => Boolean(tool));
    return [...used, ...TOOLS.filter((tool) => !recent.includes(tool.id))];
  }
  const first = words[0] ?? '';
  return TOOLS.filter((tool) => {
    const text = searchText(tool);
    return words.every((word) => text.includes(word));
  }).sort((a, b) => {
    const starts = (tool: Tool) =>
      tool.title.toLowerCase().startsWith(first) ||
      tNow(tool.title).toLowerCase().startsWith(first);
    return Number(starts(b)) - Number(starts(a));
  });
}
