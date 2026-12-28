import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/clients.ts';

interface OrderBody {
  planCode: 'pro' | 'studio';
  billingCycle: 'monthly' | 'yearly';
}

Deno.serve(async (req: Request) => {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const { user, error: authErr } = await requireAuthenticatedUser(req);
  if (authErr || !user) {
    return jsonResponse({ error: authErr ?? 'Unauthorized' }, 401);
  }

  let body: OrderBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  if (!['pro', 'studio'].includes(body.planCode) || !['monthly', 'yearly'].includes(body.billingCycle)) {
    return jsonResponse({ error: 'Invalid planCode or billingCycle.' }, 400);
  }

  const keyId = Deno.env.get('RAZORPAY_KEY_ID');
  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) {
    return jsonResponse(
      {
        error: 'Razorpay test-mode credentials are not configured on the server.',
        code: 'RAZORPAY_NOT_CONFIGURED',
        requiredSecrets: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
      },
      503
    );
  }

  const admin = createServiceClient();

  const { data: settings } = await admin
    .from('platform_settings')
    .select('subscriptions_enabled')
    .eq('id', 1)
    .maybeSingle();

  if (!settings || !settings.subscriptions_enabled) {
    return jsonResponse(
      { error: 'Subscriptions are coming soon.', code: 'SUBSCRIPTIONS_DISABLED' },
      403
    );
  }

  const { data: creator } = await admin
    .from('creator_profiles')
    .select('id, display_name')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!creator) {
    return jsonResponse({ error: 'Creator profile required to subscribe.' }, 403);
  }

  // Always read authoritative price from backend subscription_plans table
  const { data: plan, error: planErr } = await admin
    .from('subscription_plans')
    .select('*')
    .eq('code', body.planCode)
    .eq('is_active', true)
    .single();

  if (planErr || !plan) {
    return jsonResponse({ error: 'Selected plan is unavailable.' }, 404);
  }

  const amountPaise =
    body.billingCycle === 'yearly'
      ? Number(plan.yearly_price_paise)
      : Number(plan.monthly_price_paise);

  const receipt = `cv_${creator.id.slice(0, 8)}_${Date.now()}`;
  const basicAuth = btoa(`${keyId}:${keySecret}`);

  const rzRes = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: plan.currency ?? 'INR',
      receipt,
      notes: {
        user_id: user.id,
        creator_id: creator.id,
        plan_code: plan.code,
        billing_cycle: body.billingCycle,
      },
    }),
  });

  const rzOrder = await rzRes.json();
  if (!rzRes.ok || !rzOrder.id) {
    return jsonResponse({ error: 'Failed to create Razorpay order.', details: rzOrder }, 502);
  }

  const isTestMode = keyId.startsWith('rzp_test_');

  const { data: paymentRow, error: payErr } = await admin
    .from('payments')
    .insert({
      user_id: user.id,
      plan_id: plan.id,
      provider: 'razorpay',
      provider_order_id: rzOrder.id,
      amount_paise: amountPaise,
      currency: plan.currency ?? 'INR',
      billing_cycle: body.billingCycle,
      status: 'created',
      is_test_mode: isTestMode,
      receipt,
      metadata: { plan_code: plan.code },
    })
    .select('id')
    .single();

  if (payErr) {
    return jsonResponse({ error: 'Failed to record payment order.' }, 500);
  }

  return jsonResponse({
    keyId,
    orderId: rzOrder.id,
    amountPaise,
    currency: plan.currency ?? 'INR',
    paymentRecordId: paymentRow.id,
    isTestMode,
    planName: plan.name,
  });
});
