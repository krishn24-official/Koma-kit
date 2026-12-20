/**
 * POST /api/share
 *
 * Where the phone's Share menu sends things shared to the installed app (see
 * public/manifest.webmanifest). The app's service worker (sw/sw.js) normally answers
 * this on the phone itself, and this only runs when it isn't there yet (the first
 * moments after installing). Links and text go on to the page in its address, as
 * before; pictures aren't kept here (they never leave the device), so the page is told
 * to ask for the share again, by which time the service worker is running.
 */

const SHARE_KEYS = ['share_title', 'share_text', 'share_url'] as const;
/** Longest text passed on (a link or a post's text is far shorter). */
const MAX_TEXT = 2000;

/** The address the page opens at for what was shared. */
export function sharedPageUrl(form: FormData | null): string {
  if (!form) return '/';
  const params = new URLSearchParams();
  for (const key of SHARE_KEYS) {
    const value = form.get(key);
    if (typeof value === 'string' && value.trim()) params.set(key, value.slice(0, MAX_TEXT));
  }
  const pictures = form
    .getAll('share_files')
    .some((f) => typeof f !== 'string' && f.size > 0 && f.type.startsWith('image/'));
  if (pictures && params.size === 0) return '/?shared=again';
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData().catch(() => null);
  return new Response(null, { status: 303, headers: { Location: sharedPageUrl(form) } });
}
