/**
 * POST /api/csp-report
 *
 * Where browsers send reports of what the Content-Security-Policy (see vercel.json; in
 * report-only mode for now) would have blocked. Each report becomes one short line in the
 * Vercel function logs, so the policy can be made strict once real visits show none.
 * Links are logged without their query, so nothing a visitor typed ends up in the logs.
 */

/** Reports bigger than this are ignored. */
const MAX_BODY = 16 * 1024;

/** A report's useful parts, from either report format. */
export interface CspViolation {
  page: string;
  blocked: string;
  directive: string;
  source: string;
}

/** A link without its query and fragment ("inline", "eval" and the like stay as they are). */
export function withoutQuery(value: unknown): string {
  const text = typeof value === 'string' ? value.slice(0, 500) : '';
  try {
    const url = new URL(text);
    return `${url.origin}${url.pathname}`;
  } catch {
    return text.split(/[?#]/)[0]!;
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');

/**
 * The violations in a report body: the older `{"csp-report": {...}}` form or the
 * Reporting API's list of `{type: "csp-violation", body: {...}}`.
 */
export function violationsOf(json: unknown): CspViolation[] {
  const list: Array<Record<string, unknown>> = [];
  if (Array.isArray(json)) {
    for (const report of json.slice(0, 20)) {
      const r = report as { type?: unknown; body?: unknown };
      if (r?.type === 'csp-violation' && r.body && typeof r.body === 'object') {
        list.push(r.body as Record<string, unknown>);
      }
    }
  } else if (json && typeof json === 'object' && 'csp-report' in json) {
    const body = (json as Record<string, unknown>)['csp-report'];
    if (body && typeof body === 'object') list.push(body as Record<string, unknown>);
  }
  return list.map((b) => ({
    page: withoutQuery(b.documentURL ?? b['document-uri']),
    blocked: withoutQuery(b.blockedURL ?? b['blocked-uri']),
    directive: str(b.effectiveDirective ?? b['effective-directive'] ?? b['violated-directive']),
    source: [withoutQuery(b.sourceFile ?? b['source-file']), b.lineNumber ?? b['line-number']]
      .filter(Boolean)
      .join(':'),
  }));
}

export async function POST(request: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (Number(request.headers.get('content-length')) > MAX_BODY) return done;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return done;
    for (const v of violationsOf(JSON.parse(text))) {
      console.warn(`CSP ${v.directive} blocked ${v.blocked || '(none)'} on ${v.page} ${v.source}`);
    }
  } catch {
    // Not a report: ignore.
  }
  return done;
}
