import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { createServiceClient, hmacSha256Hex, requireAuthenticatedUser, timingSafeEqualHex } from '../_shared/clients.ts';

interface VerifyBody {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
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

  const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!keySecret) {
    return jsonResponse({ error: 'RAZORPAY_KEY_SECRET not configured.' }, 503);
  }

  let body: VerifyBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return jsonResponse({ error: 'Incomplete payment verification payload.' }, 400);
  }

  const expectedSig = await hmacSha256Hex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
  if (!timingSafeEqualHex(expectedSig, razorpay_signature)) {
    return jsonResponse({ error: 'Payment signature verification failed.' }, 400);
  }

  const admin = createServiceClient();

  const { data: payment, error: payErr } = await admin
    .from('payments')
    .select('*, subscription_plans(*)')
    .eq('provider_order_id', razorpay_order_id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (payErr || !payment) {
    return jsonResponse({ error: 'Matching payment order not found.' }, 404);
  }

  if (payment.status === 'paid') {
    return jsonResponse({ ok: true, alreadyProcessed: true });
  }

  const { data: creator } = await admin
    .from('creator_profiles')
    .select('id')
    .eq('user_id', user.id)
    .single();

  if (!creator) {
    return jsonResponse({ error: 'Creator profile not found.' }, 403);
  }

  // Expire prior active subscription
  await admin
    .from('subscriptions')
    .update({ status: 'cancelled', cancel_at_period_end: false })
    .eq('creator_id', creator.id)
    .in('status', ['active', 'trialing']);

  const periodEnd = new Date();
  if (payment.billing_cycle === 'yearly') {
    periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
  } else {
    periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
  }

  const { data: subscription, error: subErr } = await admin
    .from('subscriptions')
    .insert({
      user_id: user.id,
      creator_id: creator.id,
      plan_id: payment.plan_id,
      status: 'active',
      billing_cycle: payment.billing_cycle,
      provider: 'razorpay',
      provider_subscription_id: razorpay_payment_id,
      current_period_start: new Date().toISOString(),
      current_period_end: periodEnd.toISOString(),
    })
    .select('id')
    .single();

  if (subErr || !subscription) {
    return jsonResponse({ error: 'Failed to activate subscription.' }, 500);
  }

  await admin
    .from('payments')
    .update({
      status: 'paid',
      provider_payment_id: razorpay_payment_id,
      subscription_id: subscription.id,
    })
    .eq('id', payment.id);

  // Sync current month's quota limit immediately
  const plan = payment.subscription_plans as Record<string, unknown>;
  const now = new Date();
  const periodMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  await admin
    .from('upload_quotas')
    .upsert(
      {
        user_id: user.id,
        creator_id: creator.id,
        period_month: periodMonth,
        uploads_limit: Number(plan.max_uploads_per_month ?? 10),
      },
      { onConflict: 'creator_id,period_month' }
    );

  await admin.from('notifications').insert({
    user_id: user.id,
    audience: 'creator',
    type: 'subscription_upgraded',
    title: `Upgraded to ${String(plan.name ?? 'Creator Plan')}`,
    message: `Your ${payment.billing_cycle} plan is now active${payment.is_test_mode ? ' (Razorpay Test Mode)' : ''}.`,
    link_path: '/creator/subscription',
  });

  return jsonResponse({ ok: true, subscriptionId: subscription.id });
});
