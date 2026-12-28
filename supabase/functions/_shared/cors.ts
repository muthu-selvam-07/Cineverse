// Production-safe CORS helper.
// Set `ALLOWED_ORIGINS` in Supabase Edge Function Secrets as a comma-separated list, e.g.:
//   https://cineverse.com,https://www.cineverse.com,https://admin.cineverse.com
// Localhost dev origins are allowed automatically unless disallowed.
const LOCAL_DEV_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function resolveAllowedOrigin(req?: Request): string {
  const raw = (Deno.env.get('ALLOWED_ORIGINS') ?? '').trim();
  if (!raw) {
    // Fallback while ALLOWED_ORIGINS secret is not yet configured so live previews keep working.
    return '*';
  }

  const origin = req?.headers.get('Origin')?.trim() ?? '';
  if (!origin) return raw.split(',')[0].trim();

  const allowedList = raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (allowedList.includes(origin.replace(/\/$/, '')) || LOCAL_DEV_ORIGIN_RE.test(origin)) {
    return origin;
  }

  // Do not reflect unknown cross-origins when ALLOWED_ORIGINS is strictly configured.
  return allowedList[0] ?? 'null';
}

export function getCorsHeaders(req?: Request): Record<string, string> {
  const allowOrigin = resolveAllowedOrigin(req);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, webhook-signature, mux-signature',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  };
  if (allowOrigin !== '*') {
    headers['Vary'] = 'Origin';
  }
  return headers;
}

// Backwards-compatible export for any helper expecting static headers
export const corsHeaders: Record<string, string> = getCorsHeaders();

export function jsonResponse(body: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
      'X-Content-Type-Options': 'nosniff',
      Connection: 'keep-alive',
    },
  });
}

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  return null;
}
