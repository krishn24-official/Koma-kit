/**
 * POST /api/error-report
 *
 * Crash notes from the app (see src/utils/errorReport.ts): each becomes one line in the
 * Vercel function logs, starting "ERROR". The app takes anything personal out before
 * sending; here the note is checked and cut short again, so only the expected fields,
 * as short text, are ever logged.
 */

/** Notes bigger than this are ignored. */
const MAX_BODY = 8 * 1024;

const text = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').slice(0, max) : '';

/** The note's fields, checked and shortened, or null if it isn't a note. */
export function errorOf(json: unknown): { message: string; stack: string; screen: string } | null {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const note = json as Record<string, unknown>;
  const message = text(note.message, 300);
  if (!message) return null;
  const stack = Array.isArray(note.stack)
    ? note.stack
        .slice(0, 6)
        .map((place) => text(place, 120))
        // Only the app's own files: "/assets/name-hash.js:1:2".
        .filter((place) => /^\/[\w./-]+:\d+:\d+$/.test(place))
        .join(' < ')
    : '';
  return { message, stack, screen: text(note.screen, 40) || 'app' };
}

export async function POST(request: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (Number(request.headers.get('content-length')) > MAX_BODY) return done;
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return done;
    const note = errorOf(JSON.parse(body));
    if (note)
      console.error(`ERROR [${note.screen}] ${note.message} @ ${note.stack || '(no stack)'}`);
  } catch {
    // Not a note: ignore.
  }
  return done;
}
