import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/clients.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  if (req.method !== 'POST' && req.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const { user, error: authErr } = await requireAuthenticatedUser(req);
  if (authErr || !user) {
    return jsonResponse({ error: authErr ?? 'Unauthorized' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const preferred = (Deno.env.get('VIDEO_PROVIDER') ?? '').trim().toLowerCase();

  const muxTokenId = Deno.env.get('MUX_TOKEN_ID')?.trim() ?? '';
  const muxTokenSecret = Deno.env.get('MUX_TOKEN_SECRET')?.trim() ?? '';
  const muxWebhookSecret = Deno.env.get('MUX_WEBHOOK_SECRET')?.trim() ?? '';

  const cfAccountId = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim() ?? '';
  const cfApiToken = Deno.env.get('CLOUDFLARE_STREAM_API_TOKEN')?.trim() ?? '';
  const cfSubdomain = Deno.env.get('CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN')?.trim() ?? '';
  const cfWebhookSecret = Deno.env.get('CLOUDFLARE_STREAM_WEBHOOK_SECRET')?.trim() ?? '';

  const muxConfigured = muxTokenId.length > 0 && muxTokenSecret.length > 0;
  const cloudflareConfigured = cfAccountId.length > 0 && cfApiToken.length > 0;

  // Determine active provider: explicit VIDEO_PROVIDER wins if configured, else auto-detect Mux/Cloudflare
  let activeProvider: 'mux' | 'cloudflare_stream' | null = null;
  if (preferred === 'mux' && muxConfigured) activeProvider = 'mux';
  else if (preferred === 'cloudflare_stream' && cloudflareConfigured) activeProvider = 'cloudflare_stream';
  else if (muxConfigured) activeProvider = 'mux';
  else if (cloudflareConfigured) activeProvider = 'cloudflare_stream';

  const primaryProvider: 'mux' | 'cloudflare_stream' =
    preferred === 'cloudflare_stream'
      ? 'cloudflare_stream'
      : preferred === 'mux'
      ? 'mux'
      : activeProvider ?? 'mux';

  const missingSecrets: string[] = [];
  const optionalMissingSecrets: string[] = [];

  if (primaryProvider === 'mux') {
    if (!muxTokenId) missingSecrets.push('MUX_TOKEN_ID');
    if (!muxTokenSecret) missingSecrets.push('MUX_TOKEN_SECRET');
    if (!muxWebhookSecret) optionalMissingSecrets.push('MUX_WEBHOOK_SECRET');
  } else {
    if (!cfAccountId) missingSecrets.push('CLOUDFLARE_ACCOUNT_ID');
    if (!cfApiToken) missingSecrets.push('CLOUDFLARE_STREAM_API_TOKEN');
    if (!cfSubdomain) optionalMissingSecrets.push('CLOUDFLARE_STREAM_CUSTOMER_SUBDOMAIN');
    if (!cfWebhookSecret) optionalMissingSecrets.push('CLOUDFLARE_STREAM_WEBHOOK_SECRET');
  }

  return jsonResponse({
    configured: Boolean(activeProvider),
    activeProvider,
    primaryProvider,
    mux: {
      configured: muxConfigured,
      hasTokenId: muxTokenId.length > 0,
      hasTokenSecret: muxTokenSecret.length > 0,
      hasWebhookSecret: muxWebhookSecret.length > 0,
    },
    cloudflare: {
      configured: cloudflareConfigured,
      hasAccountId: cfAccountId.length > 0,
      hasApiToken: cfApiToken.length > 0,
      hasCustomerSubdomain: cfSubdomain.length > 0,
      hasWebhookSecret: cfWebhookSecret.length > 0,
    },
    missingSecrets,
    optionalMissingSecrets,
    webhookUrl: supabaseUrl ? `${supabaseUrl}/functions/v1/video-webhook` : null,
  });
});
